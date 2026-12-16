/**
 * Lots de semences (journal, brique A) : règles pures, sans accès à la base.
 *
 * Un lot se compte en graines, à l'unité. Une saisie en grammes n'est acceptée
 * que si la variété connaît ses graines par gramme ; elle est convertie UNE fois,
 * à la création du lot, puis le lot reste en graines.
 */

export const ORIGINES_LOT = ['achat', 'production', 'echange', 'don_recu', 'reprise'] as const
export type OrigineLot = (typeof ORIGINES_LOT)[number]

export const UNITES_SAISIE_LOT = ['graines', 'g'] as const
export type UniteSaisieLot = (typeof UNITES_SAISIE_LOT)[number]

export const MESSAGE_GRAINES_G_REQUIS =
  'Renseignez les graines par gramme de la variété pour saisir en grammes.'

/**
 * Date limite d'un lot : date d'entrée + `viabiliteMois` mois calendaires, fin
 * de mois conservée (31 janvier + 1 mois = 28 février). Les dates d'un lot sont
 * des jours sans heure : le jour est lu et rendu en UTC (minuit UTC).
 * Sans viabilité renseignée : `null`.
 */
export function calculerDateLimite(
  dateEntree: Date,
  viabiliteMois: number | null | undefined,
): Date | null {
  if (viabiliteMois === null || viabiliteMois === undefined) return null
  if (!Number.isInteger(viabiliteMois) || viabiliteMois < 0) {
    throw new RangeError('La viabilité doit être un nombre entier de mois, zéro ou plus.')
  }
  const total = dateEntree.getUTCFullYear() * 12 + dateEntree.getUTCMonth() + viabiliteMois
  const annee = Math.floor(total / 12)
  const mois = total % 12
  const dernierJour = new Date(Date.UTC(annee, mois + 1, 0)).getUTCDate()
  return new Date(Date.UTC(annee, mois, Math.min(dateEntree.getUTCDate(), dernierJour)))
}

/**
 * Nombre de graines pour un poids en grammes : arrondi à l'entier le plus
 * proche, minimum 1.
 */
export function convertirPoidsEnGraines(poidsG: number, nbGrainesG: number | null | undefined): number {
  if (!Number.isFinite(poidsG) || poidsG <= 0) {
    throw new RangeError('Le poids doit être supérieur à zéro.')
  }
  if (typeof nbGrainesG !== 'number' || !Number.isFinite(nbGrainesG) || nbGrainesG <= 0) {
    throw new RangeError(MESSAGE_GRAINES_G_REQUIS)
  }
  return Math.max(1, Math.round(poidsG * nbGrainesG))
}

export interface LigneLotSaisie {
  quantite: number
  unite: UniteSaisieLot
}

export type LigneLotNormalisee =
  | { ok: true; quantite: number; convertiDepuisG: { poidsG: number; nbGrainesG: number } | null }
  | { ok: false; error: string }

/**
 * Valide la quantité d'une ligne et la ramène en graines. `convertiDepuisG`
 * garde le poids saisi et le rapport utilisé quand une conversion a eu lieu.
 */
export function normaliserLigneLot(
  ligne: LigneLotSaisie,
  variete: { nbGrainesG: number | null | undefined },
): LigneLotNormalisee {
  const { quantite, unite } = ligne
  if (unite === 'graines') {
    if (!Number.isInteger(quantite) || quantite <= 0) {
      return { ok: false, error: 'Le nombre de graines doit être un entier supérieur à zéro.' }
    }
    return { ok: true, quantite, convertiDepuisG: null }
  }
  if (unite === 'g') {
    const nbGrainesG = variete.nbGrainesG
    if (typeof nbGrainesG !== 'number' || !Number.isFinite(nbGrainesG) || nbGrainesG <= 0) {
      return { ok: false, error: MESSAGE_GRAINES_G_REQUIS }
    }
    if (!Number.isFinite(quantite) || quantite <= 0) {
      return { ok: false, error: 'Le poids doit être supérieur à zéro.' }
    }
    return {
      ok: true,
      quantite: convertirPoidsEnGraines(quantite, nbGrainesG),
      convertiDepuisG: { poidsG: quantite, nbGrainesG },
    }
  }
  return { ok: false, error: 'Choisissez une unité : graines ou grammes.' }
}

/** Nombre de graines restant dans un ensemble de lots. */
export function sommeRestes(lots: ReadonlyArray<{ quantiteRestante: number }>): number {
  return lots.reduce((somme, lot) => somme + lot.quantiteRestante, 0)
}
