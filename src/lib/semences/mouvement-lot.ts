/**
 * Mouvements de stock d'un lot depuis la vue « Lots » : fonctions pures, sans
 * accès à la base ni au navigateur. Les dialogues ne font que les relier.
 *
 * Ce module ne dépend pas de `mouvements.ts` (service serveur, Prisma) : le
 * corps du POST est contrôlé par les tests avec le schéma du serveur.
 */
import type { CodeCause } from './causes'
import { formaterReste, libelleNumeroLot } from './liste-lots'
import { dateDuJourFrancaise, lireDateFrancaise, MESSAGE_DATE_INVALIDE } from './saisie-lots'

export const MESSAGE_DATE_FUTURE = 'La date ne peut pas être dans le futur.'
export const TEXTE_RIEN_A_AJUSTER = 'Rien à ajuster.'

/** Cause proposée d'abord : un recomptage pour « Ajuster le stock », la moisissure pour une perte. */
export const CAUSE_PAR_DEFAUT_AJUSTEMENT: CodeCause = 'recomptage'
export const CAUSE_PAR_DEFAUT_PERTE: CodeCause = 'moisissure_humidite'

/** Saisie du dialogue « Ajuster le stock », en texte comme les champs. */
export interface SaisieAjustement {
  nouvelleQuantite: string
  /** JJ/MM/AAAA */
  date: string
  cause: CodeCause
  /** Complément libre, facultatif : part dans `motif`. */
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
  cause: CodeCause
  motif?: string
  cle: string
}

export type TypeSortieLot = 'perte' | 'don' | 'vente' | 'echange'

export const TYPES_SORTIE_LOT: ReadonlyArray<{ valeur: TypeSortieLot; libelle: string; bouton: string }> = [
  { valeur: 'perte', libelle: 'Perte', bouton: 'Enregistrer la perte' },
  { valeur: 'don', libelle: 'Don', bouton: 'Enregistrer le don' },
  { valeur: 'vente', libelle: 'Vente', bouton: 'Enregistrer la vente' },
  { valeur: 'echange', libelle: 'Échange', bouton: "Enregistrer l'échange" },
]

/** Saisie du dialogue « Sortir des graines », en texte comme les champs. */
export interface SaisieSortie {
  type: TypeSortieLot
  quantite: string
  /** JJ/MM/AAAA */
  date: string
  /** Cause d'une perte ; sans effet pour un don, une vente ou un échange. */
  cause: CodeCause
  /** « À qui, pourquoi ? » (« Précision » pour une perte) : une ligne libre, facultative. */
  motif: string
}

export type EtatSortie = 'attente' | 'trop' | 'pret'

/** Corps de `POST /api/semences/mouvements` pour une sortie. */
export interface CorpsSortie {
  type: TypeSortieLot
  lotId: string
  quantite: number
  date: string
  /** Seulement pour une perte. */
  cause?: CodeCause
  motif?: string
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

/** La cause en code ; la précision libre va dans `motif`. */
export function corpsAjustement(entree: {
  lotId: string
  nouvelleQuantite: number
  date: string
  cause: CodeCause
  precision: string
  cle: string
}): CorpsAjustement {
  const motif = texteOuUndefined(entree.precision)
  return {
    type: 'ajustement',
    lotId: entree.lotId,
    nouvelleQuantite: entree.nouvelleQuantite,
    date: entree.date,
    cause: entree.cause,
    ...(motif ? { motif } : {}),
    cle: entree.cle,
  }
}

/** Le bouton se nomme selon le type : « Enregistrer la perte », « Enregistrer le don »... */
export function libelleBoutonSortie(type: TypeSortieLot): string {
  return TYPES_SORTIE_LOT.find((t) => t.valeur === type)?.bouton ?? 'Enregistrer la sortie'
}

/** Quantité > 0 et au plus le reste du lot ; au-delà, « trop » (bouton grisé, texte visible). */
export function etatSortie(reste: number, saisie: string): EtatSortie {
  const quantite = lireQuantite(saisie)
  if (quantite === null || quantite === 0) return 'attente'
  return quantite > reste ? 'trop' : 'pret'
}

export function corpsSortie(entree: {
  lotId: string
  type: TypeSortieLot
  quantite: number
  date: string
  cause: CodeCause
  motif: string
  cle: string
}): CorpsSortie {
  const motif = texteOuUndefined(entree.motif)
  return {
    type: entree.type,
    lotId: entree.lotId,
    quantite: entree.quantite,
    date: entree.date,
    // La cause ne concerne que la perte : le serveur la refuse pour un don, une vente ou un échange.
    ...(entree.type === 'perte' ? { cause: entree.cause } : {}),
    ...(motif ? { motif } : {}),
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

/** « Sortie enregistrée : il reste 30 graines dans ce lot. Total de Marmande : 130 graines. » */
export function messageSortie(nomVariete: string, resteLot: number, totalVariete: number | null): string {
  const { nombre, unite } = formaterReste(resteLot)
  const reste = resteLot === 0 ? 'ce lot est vide' : `il reste ${nombre} ${unite} dans ce lot`
  return `Sortie enregistrée : ${reste}.${phraseTotal(nomVariete, totalVariete)}`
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

export type ActionLot = 'modifier' | 'ajuster' | 'sortir' | 'historique' | 'supprimer'

export interface EntreeActionLot {
  action: ActionLot
  libelle: string
  desactive?: boolean
  /** Texte visible sous le libellé quand l'entrée est grisée. */
  aide?: string
}

export const TEXTE_LOT_VIDE = 'Ce lot est vide.'

/**
 * Entrées du menu « Actions du lot », dans l'ordre d'affichage (le séparateur
 * précède « Supprimer »). Un lot à zéro garde « Ajuster le stock » pour être
 * recompté, mais ne peut plus rien sortir. La suppression reste toujours proposée :
 * le serveur la refuse (409) quand le lot a des mouvements.
 */
export function entreesActionsLot(lot: { quantiteRestante: number }): EntreeActionLot[] {
  const vide = lot.quantiteRestante <= 0
  return [
    { action: 'modifier', libelle: 'Modifier' },
    { action: 'ajuster', libelle: 'Ajuster le stock' },
    { action: 'sortir', libelle: 'Sortir des graines', ...(vide ? { desactive: true, aide: TEXTE_LOT_VIDE } : {}) },
    { action: 'historique', libelle: 'Historique' },
    { action: 'supprimer', libelle: 'Supprimer' },
  ]
}
