import { describe, expect, it } from 'vitest'

import { grainesDisponibles, mentionDateDepassee } from '../disponible'
import { debutJourDateLimite, statutDateLimite } from '../liste-lots'

describe('graines disponibles : le total moins les lots à date dépassée', () => {
  it.each([
    [100, 30, 70],
    [100, 0, 100],
    [100, undefined, 100],
    [20, 30, 0],
    [null, 0, null],
    [undefined, undefined, null],
  ])('total %s, dépassées %s : %s', (total, depassees, attendu) => {
    expect(grainesDisponibles(total, depassees)).toBe(attendu)
  })

  it('mention seulement quand il y a des graines à date dépassée', () => {
    expect(mentionDateDepassee(1200)).toBe(`dont ${(1200).toLocaleString('fr-FR')} à date dépassée`)
    expect(mentionDateDepassee(0)).toBeNull()
    expect(mentionDateDepassee(undefined)).toBeNull()
  })

  it('même jour limite que le badge : le jour de la limite, la graine est encore disponible', () => {
    const soir = new Date(2026, 11, 28, 23, 30)
    const matin = new Date(2026, 11, 29, 0, 30)
    expect(debutJourDateLimite(soir).toISOString()).toBe('2026-12-28T00:00:00.000Z')
    expect(statutDateLimite('2026-12-28', soir)).not.toBe('depassee')
    expect(statutDateLimite('2026-12-28', matin)).toBe('depassee')
    expect(debutJourDateLimite(matin).toISOString()).toBe('2026-12-29T00:00:00.000Z')
  })
})
