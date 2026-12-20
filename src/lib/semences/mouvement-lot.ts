/**
 * Mouvements de stock d'un lot depuis la vue « Lots » : fonctions pures, sans
 * accès à la base ni au navigateur. Les dialogues ne font que les relier.
 *
 * Ce module ne dépend pas de `mouvements.ts` (service serveur, Prisma) : le
 * corps du POST est contrôlé par les tests avec le schéma du serveur.
 */
import { formaterReste, libelleNumeroLot } from './liste-lots'
import { dateDuJourFrancaise, lireDateFrancaise, MESSAGE_DATE_INVALIDE } from './saisie-lots'

export const MESSAGE_DATE_FUTURE = 'La date ne peut pas être dans le futur.'
export const TEXTE_RIEN_A_AJUSTER = 'Rien à ajuster.'

export type MotifAjustement = 'recomptage' | 'perte_moisissure' | 'germination_ratee' | 'erreur_saisie' | 'autre'

export const MOTIFS_AJUSTEMENT: ReadonlyArray<{ valeur: MotifAjustement; libelle: string }> = [
  { valeur: 'recomptage', libelle: 'Recomptage' },
  { valeur: 'perte_moisissure', libelle: 'Perte ou moisissure' },
  { valeur: 'germination_ratee', libelle: 'Germination ratée' },
  { valeur: 'erreur_saisie', libelle: 'Erreur de saisie' },
  { valeur: 'autre', libelle: 'Autre' },
]

/** Saisie du dialogue « Ajuster le stock », en texte comme les champs. */
export interface SaisieAjustement {
  nouvelleQuantite: string
  /** JJ/MM/AAAA */
  date: string
  motif: MotifAjustement
  precision: string
}

export type EtatAjustement = 'attente' | 'aucun_ecart' | 'pret'
export type TonEcart = 'negatif' | 'positif' | 'nul'

/** Corps de `POST /api/semences/mouvements` pour un recomptage. */
export interface CorpsAjustement {
  type: 'ajustement'
  lotId: string
  nouvelleQuantite: number
  date: string
  motif: string
  notes?: string
  cle: string
}

const MOINS = '\u2212'
const texteOuUndefined = (valeur: string) => valeur.trim() || undefined

/** Quantité saisie : chiffres seulement (9 au plus), zéro compris ; `null` si vide ou illisible. */
export function lireQuantite(saisie: string): number | null {
  const texte = saisie.trim()
  return /^\d{1,9}$/.test(texte) ? Number(texte) : null
}

/** Nouvelle quantité moins le reste, signé ; `null` tant que la saisie est vide ou illisible. */
export function calculerEcart(reste: number, saisie: string): number | null {
  const quantite = lireQuantite(saisie)
  return quantite === null ? null : quantite - reste
}

/** « Écart : −12 graines », « Écart : +5 graines », « Aucun écart » ; `null` avant saisie. */
export function lectureEcart(ecart: number | null): { texte: string; ton: TonEcart } | null {
  if (ecart === null) return null
  if (ecart === 0) return { texte: 'Aucun écart', ton: 'nul' }
  const { nombre, unite } = formaterReste(Math.abs(ecart))
  return ecart < 0
    ? { texte: `Écart : ${MOINS}${nombre} ${unite}`, ton: 'negatif' }
    : { texte: `Écart : +${nombre} ${unite}`, ton: 'positif' }
}

/** Avant saisie : aucun message ; à zéro : « Rien à ajuster. » et bouton grisé. */
export function etatAjustement(reste: number, saisie: string): EtatAjustement {
  const ecart = calculerEcart(reste, saisie)
  if (ecart === null) return 'attente'
  return ecart === 0 ? 'aucun_ecart' : 'pret'
}

/** Date saisie (JJ/MM/AAAA) en AAAA-MM-JJ ; refusée si illisible ou postérieure à aujourd'hui (jour local). */
export function lireDateMouvement(
  texte: string,
  aujourdhui: Date = new Date(),
): { ok: true; iso: string } | { ok: false; erreur: string } {
  const iso = lireDateFrancaise(texte)
  if (!iso) return { ok: false, erreur: MESSAGE_DATE_INVALIDE }
  if (iso > (lireDateFrancaise(dateDuJourFrancaise(aujourdhui)) as string)) return { ok: false, erreur: MESSAGE_DATE_FUTURE }
  return { ok: true, iso }
}

/** Le motif choisi en toutes lettres ; la précision libre va dans les notes. */
export function corpsAjustement(entree: {
  lotId: string
  nouvelleQuantite: number
  date: string
  motif: MotifAjustement
  precision: string
  cle: string
}): CorpsAjustement {
  const libelle = MOTIFS_AJUSTEMENT.find((m) => m.valeur === entree.motif)?.libelle ?? entree.motif
  const notes = texteOuUndefined(entree.precision)
  return {
    type: 'ajustement',
    lotId: entree.lotId,
    nouvelleQuantite: entree.nouvelleQuantite,
    date: entree.date,
    motif: libelle,
    ...(notes ? { notes } : {}),
    cle: entree.cle,
  }
}

const phraseTotal = (nomVariete: string, total: number | null) => {
  if (total === null) return ''
  const { nombre, unite } = formaterReste(total)
  return ` Total de ${nomVariete} : ${nombre} ${unite}.`
}

/** « Stock ajusté : 88 graines dans ce lot. Total de Marmande : 1 288 graines. » */
export function messageAjustement(nomVariete: string, resteLot: number, totalVariete: number | null): string {
  const { nombre, unite } = formaterReste(resteLot)
  return `Stock ajusté : ${nombre} ${unite} dans ce lot.${phraseTotal(nomVariete, totalVariete)}`
}

/** « Ajuster le stock : Marmande #MR-22 » ; sans n° de lot, la variété seule. */
export function titreLot(action: string, nomVariete: string, numeroLot: string | null): string {
  return `${action} : ${nomVariete}${numeroLot?.trim() ? ` ${libelleNumeroLot(numeroLot)}` : ''}`
}

/**
 * Clé d'idempotence d'un dialogue : à générer UNE fois à l'ouverture, puis à
 * renvoyer telle quelle à chaque tentative (un double clic ne compte qu'une fois).
 */
export function creerCle(generateur: () => string = () => globalThis.crypto.randomUUID()): string {
  return generateur()
}
