/**
 * Historique d'un lot ou d'une variété : fonctions pures (libellés, variation
 * signée, filtre par type, règle du dernier mouvement, textes d'annulation).
 * Aucun accès à la base ni au navigateur.
 *
 * La règle « dernier mouvement » est celle de `annulerMouvement` (service
 * serveur) : le dernier d'un lot est le plus récemment CRÉÉ (`createdAt`, puis
 * `id`), pas le plus récent par date. Le serveur reste juge et répond 409 sinon.
 */
import { CAUSES_MOUVEMENT, CAUSES_PERTE, libelleCause } from './causes'
import { formaterDateLot, formaterReste, libelleNumeroLot } from './liste-lots'
import { titreLot } from './mouvement-lot'
import { TYPE_ENTREE } from './type-entree'

export interface MouvementHistorique {
  id: string
  /** NULL quand le lot a été supprimé : le mouvement reste dans l'historique de la variété. */
  lotId: string | null
  /** Numéro du lot recopié, pour nommer un lot supprimé. */
  lotNumero: string | null
  varieteId: string
  /** ISO : le jour du mouvement. */
  date: string
  type: string
  /** Signée : négative pour une sortie. */
  variation: number
  resteApres: number
  /** Code de `causes.ts` (ajustement et perte) ; `null` sinon. */
  cause: string | null
  motif: string | null
  notes: string | null
  createdAt: string
  lot: { id: string; numeroLot: string | null; reference: string | null; variete: { id: string; nom: string | null } } | null
}

export type FiltreHistorique = 'tous' | 'entree' | 'perte' | 'don' | 'vente' | 'echange' | 'ajustement'
export type TonVariation = 'positif' | 'negatif' | 'nul'

export const FILTRES_HISTORIQUE: ReadonlyArray<{ valeur: FiltreHistorique; libelle: string }> = [
  { valeur: 'tous', libelle: 'Tous' },
  { valeur: 'entree', libelle: 'Entrées' },
  { valeur: 'perte', libelle: 'Pertes' },
  { valeur: 'don', libelle: 'Dons' },
  { valeur: 'vente', libelle: 'Ventes' },
  { valeur: 'echange', libelle: 'Échanges' },
  { valeur: 'ajustement', libelle: 'Ajustements' },
]

const LIBELLES_TYPE: Record<string, string> = {
  entree: 'Entrée initiale',
  perte: 'Perte',
  don: 'Don',
  vente: 'Vente',
  echange: 'Échange',
  ajustement: 'Ajustement',
}

const MOINS = '\u2212'

/** Type en français ; un type inconnu (ex. `semis`, brique C) est rendu tel quel. */
export function libelleType(type: string): string {
  return LIBELLES_TYPE[type] ?? type
}

/** « +35 graines » (vert), « −10 graines » (rouge), « 0 graine » (gris) : le signe porte le sens. */
export function lectureVariation(variation: number): { texte: string; ton: TonVariation } {
  const { nombre, unite } = formaterReste(Math.abs(variation))
  if (variation > 0) return { texte: `+${nombre} ${unite}`, ton: 'positif' }
  if (variation < 0) return { texte: `${MOINS}${nombre} ${unite}`, ton: 'negatif' }
  return { texte: `${nombre} ${unite}`, ton: 'nul' }
}

export const LIBELLE_TOUTES_CAUSES = 'Toutes les causes'

/** Filtre par type, puis par cause (`''` ou absente : toutes). */
export function filtrerMouvements<T extends { type: string; cause?: string | null }>(
  mouvements: readonly T[],
  filtre: FiltreHistorique,
  cause: string = '',
): T[] {
  const duType = filtre === 'tous' ? [...mouvements] : mouvements.filter((m) => m.type === filtre)
  return cause ? duType.filter((m) => m.cause === cause) : duType
}

/** Causes de la liste déroulante : toutes pour Tous et Ajustements, celles d'une perte pour Pertes ; `null` (liste masquée) pour les autres types. */
export function causesDuFiltre(filtre: FiltreHistorique): ReadonlyArray<{ code: string; libelle: string }> | null {
  if (filtre === 'perte') return CAUSES_PERTE
  return filtre === 'tous' || filtre === 'ajustement' ? CAUSES_MOUVEMENT : null
}

/** Cause en libellé, précision et notes sur une ligne, ou `null` quand il n'y a rien. */
export function texteDetail(m: Pick<MouvementHistorique, 'motif' | 'notes'> & { cause?: string | null }): string | null {
  const parties = [libelleCause(m.cause), m.motif?.trim(), m.notes?.trim()].filter((p): p is string => Boolean(p))
  return parties.length > 0 ? parties.join(' · ') : null
}

/** Identifiants des mouvements annulables : le dernier créé de chaque lot, hors entrée initiale (sur la liste COMPLÈTE, jamais filtrée). */
export function derniersMouvementsParLot(mouvements: readonly MouvementHistorique[]): Set<string> {
  const derniers = new Map<string, MouvementHistorique>()
  for (const m of mouvements) {
    // L'entrée initiale et les mouvements d'un lot supprimé ne s'annulent pas.
    if (m.type === TYPE_ENTREE || m.lotId === null) continue
    const courant = derniers.get(m.lotId)
    const plusRecent =
      !courant ||
      m.createdAt > courant.createdAt ||
      (m.createdAt === courant.createdAt && m.id > courant.id)
    if (plusRecent) derniers.set(m.lotId, m)
  }
  return new Set([...derniers.values()].map((m) => m.id))
}

/** « Historique : Marmande #MR-22 » ; sans n° de lot, la variété seule. */
export function titreHistorique(nomVariete: string, numeroLot: string | null): string {
  return titreLot('Historique', nomVariete, numeroLot)
}

/** Une sortie rend ses graines au lot ; un ajout positif les retire. */
export function messageConfirmationAnnulation(variation: number): string {
  const n = Math.abs(variation)
  const nombre = n.toLocaleString('fr-FR')
  if (variation === 0) return 'Le mouvement sera annulé : le reste du lot ne change pas.'
  if (variation < 0) {
    return n === 1
      ? 'Le mouvement sera annulé et la graine reviendra dans le lot.'
      : `Le mouvement sera annulé et les ${nombre} graines reviendront dans le lot.`
  }
  return n === 1
    ? 'Le mouvement sera annulé et la graine sera retirée du lot.'
    : `Le mouvement sera annulé et les ${nombre} graines seront retirées du lot.`
}

/** « Mouvement annulé. Reste du lot : 100 graines. » */
export function messageAnnulation(resteLot: number): string {
  const { nombre, unite } = formaterReste(resteLot)
  return `Mouvement annulé. Reste du lot : ${nombre} ${unite}.`
}

/** Une seule lecture, au plus de mouvements que l'API permet (500) : pas d'appel par ligne. */
export function lienMouvements(cible: { lotId: string } | { varieteId: string }): string {
  const filtre = 'lotId' in cible ? `lotId=${encodeURIComponent(cible.lotId)}` : `varieteId=${encodeURIComponent(cible.varieteId)}`
  return `/api/semences/mouvements?${filtre}&limite=500`
}

/** Repère porté par les mouvements détachés d'un lot de reprise (qui n'a pas de numéro), écrit à la suppression du lot. */
export const REPERE_LOT_REPRISE = 'Reprise'

/** « Lot : #MR-22 », « Lot sans numéro », ou « Lot supprimé #MR-22 » / « Lot supprimé : Reprise » / « Lot supprimé » quand le lot n'existe plus. */
export function libelleLotMouvement(m: Pick<MouvementHistorique, 'lot'> & Partial<Pick<MouvementHistorique, 'lotNumero'>>): string {
  if (!m.lot && m.lotNumero?.trim() === REPERE_LOT_REPRISE) return `Lot supprimé : ${REPERE_LOT_REPRISE}`
  if (!m.lot) return m.lotNumero?.trim() ? `Lot supprimé ${libelleNumeroLot(m.lotNumero)}` : 'Lot supprimé'
  return m.lot.numeroLot?.trim() ? `Lot : ${libelleNumeroLot(m.lot.numeroLot)}` : 'Lot sans numéro'
}

export const dateMouvement = (m: Pick<MouvementHistorique, 'date'>): string => formaterDateLot(m.date)
