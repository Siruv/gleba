/**
 * Lots de semences (journal, brique A) : fonctions pures, sans base.
 */
import { describe, expect, it } from 'vitest'
import {
  calculerDateLimite,
  convertirPoidsEnGraines,
  normaliserLigneLot,
  sommeRestes,
} from '../lots'

const jour = (iso: string) => new Date(`${iso}T00:00:00.000Z`)

describe('calculerDateLimite', () => {
  it('ajoute des mois calendaires', () => {
    expect(calculerDateLimite(jour('2026-03-15'), 24)).toEqual(jour('2028-03-15'))
  })

  it('garde la fin de mois : 31 janvier + 1 mois = 28 février', () => {
    expect(calculerDateLimite(jour('2026-01-31'), 1)).toEqual(jour('2026-02-28'))
  })

  it('garde la fin de mois en année bissextile : 31 janvier 2028 + 1 mois = 29 février', () => {
    expect(calculerDateLimite(jour('2028-01-31'), 1)).toEqual(jour('2028-02-29'))
  })

  it('franchit le changement d\'année', () => {
    expect(calculerDateLimite(jour('2026-11-30'), 3)).toEqual(jour('2027-02-28'))
  })

  it('0 mois rend la date d\'entrée', () => {
    expect(calculerDateLimite(jour('2026-06-10'), 0)).toEqual(jour('2026-06-10'))
  })

  it('rend null sans viabilité renseignée', () => {
    expect(calculerDateLimite(jour('2026-06-10'), null)).toBeNull()
    expect(calculerDateLimite(jour('2026-06-10'), undefined)).toBeNull()
  })

  it('refuse une viabilité négative ou non entière', () => {
    expect(() => calculerDateLimite(jour('2026-06-10'), -1)).toThrow(RangeError)
    expect(() => calculerDateLimite(jour('2026-06-10'), 1.5)).toThrow(RangeError)
  })

  it('ignore l\'heure et le fuseau : lit le jour en UTC', () => {
    expect(calculerDateLimite(new Date('2026-01-31T23:30:00.000Z'), 1)).toEqual(jour('2026-02-28'))
  })
})

describe('convertirPoidsEnGraines', () => {
  it('multiplie le poids par les graines par gramme', () => {
    expect(convertirPoidsEnGraines(2, 300)).toBe(600)
  })

  it('arrondit à l\'entier le plus proche', () => {
    expect(convertirPoidsEnGraines(1, 2.4)).toBe(2)
    expect(convertirPoidsEnGraines(1, 2.5)).toBe(3)
  })

  it('rend au moins 1 graine pour un poids minuscule', () => {
    expect(convertirPoidsEnGraines(0.001, 10)).toBe(1)
  })

  it('refuse un poids nul, négatif ou non fini', () => {
    expect(() => convertirPoidsEnGraines(0, 300)).toThrow(RangeError)
    expect(() => convertirPoidsEnGraines(-2, 300)).toThrow(RangeError)
    expect(() => convertirPoidsEnGraines(Number.NaN, 300)).toThrow(RangeError)
  })

  it('refuse des graines par gramme absentes ou nulles', () => {
    expect(() => convertirPoidsEnGraines(2, 0)).toThrow(RangeError)
    expect(() => convertirPoidsEnGraines(2, null)).toThrow(RangeError)
  })
})

describe('normaliserLigneLot', () => {
  it('garde une quantité en graines telle quelle', () => {
    expect(normaliserLigneLot({ quantite: 250, unite: 'graines' }, { nbGrainesG: null })).toEqual({
      ok: true,
      quantite: 250,
      convertiDepuisG: null,
    })
  })

  it('refuse des graines non entières ou nulles', () => {
    for (const quantite of [0, -3, 12.5, Number.NaN]) {
      const r = normaliserLigneLot({ quantite, unite: 'graines' }, { nbGrainesG: 300 })
      expect(r.ok).toBe(false)
    }
  })

  it('convertit des grammes quand la variété a ses graines par gramme', () => {
    expect(normaliserLigneLot({ quantite: 0.5, unite: 'g' }, { nbGrainesG: 300 })).toEqual({
      ok: true,
      quantite: 150,
      convertiDepuisG: { poidsG: 0.5, nbGrainesG: 300 },
    })
  })

  it('refuse des grammes sans graines par gramme, avec un message clair', () => {
    const r = normaliserLigneLot({ quantite: 2, unite: 'g' }, { nbGrainesG: null })
    expect(r).toEqual({
      ok: false,
      error: 'Renseignez les graines par gramme de la variété pour saisir en grammes.',
    })
    expect(normaliserLigneLot({ quantite: 2, unite: 'g' }, { nbGrainesG: 0 }).ok).toBe(false)
  })

  it('refuse des grammes négatifs ou nuls', () => {
    expect(normaliserLigneLot({ quantite: 0, unite: 'g' }, { nbGrainesG: 300 }).ok).toBe(false)
    expect(normaliserLigneLot({ quantite: -1, unite: 'g' }, { nbGrainesG: 300 }).ok).toBe(false)
  })

  it('refuse une unité inconnue', () => {
    const r = normaliserLigneLot({ quantite: 5, unite: 'kg' as never }, { nbGrainesG: 300 })
    expect(r.ok).toBe(false)
  })
})

describe('sommeRestes', () => {
  it('additionne les restes des lots', () => {
    expect(sommeRestes([{ quantiteRestante: 100 }, { quantiteRestante: 40 }, { quantiteRestante: 0 }])).toBe(140)
  })

  it('rend 0 sans lot', () => {
    expect(sommeRestes([])).toBe(0)
  })
})
