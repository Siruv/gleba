import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const mocks = vi.hoisted(() => ({
  requireAuthApi: vi.fn(),
  creerLots: vi.fn(),
  listerLots: vi.fn(),
}))

vi.mock('@/lib/auth-utils', () => ({ requireAuthApi: mocks.requireAuthApi }))
vi.mock('@/lib/semences/journal', () => ({
  creerLots: mocks.creerLots,
  listerLots: mocks.listerLots,
}))

import { GET, POST } from './route'

const corpsValide = {
  origine: 'achat',
  fournisseurId: 'Agrosemens',
  dateEntree: '2026-12-17',
  reference: 'F-2026-12',
  lignes: [{ varieteId: 'tomate-a', quantite: 2, unite: 'g', viabiliteMois: 24 }],
}

const post = (corps: unknown) =>
  POST(
    new NextRequest('http://localhost/api/semences/lots', {
      method: 'POST',
      body: typeof corps === 'string' ? corps : JSON.stringify(corps),
      headers: { 'content-type': 'application/json' },
    }),
  )

beforeEach(() => {
  vi.clearAllMocks()
  mocks.requireAuthApi.mockResolvedValue({ error: null, session: { user: { id: 'user-1' } } })
  mocks.listerLots.mockResolvedValue({ lots: [], epuisesMasques: 0 })
  mocks.creerLots.mockResolvedValue({ ok: true, lots: [{ id: 'lot-1' }], reprises: [], stocks: [] })
})

describe('gardes d\'accès', () => {
  const refus = () => ({ error: NextResponse.json({ error: 'Non autorisé' }, { status: 401 }), session: null })

  it('GET : sans session (ou module, rôle, abonnement refusés), rien n\'est lu', async () => {
    mocks.requireAuthApi.mockResolvedValue(refus())
    const r = await GET(new NextRequest('http://localhost/api/semences/lots'))
    expect(r.status).toBe(401)
    expect(mocks.listerLots).not.toHaveBeenCalled()
  })

  it('POST : sans session, ou écriture interdite en lecture seule, rien n\'est créé', async () => {
    mocks.requireAuthApi.mockResolvedValue({
      error: NextResponse.json({ error: 'Lecture seule' }, { status: 403 }),
      session: null,
    })
    const r = await post(corpsValide)
    expect(r.status).toBe(403)
    expect(mocks.creerLots).not.toHaveBeenCalled()
  })
})

describe('GET /api/semences/lots', () => {
  it('liste les lots du seul utilisateur connecté avec les filtres de l\'URL', async () => {
    const r = await GET(
      new NextRequest('http://localhost/api/semences/lots?varieteId=tomate-a&fournisseurId=Agrosemens&especeId=Tomate&recherche=F-20'),
    )
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ data: [], epuisesMasques: 0 })
    expect(mocks.listerLots).toHaveBeenCalledWith('user-1', {
      varieteId: 'tomate-a',
      fournisseurId: 'Agrosemens',
      especeId: 'Tomate',
      recherche: 'F-20',
    })
  })

  it('epuises=1 : les lots épuisés sont demandés ; sans le paramètre, ils ne le sont pas', async () => {
    await GET(new NextRequest('http://localhost/api/semences/lots?epuises=1'))
    expect(mocks.listerLots).toHaveBeenLastCalledWith('user-1', { epuises: true })
    await GET(new NextRequest('http://localhost/api/semences/lots?epuises=0'))
    expect(mocks.listerLots).toHaveBeenLastCalledWith('user-1', { epuises: false })
    await GET(new NextRequest('http://localhost/api/semences/lots'))
    expect(mocks.listerLots).toHaveBeenLastCalledWith('user-1', {})
  })

  it('rend le compteur des lots épuisés masqués à côté des lots', async () => {
    mocks.listerLots.mockResolvedValue({ lots: [{ id: 'l1', nbMouvements: 2 }], epuisesMasques: 2 })
    const r = await GET(new NextRequest('http://localhost/api/semences/lots'))
    expect(await r.json()).toEqual({ data: [{ id: 'l1', nbMouvements: 2 }], epuisesMasques: 2 })
  })

  it('epuises invalide : 400, rien n\'est lu', async () => {
    const r = await GET(new NextRequest('http://localhost/api/semences/lots?epuises=peut-etre'))
    expect(r.status).toBe(400)
    expect(mocks.listerLots).not.toHaveBeenCalled()
  })

  it('ignore les filtres vides', async () => {
    await GET(new NextRequest('http://localhost/api/semences/lots?varieteId='))
    expect(mocks.listerLots).toHaveBeenCalledWith('user-1', {})
  })

  it('erreur interne : 500 sans détail technique', async () => {
    mocks.listerLots.mockRejectedValue(new Error('connexion perdue'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = await GET(new NextRequest('http://localhost/api/semences/lots'))
    expect(r.status).toBe(500)
    expect(JSON.stringify(await r.json())).not.toContain('connexion perdue')
  })
})

describe('POST /api/semences/lots', () => {
  it('crée les lots : 201, entête et lignes séparés, utilisateur de la session', async () => {
    const r = await post(corpsValide)
    expect(r.status).toBe(201)
    const [userId, entete, lignes] = mocks.creerLots.mock.calls[0]
    expect(userId).toBe('user-1')
    expect(entete).toMatchObject({ origine: 'achat', fournisseurId: 'Agrosemens', reference: 'F-2026-12' })
    expect(entete.dateEntree).toEqual(new Date('2026-12-17T00:00:00.000Z'))
    expect(lignes).toHaveLength(1)
    expect(lignes[0]).toMatchObject({ varieteId: 'tomate-a', quantite: 2, unite: 'g', viabiliteMois: 24, bio: false })
    expect((await r.json()).success).toBe(true)
  })

  it('rend les lots, les lots de reprise et les stocks synchronisés', async () => {
    const reprise = { id: 'lot-0', origine: 'reprise' }
    const stocks = [{ varieteId: 'tomate-a', stockNbGraines: 80, nbLots: 2, sansLot: false, message: null }]
    mocks.creerLots.mockResolvedValue({ ok: true, lots: [{ id: 'lot-1' }], reprises: [reprise], stocks })
    const r = await post(corpsValide)
    expect(r.status).toBe(201)
    expect((await r.json()).data).toEqual({ lots: [{ id: 'lot-1' }], reprises: [reprise], stocks })
  })

  it('JSON illisible : 400', async () => {
    const r = await post('{pas du json')
    expect(r.status).toBe(400)
    expect((await r.json()).error).toBe('Corps de requête invalide.')
  })

  it('refuse une saisie sans ligne, avec un message clair', async () => {
    const r = await post({ ...corpsValide, lignes: [] })
    expect(r.status).toBe(400)
    expect((await r.json()).error).toBe('Ajoutez au moins une ligne.')
    expect(mocks.creerLots).not.toHaveBeenCalled()
  })

  it('refuse une date absente ou impossible (31 février)', async () => {
    for (const dateEntree of [undefined, '2026-02-31', 'hier']) {
      const r = await post({ ...corpsValide, dateEntree })
      expect(r.status).toBe(400)
      expect((await r.json()).error).toBe('Indiquez une date valide (AAAA-MM-JJ).')
    }
    expect(mocks.creerLots).not.toHaveBeenCalled()
  })

  it('nomme la ligne fautive', async () => {
    const r = await post({
      ...corpsValide,
      lignes: [corpsValide.lignes[0], { varieteId: 'tomate-a', quantite: -4, unite: 'graines' }],
    })
    expect(r.status).toBe(400)
    expect((await r.json()).error).toBe('Ligne 2 : La quantité doit être supérieure à zéro.')
  })

  it('refuse l\'origine « reprise » (réservée à la migration)', async () => {
    const r = await post({ ...corpsValide, origine: 'reprise' })
    expect(r.status).toBe(400)
    expect(mocks.creerLots).not.toHaveBeenCalled()
  })

  it('rend l\'échec métier du service avec son statut (ex. grammes sans graines par gramme)', async () => {
    mocks.creerLots.mockResolvedValue({
      ok: false,
      status: 400,
      error: 'Renseignez les graines par gramme de la variété pour saisir en grammes.',
    })
    const r = await post(corpsValide)
    expect(r.status).toBe(400)
    expect((await r.json()).error).toBe('Renseignez les graines par gramme de la variété pour saisir en grammes.')
  })

  it('variété d\'un autre compte : 404 du service', async () => {
    mocks.creerLots.mockResolvedValue({ ok: false, status: 404, error: 'Variété introuvable.' })
    const r = await post(corpsValide)
    expect(r.status).toBe(404)
  })

  it('erreur interne : 500 sans détail technique', async () => {
    mocks.creerLots.mockRejectedValue(new Error('panne base'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = await post(corpsValide)
    expect(r.status).toBe(500)
    expect(JSON.stringify(await r.json())).not.toContain('panne base')
  })
})
