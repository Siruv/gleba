/**
 * Libellés accordés des cartes de synthèse de la page Stocks.
 */
import { describe, expect, it } from 'vitest'
import {
  libelleEspecesEnStock,
  libelleProduits,
  libelleVarietesAvecStock,
  libelleVarietesDisponibles,
  libelleVarietesEnStock,
  pluriel,
} from '../libelles-synthese'

describe('pluriel', () => {
  it('0 et 1 restent au singulier, 2 et plus au pluriel', () => {
    expect(pluriel(0, 'variété', 'variétés')).toBe('variété')
    expect(pluriel(1, 'variété', 'variétés')).toBe('variété')
    expect(pluriel(2, 'variété', 'variétés')).toBe('variétés')
    expect(pluriel(375, 'variété', 'variétés')).toBe('variétés')
  })
})

describe('cartes de synthèse', () => {
  it('Semences et Plants : « variété(s) en stock sur N au référentiel »', () => {
    expect(libelleVarietesEnStock(1, 12)).toBe('variété en stock sur 12 au référentiel')
    expect(libelleVarietesEnStock(0, 12)).toBe('variété en stock sur 12 au référentiel')
    expect(libelleVarietesEnStock(3, 12)).toBe('variétés en stock sur 12 au référentiel')
    expect(libelleVarietesEnStock(1, 1)).toBe('variété en stock sur 1 au référentiel')
  })
  it('Plants d’arbres', () => {
    expect(libelleVarietesDisponibles(1)).toBe('variété disponible')
    expect(libelleVarietesDisponibles(4)).toBe('variétés disponibles')
    expect(libelleVarietesAvecStock(1)).toBe('variété avec stock')
    expect(libelleVarietesAvecStock(4)).toBe('variétés avec stock')
  })
  it('Fertilisants et Récoltes', () => {
    expect(libelleProduits(1)).toBe('produit')
    expect(libelleProduits(2)).toBe('produits')
    expect(libelleEspecesEnStock(1)).toBe('espèce en stock')
    expect(libelleEspecesEnStock(5)).toBe('espèces en stock')
  })
})
