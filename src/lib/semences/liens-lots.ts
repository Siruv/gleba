/**
 * Liens et libellés qui relient les écrans du nombre de graines aux lots :
 * « Voir les lots » (vue Lots filtrée sur la variété) et « Ajoutez un lot »
 * (page d'ajout avec la variété préremplie).
 */

/** Vue Lots de la page Stocks, filtrée sur une variété. */
export const lienVoirLots = (varieteId: string): string =>
  `/maraichage/stocks?vue=lots&variete=${encodeURIComponent(varieteId)}`

/** Page « Ajouter des lots », première ligne préremplie avec la variété. */
export const lienAjouterLot = (varieteId: string): string =>
  `/maraichage/stocks/lots/nouveau?variete=${encodeURIComponent(varieteId)}`

/** « Total de vos 3 lots » ; « Total de votre lot » pour un seul. */
export const libelleTotalLots = (nbLots: number): string =>
  nbLots === 1 ? 'Total de votre lot' : `Total de vos ${nbLots} lots`

/** Mention d'une variété dont tous les lots ont disparu mais dont l'historique est conservé. */
export const LIBELLE_AUCUN_LOT = 'Aucun lot en stock.'

/** « Voir l'historique » : visible dès que la variété a un lot ou un mouvement (un lot supprimé laisse les siens). */
export const historiqueAccessible = (nbLots?: number, nbMouvements?: number): boolean =>
  (nbLots ?? 0) > 0 || (nbMouvements ?? 0) > 0
