/**
 * Graines utilisables : le total des lots moins les restes à date limite dépassée.
 * Calculé à la volée ; `stockNbGraines` reste la somme de TOUS les lots.
 */
export function grainesDisponibles(total: number | null | undefined, depassees = 0): number | null {
  return total == null ? null : Math.max(0, total - depassees)
}

/** « dont 30 à date dépassée », ou rien. */
export function mentionDateDepassee(depassees: number | null | undefined): string | null {
  return depassees ? `dont ${depassees.toLocaleString('fr-FR')} à date dépassée` : null
}
