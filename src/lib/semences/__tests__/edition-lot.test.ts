/**
 * Modification d'un lot (dialogue de la vue « Lots ») : formulaire en texte,
 * date limite recalculée, corps du PATCH contrôlé avec les règles du serveur.
 */
import { describe, expect, it } from 'vitest'
import { modifierLotSchema } from '@/lib/validations/lotSemences'
import {
  dateLimiteCalculee,
  formulaireDepuisLot,
  validerFormulaireLot,
  type FormulaireLot,
} from '../edition-lot'
import type { LotListe } from '../liste-lots'

const lotExistant: LotListe = {
  id: 'l1',
  varieteId: 'v1',
  origine: 'achat',
  fournisseurId: 'Biaugerme',
  numeroLot: 'MR-22',
  reference: 'F-2026-04',
  dateEntree: '2026-03-10T00:00:00.000Z',
  quantiteInitiale: 500,
  quantiteRestante: 420,
  prixTotal: 3.5,
  viabiliteMois: 24,
  dateLimite: '2028-03-10T00:00:00.000Z',
  bio: true,
  nonTraite: false,
  enrobe: false,
  traitement: 'Thirame',
  notes: 'Sachet entamé',
  createdAt: '2026-03-10T08:00:00.000Z',
  variete: { id: 'v1', nom: 'Marmande', especeId: 'Tomate', nbGrainesG: 300 },
}

describe('formulaireDepuisLot', () => {
  it('reprend le lot en texte : date JJ/MM/AAAA, nombres lisibles, vides pour les absents', () => {
    expect(formulaireDepuisLot(lotExistant)).toEqual({
      fournisseurId: 'Biaugerme',
      numeroLot: 'MR-22',
      reference: 'F-2026-04',
      date: '10/03/2026',
      viabiliteMois: '24',
      prixTotal: '3.5',
      bio: true,
      nonTraite: false,
      enrobe: false,
      traitement: 'Thirame',
      notes: 'Sachet entamé',
    })
  })
  it('un lot de reprise sans rien : champs vides, un zéro reste un zéro', () => {
    const f = formulaireDepuisLot({
      ...lotExistant,
      fournisseurId: null,
      numeroLot: null,
      reference: null,
      viabiliteMois: 0,
      prixTotal: 0,
      traitement: null,
      notes: null,
    })
    expect(f).toMatchObject({ fournisseurId: '', numeroLot: '', reference: '', viabiliteMois: '0', prixTotal: '0', traitement: '', notes: '' })
  })
})

describe('dateLimiteCalculee', () => {
  it('date d’entrée + viabilité, en JJ/MM/AAAA, fin de mois conservée', () => {
    expect(dateLimiteCalculee('10/03/2026', '24')).toBe('10/03/2028')
    expect(dateLimiteCalculee('31/01/2026', '1')).toBe('28/02/2026')
  })
  it('viabilité vide, illisible ou date invalide : rien', () => {
    expect(dateLimiteCalculee('10/03/2026', '')).toBeNull()
    expect(dateLimiteCalculee('10/03/2026', 'abc')).toBeNull()
    expect(dateLimiteCalculee('31/02/2026', '12')).toBeNull()
    expect(dateLimiteCalculee('10/03/2026', '2,5')).toBeNull()
  })
})

describe('validerFormulaireLot', () => {
  const base: FormulaireLot = formulaireDepuisLot(lotExistant)

  it('le corps du PATCH passe le schéma du serveur et ne porte aucune quantité', () => {
    const r = validerFormulaireLot(base)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.corps).toEqual({
      fournisseurId: 'Biaugerme',
      numeroLot: 'MR-22',
      reference: 'F-2026-04',
      dateEntree: '2026-03-10',
      viabiliteMois: 24,
      prixTotal: 3.5,
      bio: true,
      nonTraite: false,
      enrobe: false,
      traitement: 'Thirame',
      notes: 'Sachet entamé',
    })
    expect(modifierLotSchema.safeParse(r.corps).success).toBe(true)
    expect(Object.keys(r.corps).join()).not.toMatch(/quantite/)
  })
  it('textes vides : null ; lot non traité : pas de traitement', () => {
    const r = validerFormulaireLot({ ...base, fournisseurId: '', numeroLot: ' ', reference: '', notes: '', viabiliteMois: '', prixTotal: '', nonTraite: true })
    expect(r).toMatchObject({
      ok: true,
      corps: { fournisseurId: null, numeroLot: null, reference: null, notes: null, viabiliteMois: null, prixTotal: null, traitement: null, nonTraite: true },
    })
  })
  it('décimale à la française pour le prix', () => {
    expect(validerFormulaireLot({ ...base, prixTotal: '3,50' })).toMatchObject({ ok: true, corps: { prixTotal: 3.5 } })
  })
  it('date illisible : le message de la page d’ajout', () => {
    expect(validerFormulaireLot({ ...base, date: '31/02/2026' })).toEqual({ ok: false, erreur: 'Indiquez une date valide (JJ/MM/AAAA).' })
    expect(validerFormulaireLot({ ...base, date: '' })).toEqual({ ok: false, erreur: 'Indiquez une date valide (JJ/MM/AAAA).' })
  })
  it('viabilité décimale ou négative, prix négatif ou illisible : message du serveur', () => {
    expect(validerFormulaireLot({ ...base, viabiliteMois: '2,5' })).toEqual({ ok: false, erreur: "La viabilité s'exprime en mois, nombre entier." })
    expect(validerFormulaireLot({ ...base, viabiliteMois: '-1' })).toEqual({ ok: false, erreur: 'La viabilité ne peut pas être négative.' })
    expect(validerFormulaireLot({ ...base, prixTotal: '-2' })).toEqual({ ok: false, erreur: 'Le prix ne peut pas être négatif.' })
    expect(validerFormulaireLot({ ...base, prixTotal: 'abc' })).toEqual({ ok: false, erreur: 'Le prix doit être un nombre.' })
  })
  it('texte trop long : message du serveur', () => {
    expect(validerFormulaireLot({ ...base, numeroLot: 'x'.repeat(101) })).toEqual({ ok: false, erreur: 'Le numéro de lot : 100 caractères au plus.' })
  })
})
