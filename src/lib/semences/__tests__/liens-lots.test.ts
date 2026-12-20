import { describe, expect, it } from 'vitest'
import { historiqueAccessible, lienAjouterLot, lienVoirLots, libelleTotalLots, LIBELLE_AUCUN_LOT } from '../liens-lots'

describe('liens vers les lots', () => {
  it('« Voir les lots » : vue Lots de la page Stocks filtrée sur la variété', () => {
    expect(lienVoirLots('v1')).toBe('/maraichage/stocks?vue=lots&variete=v1')
  })
  it("« Ajoutez un lot » : page d'ajout avec la variété préremplie", () => {
    expect(lienAjouterLot('v1')).toBe('/maraichage/stocks/lots/nouveau?variete=v1')
  })
  it('un identifiant de variété est encodé (cuid ou nom avec espaces et accents)', () => {
    expect(lienVoirLots('Cœur de bœuf')).toBe('/maraichage/stocks?vue=lots&variete=C%C5%93ur%20de%20b%C5%93uf')
    expect(lienAjouterLot('a&b=c')).toBe('/maraichage/stocks/lots/nouveau?variete=a%26b%3Dc')
  })
})

describe('libelleTotalLots', () => {
  it('« Total de vos N lots » ; au singulier, « Total de votre lot »', () => {
    expect(libelleTotalLots(3)).toBe('Total de vos 3 lots')
    expect(libelleTotalLots(2)).toBe('Total de vos 2 lots')
    expect(libelleTotalLots(1)).toBe('Total de votre lot')
  })
})

describe("« Voir l'historique » : condition d'affichage", () => {
  it('affiché dès que la variété a un lot OU un mouvement', () => {
    expect(historiqueAccessible(3, 0)).toBe(true)
    expect(historiqueAccessible(0, 4)).toBe(true)
    expect(historiqueAccessible(2, 5)).toBe(true)
  })
  it('absent sans lot ni mouvement, ou compteurs absents', () => {
    expect(historiqueAccessible(0, 0)).toBe(false)
    expect(historiqueAccessible(undefined, undefined)).toBe(false)
  })
  it('texte sans lot', () => {
    expect(LIBELLE_AUCUN_LOT).toBe('Aucun lot en stock.')
  })
})
