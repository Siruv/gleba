/**
 * Liste des lots de semences (page Stocks, vue « Lots ») : fonctions pures,
 * sans accès à la base ni au navigateur. L'écran ne fait que les relier.
 *
 * Les dates d'un lot sont des jours sans heure : le serveur les rend à minuit
 * UTC, le jour est lu en UTC (comme `calculerDateLimite`).
 */
import { calculerDateLimite, type OrigineLot } from './lots'
import { formaterDateFrancaise } from './saisie-lots'
import { formatGrammes } from './grammes'
import { stockSemencesEffectifG } from './stock-effectif'

/** Un lot tel que `GET /api/semences/lots` le rend (dates en texte ISO). */
export interface LotListe {
  id: string
  varieteId: string
  origine: OrigineLot
  fournisseurId: string | null
  numeroLot: string | null
  reference: string | null
  dateEntree: string
  quantiteInitiale: number
  quantiteRestante: number
  /** Nombre de mouvements du lot (historique), lu avec la liste. */
  nbMouvements: number
  prixTotal: number | null
  viabiliteMois: number | null
  dateLimite: string | null
  bio: boolean
  nonTraite: boolean
  enrobe: boolean
  traitement: string | null
  notes: string | null
  createdAt: string
  variete: { id: string; nom: string | null; especeId: string; nbGrainesG: number | null }
}

export interface FiltresListeLots {
  recherche: string
  fournisseurId: string
  especeId: string
  varieteId: string
}

export type StatutDateLimite = 'bientot' | 'depassee'

export const LIBELLES_STATUT_LIMITE: Record<StatutDateLimite, string> = {
  bientot: 'Bientôt',
  depassee: 'Dépassée',
}

/** Une date limite à moins de ce nombre de mois est signalée. */
const MOIS_AVANT_LIMITE = 2

const LIBELLES_ORIGINE: Record<OrigineLot, string> = {
  achat: 'Achat',
  production: 'Graines de ma ferme',
  echange: 'Échange',
  don_recu: 'Don reçu',
  reprise: 'Reprise',
}

export const libelleOrigine = (origine: OrigineLot): string => LIBELLES_ORIGINE[origine]

/** « 10/03/2026 » depuis la date ISO du serveur ; un tiret si elle manque. */
export function formaterDateLot(iso: string | null): string {
  return iso ? formaterDateFrancaise(iso.slice(0, 10)) : '-'
}

/** « #A12 », ou un tiret sans numéro. */
export function libelleNumeroLot(numeroLot: string | null): string {
  const numero = numeroLot?.trim()
  return numero ? `#${numero}` : '-'
}

/**
 * Jour local, ramené à minuit UTC pour se comparer aux dates d'un lot : une date
 * limite strictement antérieure est dépassée (badge et stock disponible).
 */
export const debutJourDateLimite = (date: Date) => new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))

/**
 * « Dépassée » quand la date limite est passée, « Bientôt » quand elle tombe
 * dans les deux mois qui viennent (aujourd'hui compris), sinon rien.
 */
export function statutDateLimite(dateLimite: string | null, aujourdhui: Date = new Date()): StatutDateLimite | null {
  if (!dateLimite) return null
  const limite = new Date(`${dateLimite.slice(0, 10)}T00:00:00.000Z`)
  const jour = debutJourDateLimite(aujourdhui)
  if (limite < jour) return 'depassee'
  const seuil = calculerDateLimite(jour, MOIS_AVANT_LIMITE) as Date
  return limite <= seuil ? 'bientot' : null
}

/** Reste d'un lot : le nombre en gras, l'unité en gris. */
export function formaterReste(graines: number): { nombre: string; unite: string } {
  return { nombre: graines.toLocaleString('fr-FR'), unite: graines > 1 ? 'graines' : 'graine' }
}

/**
 * « ≈ 0,11 g » : même calcul que la planification (`stockSemencesEffectifG`,
 * graines divisées par les graines par gramme de la variété), même arrondi à
 * deux décimales que `libelleStockEstime`. `null` quand il n'est pas calculable.
 */
export function resteEnGrammes(graines: number, nbGrainesG: number | null | undefined): string | null {
  const { grammes, source } = stockSemencesEffectifG({ stockNbGraines: graines, nbGrainesG })
  if (source !== 'estime') return null
  return `≈ ${formatGrammes(grammes, 'proche')}`
}

/** Date d'entrée décroissante, puis lot créé le plus récemment. Ne modifie pas la liste reçue. */
export function trierLots(lots: readonly LotListe[]): LotListe[] {
  return [...lots].sort((a, b) => {
    const parDate = b.dateEntree.localeCompare(a.dateEntree)
    return parDate !== 0 ? parDate : b.createdAt.localeCompare(a.createdAt)
  })
}

const normaliser = (texte: string) =>
  texte
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLocaleLowerCase('fr-FR')
    .trim()

/** Filtres de l'écran : recherche libre (accents et casse ignorés) puis égalités. */
export function filtrerLots(
  lots: readonly LotListe[],
  filtres: FiltresListeLots,
  nomEspece: (especeId: string) => string,
): LotListe[] {
  const recherche = normaliser(filtres.recherche)
  return lots.filter((lot) => {
    if (filtres.fournisseurId && lot.fournisseurId !== filtres.fournisseurId) return false
    if (filtres.especeId && lot.variete.especeId !== filtres.especeId) return false
    if (filtres.varieteId && lot.varieteId !== filtres.varieteId) return false
    if (!recherche) return true
    return [
      lot.variete.nom,
      lot.variete.especeId,
      nomEspece(lot.variete.especeId),
      lot.fournisseurId,
      lot.numeroLot,
      lot.reference,
      lot.notes,
    ].some((valeur) => valeur != null && normaliser(valeur).includes(recherche))
  })
}

/** Fournisseurs présents dans les lots, triés en français. */
export function optionsFournisseursLots(lots: readonly LotListe[]): string[] {
  const noms = new Set<string>()
  for (const lot of lots) if (lot.fournisseurId) noms.add(lot.fournisseurId)
  return [...noms].sort((a, b) => a.localeCompare(b, 'fr'))
}

/** Espèces présentes dans les lots, avec leur nom affiché, triées par nom. */
export function optionsEspecesLots(
  lots: readonly LotListe[],
  nomEspece: (especeId: string) => string,
): Array<{ id: string; nom: string }> {
  const ids = new Set(lots.map((lot) => lot.variete.especeId))
  return [...ids].map((id) => ({ id, nom: nomEspece(id) })).sort((a, b) => a.nom.localeCompare(b.nom, 'fr'))
}

export const MESSAGE_LOT_EPUISE_MASQUE = 'Lot épuisé : il est masqué de la liste.'
export const LIBELLE_SUPPRESSION_LOT = 'Supprimer le lot'

/** Un lot est épuisé quand il ne lui reste aucune graine. */
export const estLotEpuise = (lot: { quantiteRestante: number }): boolean => lot.quantiteRestante === 0

/** « 2 lots épuisés masqués. » ; `null` quand aucun lot n'est masqué. */
export function texteLotsEpuisesMasques(nombre: number): string | null {
  if (nombre <= 0) return null
  return nombre === 1 ? '1 lot épuisé masqué.' : `${nombre} lots épuisés masqués.`
}

/** Lot qui contient encore des graines et a un historique : refus, avec le reste et le chemin à suivre. */
export function messageLotAvecHistoriqueEtReste(reste: number): string {
  const suite = reste === 1 ? "sortez-la ou ajustez le stock à zéro d'abord." : "sortez-les ou ajustez le stock à zéro d'abord."
  return `Ce lot a un historique et il reste ${reste === 1 ? 'une graine' : `${reste} graines`} : ${suite}`
}

/** La suppression sera refusée : au moins un mouvement hors entrée et des graines restantes. */
export const suppressionBloquee = (lot: Pick<LotListe, 'quantiteRestante' | 'nbMouvements'>): boolean =>
  lot.nbMouvements > 0 && lot.quantiteRestante > 0

/** Encadré de la confirmation d'un lot épuisé qui a un historique. */
export function texteHistoriqueLot(nbMouvements: number): string {
  return `Ce lot a un historique de ${nbMouvements} ${nbMouvements === 1 ? 'mouvement' : 'mouvements'}. Il reste visible dans l'historique de la variété, avec son entrée initiale.`
}

/** Encadré de la confirmation d'un lot sans mouvement qui contient encore des graines. */
export function texteGrainesRestantes(graines: number): string {
  const { nombre, unite } = formaterReste(graines)
  const retrait = graines > 1 ? 'Elles seront retirées' : 'Elle sera retirée'
  return `Ce lot contient encore ${nombre} ${unite}. ${retrait} du stock de la variété.`
}

/**
 * Réglages de la confirmation de suppression. Un lot épuisé qui a un historique
 * se supprime en gardant ses mouvements (encadré ambre, bouton « Supprimer le lot »).
 * Un lot qui a encore des graines et un historique affiche d'emblée le refus
 * (le bouton est alors désactivé, voir `suppressionBloquee`) ; le serveur garde
 * son refus et son message, s'il survient, prend la place de l'encadré. Un lot sans
 * mouvement qui a encore des graines se supprime, avec un encadré qui dit que
 * ses graines quittent le stock de la variété.
 */
export function parametresSuppression(
  lot: Pick<LotListe, 'quantiteRestante' | 'nbMouvements'>,
  erreurServeur: string | null,
): { warning: string | undefined; libelleConfirmation: string | undefined } {
  const avecHistorique = estLotEpuise(lot) && lot.nbMouvements > 0
  const avecGraines = lot.quantiteRestante > 0 && lot.nbMouvements === 0
  const texteLocal = suppressionBloquee(lot)
    ? messageLotAvecHistoriqueEtReste(lot.quantiteRestante)
    : avecHistorique
      ? texteHistoriqueLot(lot.nbMouvements)
      : avecGraines
        ? texteGrainesRestantes(lot.quantiteRestante)
        : undefined
  return {
    warning: erreurServeur ?? texteLocal,
    libelleConfirmation: avecHistorique ? LIBELLE_SUPPRESSION_LOT : undefined,
  }
}

/** Après un mouvement qui vide le lot : l'avertir qu'il quitte la liste, sauf si les épuisés sont affichés. */
export function messageApresMouvement(resteLot: number, epuisesAffiches: boolean): string | undefined {
  return resteLot === 0 && !epuisesAffiches ? MESSAGE_LOT_EPUISE_MASQUE : undefined
}
