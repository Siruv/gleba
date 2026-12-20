/**
 * Cases Bio / Non traité / Enrobé du formulaire d'un lot.
 */
import { describe, expect, it } from 'vitest'
import { AIDE_OPTIONS_TRAITEMENT, changerOptionTraitement, type OptionsTraitement } from '../options-traitement'

const vide: OptionsTraitement = { bio: false, nonTraite: false, enrobe: false }
const appliquer = (etat: OptionsTraitement, champ: 'bio' | 'nonTraite' | 'enrobe', coche: boolean): OptionsTraitement => ({
  ...etat,
  ...changerOptionTraitement(etat, champ, coche),
})

describe('changerOptionTraitement', () => {
  it('cocher Bio coche Non traité par défaut', () => {
    expect(appliquer(vide, 'bio', true)).toMatchObject({ bio: true, nonTraite: true, enrobe: false })
  })
  it('décocher Bio ne décoche pas Non traité', () => {
    const etat = appliquer(vide, 'bio', true)
    expect(appliquer(etat, 'bio', false)).toMatchObject({ bio: false, nonTraite: true })
  })
  it('Non traité peut être décoché après Bio, et Bio reste coché', () => {
    const etat = appliquer(appliquer(vide, 'bio', true), 'nonTraite', false)
    expect(etat).toMatchObject({ bio: true, nonTraite: false, nonTraiteModifie: true })
  })
  it("une case Non traité modifiée à la main n'est plus touchée par Bio", () => {
    let etat = appliquer(vide, 'bio', true)
    etat = appliquer(etat, 'nonTraite', false)
    etat = appliquer(etat, 'bio', false)
    etat = appliquer(etat, 'bio', true)
    expect(etat.nonTraite).toBe(false)
  })
  it('Non traité coché à la main avant Bio reste coché', () => {
    const etat = appliquer(appliquer(vide, 'nonTraite', true), 'bio', true)
    expect(etat).toMatchObject({ bio: true, nonTraite: true })
  })
  it('Enrobé est indépendant', () => {
    expect(appliquer(vide, 'enrobe', true)).toEqual({ bio: false, nonTraite: false, enrobe: true })
    expect(appliquer({ ...vide, bio: true, nonTraite: true, enrobe: true }, 'enrobe', false)).toMatchObject({
      bio: true,
      nonTraite: true,
      enrobe: false,
    })
    expect(appliquer(vide, 'bio', true).enrobe).toBe(false)
  })
})

describe("texte d'aide", () => {
  it('texte exact', () => {
    expect(AIDE_OPTIONS_TRAITEMENT).toBe(
      "Bio : semences issues d'un circuit bio ou paysan, cochez Non traité si aucun traitement n'a été fait. Enrobé : graines enrobées (argile, pelliculage) pour faciliter le semis.",
    )
  })
})
