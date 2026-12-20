import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const mocks = vi.hoisted(() => ({ requireAuthApi: vi.fn(), annulerMouvement: vi.fn() }))

vi.mock('@/lib/auth-utils', () => ({ requireAuthApi: mocks.requireAuthApi }))
vi.mock('@/lib/semences/mouvements', () => ({ annulerMouvement: mocks.annulerMouvement }))

import { DELETE } from './route'

const params = { params: Promise.resolve({ id: 'm1' }) }
const requete = () => new NextRequest('http://localhost/api/semences/mouvements/m1', { method: 'DELETE' })

beforeEach(() => {
  vi.clearAllMocks()
  mocks.requireAuthApi.mockResolvedValue({ error: null, session: { user: { id: 'user-1' } } })
  mocks.annulerMouvement.mockResolvedValue({
    ok: true,
    lot: { id: 'lot-1', varieteId: 'tomate-a', numeroLot: 'L1', quantiteInitiale: 100, quantiteRestante: 100, reference: 'x' },
    stock: { varieteId: 'tomate-a', stockNbGraines: 150, nbLots: 2, sansLot: false, message: null },
  })
})

describe('DELETE /api/semences/mouvements/[id]', () => {
  it('sans session ou en lecture seule : refusé, rien n\'est annulé', async () => {
    mocks.requireAuthApi.mockResolvedValue({ error: NextResponse.json({ error: 'Lecture seule' }, { status: 403 }), session: null })
    expect((await DELETE(requete(), params)).status).toBe(403)
    expect(mocks.annulerMouvement).not.toHaveBeenCalled()
  })

  it('annule le mouvement de l\'utilisateur connecté et rend le lot et le nouveau total', async () => {
    const r = await DELETE(requete(), params)
    expect(r.status).toBe(200)
    expect(mocks.annulerMouvement).toHaveBeenCalledWith('user-1', 'm1')
    expect(await r.json()).toEqual({
      success: true,
      data: {
        lot: { id: 'lot-1', varieteId: 'tomate-a', numeroLot: 'L1', quantiteInitiale: 100, quantiteRestante: 100 },
        stock: { varieteId: 'tomate-a', stockNbGraines: 150, nbLots: 2, sansLot: false, message: null },
      },
    })
  })

  it('un mouvement qui n\'est pas le dernier du lot : 409 avec le message du service', async () => {
    const message = "Ce mouvement n'est pas le dernier de son lot : annulez d'abord les mouvements plus récents."
    mocks.annulerMouvement.mockResolvedValue({ ok: false, status: 409, error: message })
    const r = await DELETE(requete(), params)
    expect(r.status).toBe(409)
    expect(await r.json()).toEqual({ error: message })
  })

  it('un mouvement inconnu ou d\'un autre compte : 404', async () => {
    mocks.annulerMouvement.mockResolvedValue({ ok: false, status: 404, error: 'Mouvement introuvable.' })
    const r = await DELETE(requete(), params)
    expect(r.status).toBe(404)
    expect(await r.json()).toEqual({ error: 'Mouvement introuvable.' })
  })

  it('une panne interne rend 500 sans détail', async () => {
    mocks.annulerMouvement.mockRejectedValue(new Error('panne base'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = await DELETE(requete(), params)
    expect(r.status).toBe(500)
    expect(JSON.stringify(await r.json())).not.toContain('panne base')
  })
})
