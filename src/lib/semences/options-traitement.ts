/**
 * Cases Bio / Non traité / Enrobé d'un lot (saisie en grille et modification).
 *
 * Cocher Bio coche Non traité par défaut ; décocher Bio n'y touche pas ; Enrobé
 * est indépendant. Dès que l'utilisateur a changé Non traité à la main
 * (`nonTraiteModifie`), Bio ne la touche plus.
 */

export type ChampOptionTraitement = 'bio' | 'nonTraite' | 'enrobe'

export interface OptionsTraitement {
  bio: boolean
  nonTraite: boolean
  enrobe: boolean
  /** Vrai quand Non traité a été coché ou décoché à la main. */
  nonTraiteModifie?: boolean
}

export const AIDE_OPTIONS_TRAITEMENT =
  "Bio : semences issues d'un circuit bio ou paysan, cochez Non traité si aucun traitement n'a été fait. Enrobé : graines enrobées (argile, pelliculage) pour faciliter le semis."

/** Patch à appliquer à l'état quand l'utilisateur change une des trois cases. */
export function changerOptionTraitement(
  etat: OptionsTraitement,
  champ: ChampOptionTraitement,
  coche: boolean,
): Partial<OptionsTraitement> {
  if (champ === 'nonTraite') return { nonTraite: coche, nonTraiteModifie: true }
  if (champ === 'enrobe') return { enrobe: coche }
  if (coche && !etat.nonTraiteModifie) return { bio: true, nonTraite: true }
  return { bio: coche }
}
