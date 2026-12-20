import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest, NextResponse } from 'next/server'

const mocks = vi.hoisted(() => ({
  requireAuthApi: vi.fn(),
  enregistrerSortie: vi.fn(),
  ajusterLot: vi.fn(),
  listerMouvements: vi.fn(),
}))

vi.mock('@/lib/auth-utils', () => ({ requireAuthApi: mocks.requireAuthApi }))
vi.mock('@/lib/semences/mouvements', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/semences/mouvements')>()),
  enregistrerSortie: mocks.enregistrerSortie,
  ajusterLot: mocks.ajusterLot,
  listerMouvements: mocks.listerMouvements,
}))

import { GET, POST } from './route'

const sortie = { type: 'perte', lotId: 'lot-1', quantite: 30, date: '2026-12-20', cause: 'moisissure_humidite', motif: 'Sachet humide', notes: 'Étiquette', cle: 'abc' }
const ecriture = (extra: object = {}) => ({
  ok: true,
  mouvement: { id: 'm1', variation: -30, resteApres: 70 },
  lot: { id: 'lot-1', varieteId: 'tomate-a', numeroLot: 'L1', quantiteInitiale: 100, quantiteRestante: 70, reference: 'interne' },
  stock: { varieteId: 'tomate-a', stockNbGraines: 120, nbLots: 2, sansLot: false, message: null },
  dejaEnregistre: false,
  ...extra,
})

const MESSAGE_CAUSE =
  'Choisissez la cause : recomptage, moisissure, germination ratée, ravageur, périmé, semé sans passer par Gleba, erreur de saisie ou autre.'
const MESSAGE_CAUSE_REFUSEE =
  "Une cause ne s'applique qu'aux pertes et aux ajustements : retirez-la pour un don, une vente ou un échange."

const post = (corps: unknown) =>
  POST(
    new NextRequest('http://localhost/api/semences/mouvements', {
      method: 'POST',
      body: typeof corps === 'string' ? corps : JSON.stringify(corps),
      headers: { 'content-type': 'application/json' },
    }),
  )
const get = (query = '') => GET(new NextRequest(`http://localhost/api/semences/mouvements${query}`))

beforeEach(() => {
  vi.clearAllMocks()
  mocks.requireAuthApi.mockResolvedValue({ error: null, session: { user: { id: 'user-1' } } })
  mocks.listerMouvements.mockResolvedValue([])
  mocks.enregistrerSortie.mockResolvedValue(ecriture())
  mocks.ajusterLot.mockResolvedValue(ecriture({ mouvement: { id: 'm2', variation: 40, resteApres: 140 } }))
})

describe('gardes d\'accès', () => {
  it('GET : sans session (ou module, rôle, abonnement refusés), rien n\'est lu', async () => {
    mocks.requireAuthApi.mockResolvedValue({ error: NextResponse.json({ error: 'Non autorisé' }, { status: 401 }), session: null })
    expect((await get()).status).toBe(401)
    expect(mocks.listerMouvements).not.toHaveBeenCalled()
  })

  it('POST : sans session, ou écriture interdite en lecture seule ou en démo, rien n\'est écrit', async () => {
    mocks.requireAuthApi.mockResolvedValue({ error: NextResponse.json({ error: 'Lecture seule' }, { status: 403 }), session: null })
    expect((await post(sortie)).status).toBe(403)
    expect(mocks.enregistrerSortie).not.toHaveBeenCalled()
    expect(mocks.ajusterLot).not.toHaveBeenCalled()
  })
})

describe('GET /api/semences/mouvements', () => {
  it('liste les mouvements du seul utilisateur connecté avec les filtres de l\'URL', async () => {
    const r = await get('?varieteId=tomate-a&lotId=lot-1&type=perte&du=2026-12-01&au=2026-12-31&limite=50')
    expect(r.status).toBe(200)
    expect(await r.json()).toEqual({ data: [] })
    expect(mocks.listerMouvements).toHaveBeenCalledWith('user-1', {
      varieteId: 'tomate-a',
      lotId: 'lot-1',
      type: 'perte',
      du: new Date('2026-12-01T00:00:00.000Z'),
      au: new Date('2026-12-31T00:00:00.000Z'),
      limite: 50,
    })
  })

  it('filtre par cause : transmis au service', async () => {
    await get('?type=perte&cause=ravageur')
    expect(mocks.listerMouvements).toHaveBeenCalledWith('user-1', { type: 'perte', cause: 'ravageur' })
  })

  it('cause inconnue : 400 avec le message du POST, rien n\'est lu', async () => {
    const r = await get('?cause=Ravageur')
    expect(r.status).toBe(400)
    expect(await r.json()).toEqual({ error: MESSAGE_CAUSE })
    expect(mocks.listerMouvements).not.toHaveBeenCalled()
  })

  it('ignore les filtres vides', async () => {
    await get('?varieteId=')
    expect(mocks.listerMouvements).toHaveBeenCalledWith('user-1', {})
  })

  it.each([
    ['?limite=abc', 'La limite doit être un nombre entier.'],
    ['?limite=501', 'La limite ne peut pas dépasser 500.'],
    ['?limite=0', "La limite doit être d'au moins 1."],
    ['?du=demain', 'Indiquez une date valide (AAAA-MM-JJ).'],
    ['?du=2026-12-31&au=2026-12-01', 'La date de début doit précéder la date de fin.'],
  ])('refuse %s (400)', async (query, message) => {
    const r = await get(query)
    expect(r.status).toBe(400)
    expect(await r.json()).toEqual({ error: message })
    expect(mocks.listerMouvements).not.toHaveBeenCalled()
  })

  it('une panne interne rend 500 sans détail', async () => {
    mocks.listerMouvements.mockRejectedValue(new Error('panne'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = await get()
    expect(r.status).toBe(500)
    expect(JSON.stringify(await r.json())).not.toContain('panne')
  })
})

describe('POST /api/semences/mouvements', () => {
  it('sortie : transmet le corps validé au service, répond 201 avec le mouvement, le reste du lot et le total de la variété', async () => {
    const r = await post(sortie)
    expect(r.status).toBe(201)
    expect(mocks.enregistrerSortie).toHaveBeenCalledWith('user-1', {
      type: 'perte',
      lotId: 'lot-1',
      quantite: 30,
      date: new Date('2026-12-20T00:00:00.000Z'),
      cause: 'moisissure_humidite',
      motif: 'Sachet humide',
      notes: 'Étiquette',
      cle: 'abc',
    })
    const { data, success } = await r.json()
    expect(success).toBe(true)
    expect(data.mouvement).toEqual({ id: 'm1', variation: -30, resteApres: 70 })
    expect(data.lot).toEqual({ id: 'lot-1', varieteId: 'tomate-a', numeroLot: 'L1', quantiteInitiale: 100, quantiteRestante: 70 })
    expect(data.stock.stockNbGraines).toBe(120)
    expect(data.dejaEnregistre).toBe(false)
    expect(mocks.ajusterLot).not.toHaveBeenCalled()
  })

  it.each(['perte', 'don', 'vente', 'echange'])('le type %s passe par le service des sorties', async (type) => {
    await post({ ...sortie, type, cause: type === 'perte' ? 'perime' : undefined })
    expect(mocks.enregistrerSortie.mock.calls[0][1].type).toBe(type)
  })

  it('ajustement : passe par le recomptage avec nouvelleQuantite', async () => {
    const r = await post({ type: 'ajustement', lotId: 'lot-1', nouvelleQuantite: 140, cause: 'recomptage', motif: 'Sachet recompté' })
    expect(r.status).toBe(201)
    expect(mocks.ajusterLot).toHaveBeenCalledWith('user-1', { type: 'ajustement', lotId: 'lot-1', nouvelleQuantite: 140, cause: 'recomptage', motif: 'Sachet recompté' })
    expect(mocks.enregistrerSortie).not.toHaveBeenCalled()
  })

  it('une clé déjà connue : 200 et dejaEnregistre', async () => {
    mocks.enregistrerSortie.mockResolvedValue(ecriture({ dejaEnregistre: true }))
    const r = await post(sortie)
    expect(r.status).toBe(200)
    expect((await r.json()).data.dejaEnregistre).toBe(true)
  })

  it('rend l\'erreur du service avec son statut et son message', async () => {
    mocks.enregistrerSortie.mockResolvedValue({ ok: false, status: 409, error: 'Il ne reste que 12 graines dans ce lot.' })
    const r = await post({ ...sortie, quantite: 50 })
    expect(r.status).toBe(409)
    expect(await r.json()).toEqual({ error: 'Il ne reste que 12 graines dans ce lot.' })
  })

  it('un ajustement nul refusé par le service : 400 avec son message', async () => {
    mocks.ajusterLot.mockResolvedValue({ ok: false, status: 400, error: "Le lot contient déjà 100 graines : il n'y a rien à ajuster." })
    const r = await post({ type: 'ajustement', lotId: 'lot-1', nouvelleQuantite: 100, cause: 'recomptage' })
    expect(r.status).toBe(400)
    expect((await r.json()).error).toBe("Le lot contient déjà 100 graines : il n'y a rien à ajuster.")
  })

  it.each([
    ['corps illisible', 'pas du json', 'Corps de requête invalide.'],
    ['type absent', { lotId: 'lot-1', quantite: 3 }, 'Choisissez le type de mouvement : perte, don, vente, échange ou ajustement.'],
    ['type inconnu', { ...sortie, type: 'semis' }, 'Choisissez le type de mouvement : perte, don, vente, échange ou ajustement.'],
    ['lot absent', { ...sortie, lotId: undefined }, 'Choisissez un lot.'],
    ['quantité nulle', { ...sortie, quantite: 0 }, 'La quantité doit être supérieure à zéro.'],
    ['quantité négative', { ...sortie, quantite: -4 }, 'La quantité doit être supérieure à zéro.'],
    ['quantité décimale', { ...sortie, quantite: 2.5 }, 'La quantité doit être un nombre entier de graines.'],
    ['quantité en texte', { ...sortie, quantite: '3' }, 'Indiquez une quantité sous forme de nombre.'],
    ['nouvelle quantité négative', { type: 'ajustement', lotId: 'lot-1', nouvelleQuantite: -1 }, 'La nouvelle quantité ne peut pas être négative.'],
    ['nouvelle quantité décimale', { type: 'ajustement', lotId: 'lot-1', nouvelleQuantite: 1.5 }, 'La nouvelle quantité doit être un nombre entier de graines.'],
    ['perte sans cause', { ...sortie, cause: undefined }, MESSAGE_CAUSE],
    ['perte avec une cause inconnue', { ...sortie, cause: 'sourisss' }, MESSAGE_CAUSE],
    ['ajustement sans cause', { type: 'ajustement', lotId: 'lot-1', nouvelleQuantite: 5 }, MESSAGE_CAUSE],
    ['ajustement avec une cause vide', { type: 'ajustement', lotId: 'lot-1', nouvelleQuantite: 5, cause: '  ' }, MESSAGE_CAUSE],
    ['don avec une cause', { ...sortie, type: 'don' }, MESSAGE_CAUSE_REFUSEE],
    ['vente avec une cause', { ...sortie, type: 'vente' }, MESSAGE_CAUSE_REFUSEE],
    ['échange avec une cause', { ...sortie, type: 'echange' }, MESSAGE_CAUSE_REFUSEE],
    ['date impossible', { ...sortie, date: '2026-02-31' }, 'Indiquez une date valide (AAAA-MM-JJ).'],
  ])('%s : 400 avec un message français et rien d\'écrit', async (_nom, corps, message) => {
    const r = await post(corps)
    expect(r.status).toBe(400)
    expect(await r.json()).toEqual({ error: message })
    expect(mocks.enregistrerSortie).not.toHaveBeenCalled()
    expect(mocks.ajusterLot).not.toHaveBeenCalled()
  })

  it('une panne interne rend 500 sans détail', async () => {
    mocks.enregistrerSortie.mockRejectedValue(new Error('panne base'))
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const r = await post(sortie)
    expect(r.status).toBe(500)
    expect(JSON.stringify(await r.json())).not.toContain('panne base')
  })
})
