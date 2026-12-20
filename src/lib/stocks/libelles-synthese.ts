/**
 * Libellés accordés des cartes de synthèse de la page Stocks (le nombre est
 * affiché à part, en grand ; ces fonctions donnent la suite de la phrase).
 * En français, 0 et 1 restent au singulier.
 */

export function pluriel(n: number, singulier: string, plurielMot: string): string {
  return n >= 2 ? plurielMot : singulier
}

/** Cartes Semences et Plants : « variétés en stock sur 12 au référentiel ». */
export function libelleVarietesEnStock(n: number, total: number): string {
  return `${pluriel(n, 'variété', 'variétés')} en stock sur ${total} au référentiel`
}

export function libelleVarietesDisponibles(n: number): string {
  return `${pluriel(n, 'variété', 'variétés')} ${pluriel(n, 'disponible', 'disponibles')}`
}

export function libelleVarietesAvecStock(n: number): string {
  return `${pluriel(n, 'variété', 'variétés')} avec stock`
}

export function libelleProduits(n: number): string {
  return pluriel(n, 'produit', 'produits')
}

export function libelleEspecesEnStock(n: number): string {
  return `${pluriel(n, 'espèce', 'espèces')} en stock`
}
