import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const mocks = vi.hoisted(() => ({
  requireAuthApi: vi.fn(),
  lireLot: vi.fn(),
  modifierLot: vi.fn(),
  supprimerLot: vi.fn(),
}))

vi.mock('@/lib/auth-utils', () => ({ requireAuthApi: mocks.requireAuthApi }))
vi.mock('@/lib/semences/journal', () => ({
  lireLot: mocks.lireLot,
  modifierLot: mocks.modifierLot,
  supprimerLot: mocks.supprimerLot,
}))

import { DELETE, GET, PATCH } from './route'

const params = { params: Promise.resolve({ id: 'lot-1' }) }
const requete = (methode: string, corps?: unknown, recherche = '') =>
  new NextRequest(`http://localhost/api/semences/lots/lot-1${recherche}`, {
    method: methode,
    ...(corps === undefined ? {} : { body: JSON.stringify(corps), headers: { 'content-type': 'application/json' } }),
  })

beforeEach(() => {
  vi.clearAllMocks()
  mocks.requireAuthApi.mockResolvedValue({ error: null, session: { user: { id: 'user-1' } } })
  mocks.lireLot.mockResolvedValue({ id: 'lot-1' })
  mocks.modifierLot.mockResolvedValue({ ok: true, lot: { id: 'lot-1' } })
  mocks.supprimerLot.mockResolvedValue({ ok: true, stock: { sansLot: false } })
})

describe('gardes d\'accès', () => {
  beforeEach(() => {
    mocks.requireAuthApi.mockResolvedValue({
      error: NextResponse.json({ error: 'Non autorisé' }, { status: 401 }),
      session: null,
    })
  })

  it('GET, PATCH et DELETE refusent sans session, rien n\'est appelé', async () => {
    expect((await GET(requete('GET'), params)).status).toBe(401)
    expect((await PATCH(requete('PATCH', { bio: true }), params)).status).toBe(401)
    expect((await DELETE(requete('DELETE'), params)).status).toBe(401)
    expect(mocks.lireLot).not.toHaveBeenCalled()
    expect(mocks.modifierLot).not.toHaveBeenCalled()
    expect(mocks.supprimerLot).not.toHaveBeenCalled()
  })
})

describe('GET /api/semences/lots/[id]', () => {
  it('rend le lot de l\'utilisateur connecté', async () => {
    const r = await GET(requete('GET'), params)
    expect(r.status).toBe(200)
    expect(mocks.lireLot).toHaveBeenCalledWith('user-1', 'lot-1')
  })

  it('lot inconnu ou d\'un autre compte : 404', async () => {
    mocks.lireLot.mockResolvedValue(null)
    const r = await GET(requete('GET'), params)
    expect(r.status).toBe(404)
    expect((await r.json()).error).toBe('Lot introuvable.')
  })
})

describe('PATCH /api/semences/lots/[id]', () => {
  it('modifie les métadonnées', async () => {
    const r = await PATCH(requete('PATCH', { bio: true, viabiliteMois: 36, dateEntree: '2026-05-01' }), params)
    expect(r.status).toBe(200)
    const [userId, id, modif] = mocks.modifierLot.mock.calls[0]
    expect([userId, id]).toEqual(['user-1', 'lot-1'])
    expect(modif).toMatchObject({ bio: true, viabiliteMois: 36 })
    expect(modif.dateEntree).toEqual(new Date('2026-05-01T00:00:00.000Z'))
  })

  it('ne transmet que les champs envoyés (aucun champ absent n\'est effacé)', async () => {
    await PATCH(requete('PATCH', { notes: 'x' }), params)
    expect(Object.keys(mocks.modifierLot.mock.calls[0][2])).toEqual(['notes'])
  })

  it('refuse toute modification de quantité, avec un message clair', async () => {
    for (const corps of [{ quantiteRestante: 5 }, { quantiteInitiale: 5 }, { quantite: 5 }]) {
      const r = await PATCH(requete('PATCH', corps), params)
      expect(r.status).toBe(400)
      expect((await r.json()).error).toBe(
        "La quantité d'un lot ne se modifie pas ici : elle se corrige par un ajustement du stock.",
      )
    }
    expect(mocks.modifierLot).not.toHaveBeenCalled()
  })

  it('refuse une viabilité négative', async () => {
    const r = await PATCH(requete('PATCH', { viabiliteMois: -2 }), params)
    expect(r.status).toBe(400)
    expect((await r.json()).error).toBe('La viabilité ne peut pas être négative.')
  })

  it('lot d\'un autre compte : 404 du service', async () => {
    mocks.modifierLot.mockResolvedValue({ ok: false, status: 404, error: 'Lot introuvable.' })
    const r = await PATCH(requete('PATCH', { bio: true }), params)
    expect(r.status).toBe(404)
  })
})

describe('DELETE /api/semences/lots/[id]', () => {
  it('supprime et rend l\'état du stock', async () => {
    const r = await DELETE(requete('DELETE'), params)
    expect(r.status).toBe(200)
    expect(mocks.supprimerLot).toHaveBeenCalledWith('user-1', 'lot-1', { avecHistorique: false })
    expect((await r.json()).data.stock).toEqual({ sansLot: false })
  })

  it('?avecHistorique=1 : l\'option est transmise, la réponse indique le nombre de mouvements effacés', async () => {
    mocks.supprimerLot.mockResolvedValue({ ok: true, stock: { sansLot: false }, mouvementsEfface: 4 })
    const r = await DELETE(requete('DELETE', undefined, '?avecHistorique=1'), params)
    expect(r.status).toBe(200)
    expect(mocks.supprimerLot).toHaveBeenCalledWith('user-1', 'lot-1', { avecHistorique: true })
    expect((await r.json()).data).toEqual({ stock: { sansLot: false }, mouvementsEfface: 4 })
  })

  it('toute autre valeur de avecHistorique : refusée en 400, rien n\'est supprimé', async () => {
    for (const valeur of ['oui', '2']) {
      const r = await DELETE(requete('DELETE', undefined, `?avecHistorique=${valeur}`), params)
      expect(r.status).toBe(400)
    }
    expect(mocks.supprimerLot).not.toHaveBeenCalled()
  })

  it('avecHistorique vide ou à 0 : ignoré, le lot ne perd pas son historique', async () => {
    for (const recherche of ['?avecHistorique=', '?avecHistorique=0']) {
      await DELETE(requete('DELETE', undefined, recherche), params)
      expect(mocks.supprimerLot).toHaveBeenLastCalledWith('user-1', 'lot-1', { avecHistorique: false })
    }
  })

  it('refus du service : son message exact et son statut', async () => {
    const message = 'Ce lot est épuisé et a un historique : il est masqué de la liste. Vous pouvez aussi le supprimer avec son historique.'
    mocks.supprimerLot.mockResolvedValue({ ok: false, status: 409, error: message })
    const r = await DELETE(requete('DELETE'), params)
    expect(r.status).toBe(409)
    expect((await r.json()).error).toBe(message)
  })

  it('lot d\'un autre compte : 404', async () => {
    mocks.supprimerLot.mockResolvedValue({ ok: false, status: 404, error: 'Lot introuvable.' })
    const r = await DELETE(requete('DELETE'), params)
    expect(r.status).toBe(404)
  })

  it('erreur interne : 500 sans détail technique', async () => {
    mocks.supprimerLot.mockRejectedValue(new Error('panne base'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = await DELETE(requete('DELETE'), params)
    expect(r.status).toBe(500)
    expect(JSON.stringify(await r.json())).not.toContain('panne base')
  })
})
