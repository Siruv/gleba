/**
 * Entrée initiale d'un lot : le mouvement `entree` écrit à la création du lot
 * (variation = reste = quantité initiale). Ce n'est PAS un historique : tout
 * test « le lot a des mouvements » l'exclut avec `HORS_ENTREE`, et elle ne
 * s'annule pas (le lot se supprime). Module pur, sans Prisma.
 */
export const TYPE_ENTREE = 'entree'

/** Filtre Prisma des vrais mouvements : tout sauf l'entrée initiale. */
export const HORS_ENTREE = { type: { not: TYPE_ENTREE } } as const

/** Clé d'idempotence de l'entrée d'un lot (unique par utilisateur). */
export const cleEntree = (lotId: string): string => `${TYPE_ENTREE}:${lotId}`

export const MESSAGE_ENTREE_NON_ANNULABLE = "L'entrée d'un lot ne s'annule pas : supprimez le lot si c'est une erreur."
