/**
 * Création d'une variété privée depuis la page Stocks : POST /api/varietes
 * (le nom saisi voyage dans `id`) puis PATCH /api/stocks (type `variete`).
 */
import { describe, expect, it, vi } from 'vitest'
import { creerVarieteAvecStock, trouverDoublonVariete } from '../creation-variete-stock'

const existantes = [
  { id: 'Marmande', varieteNom: 'Marmande', especeId: 'Tomate' },
  { id: 'cl123', varieteNom: 'Cœur de Bœuf', especeId: 'Tomate' },
]

function reponse(statut: number, corps: unknown) {
  return { ok: statut >= 200 && statut < 300, status: statut, json: async () => corps } as Response
}

describe('trouverDoublonVariete', () => {
  it('repère le même nom pour la même espèce, sans tenir compte de la casse ni des accents', () => {
    expect(trouverDoublonVariete(existantes, 'marmande', 'Tomate')?.id).toBe('Marmande')
    expect(trouverDoublonVariete(existantes, 'Coeur de Boeuf', 'Tomate')?.id).toBe('cl123')
  })

  it('ignore le même nom sur une autre espèce', () => {
    expect(trouverDoublonVariete(existantes, 'Marmande', 'Poivron')).toBeUndefined()
  })
})

describe('creerVarieteAvecStock', () => {
  it('refuse un doublon sans appeler le serveur', async () => {
    const appel = vi.fn()
    const r = await creerVarieteAvecStock({ nom: 'Marmande', especeId: 'Tomate' }, existantes, appel)
    expect(r.ok).toBe(false)
    expect(r.ok === false && r.error).toMatch(/existe déjà/)
    expect(appel).not.toHaveBeenCalled()
  })

  it('exige un nom et une espèce', async () => {
    const appel = vi.fn()
    expect((await creerVarieteAvecStock({ nom: '  ', especeId: 'Tomate' }, [], appel)).ok).toBe(false)
    expect((await creerVarieteAvecStock({ nom: 'X', especeId: '' }, [], appel)).ok).toBe(false)
    expect(appel).not.toHaveBeenCalled()
  })

  it('crée la variété privée (nom dans id, jamais de partage) puis enregistre le stock', async () => {
    const appel = vi.fn()
      .mockResolvedValueOnce(reponse(201, { id: 'cl999', nom: 'Ananas' }))
      .mockResolvedValueOnce(reponse(200, { success: true }))
    const r = await creerVarieteAvecStock(
      { nom: '  Ananas ', especeId: 'Tomate', fournisseurId: 'Kokopelli', nbGrainesG: 300, stockNbGraines: 30, stockGraines: 1.5 },
      existantes,
      appel,
    )
    expect(r).toEqual({ ok: true, varieteId: 'cl999' })

    const [urlPost, optsPost] = appel.mock.calls[0]
    expect(urlPost).toBe('/api/varietes')
    expect(optsPost.method).toBe('POST')
    const corpsPost = JSON.parse(optsPost.body)
    expect(corpsPost).toEqual({ id: 'Ananas', especeId: 'Tomate', fournisseurId: 'Kokopelli', nbGrainesG: 300 })
    expect(corpsPost).not.toHaveProperty('partageCommunaute')

    const [urlPatch, optsPatch] = appel.mock.calls[1]
    expect(urlPatch).toBe('/api/stocks')
    expect(optsPatch.method).toBe('PATCH')
    expect(JSON.parse(optsPatch.body)).toEqual({ type: 'variete', id: 'cl999', stockGraines: 1.5, stockNbGraines: 30 })
  })

  it('ne touche pas au stock quand aucune quantité n\'est saisie', async () => {
    const appel = vi.fn().mockResolvedValueOnce(reponse(201, { id: 'cl1' }))
    const r = await creerVarieteAvecStock({ nom: 'Neuve', especeId: 'Tomate' }, [], appel)
    expect(r).toEqual({ ok: true, varieteId: 'cl1' })
    expect(appel).toHaveBeenCalledTimes(1)
  })

  it('relaie le refus 409 du serveur', async () => {
    const appel = vi.fn().mockResolvedValueOnce(reponse(409, { error: 'Vous avez déjà une variété « X » pour cette espèce dans votre catalogue.' }))
    const r = await creerVarieteAvecStock({ nom: 'X', especeId: 'Tomate' }, [], appel)
    expect(r).toMatchObject({ ok: false, varieteCreee: false })
    expect(r.ok === false && r.error).toMatch(/déjà une variété/)
  })

  it('signale une variété créée dont le stock n\'a pas pu être enregistré', async () => {
    const appel = vi.fn()
      .mockResolvedValueOnce(reponse(201, { id: 'cl2' }))
      .mockResolvedValueOnce(reponse(400, { error: 'Stock invalide — stockNbGraines : trop petit' }))
    const r = await creerVarieteAvecStock({ nom: 'Y', especeId: 'Tomate', stockNbGraines: 5 }, [], appel)
    expect(r).toMatchObject({ ok: false, varieteCreee: true })
    expect(r.ok === false && r.error).toMatch(/variété a été créée/)
  })
})
