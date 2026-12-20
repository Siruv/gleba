/**
 * Journal de semences (brique A) : service des lots avec Prisma simulé.
 * La base réelle est couverte par `journal.integration.test.ts`.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => {
  const tx = {
    variete: { findMany: vi.fn() },
    fournisseur: { findUnique: vi.fn() },
    lotSemences: {
      create: vi.fn(),
      findMany: vi.fn(),
      findFirst: vi.fn(),
      update: vi.fn(),
      delete: vi.fn(),
      count: vi.fn(),
    },
    userStockVariete: { findUnique: vi.fn(), create: vi.fn(), update: vi.fn() },
    mouvementSemences: { count: vi.fn(), deleteMany: vi.fn(), createMany: vi.fn() },
  }
  return { tx, transaction: vi.fn() }
})

vi.mock('@/lib/prisma', () => ({
  default: { ...mocks.tx, $transaction: mocks.transaction },
}))

import {
  creerLots,
  listerLots,
  MESSAGE_PLUS_AUCUN_LOT,
  lireLot,
  modifierLot,
  supprimerLot,
  synchroniserStockVariete,
} from '../journal'

const jour = (iso: string) => new Date(`${iso}T00:00:00.000Z`)
const entete = { origine: 'achat' as const, fournisseurId: null, dateEntree: jour('2026-03-31'), reference: 'F-2026-12' }
const jourUtcAujourdhui = () => {
  const n = new Date()
  return new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate()))
}
const ligneBase = {
  quantite: 100,
  unite: 'graines' as const,
  numeroLot: null,
  viabiliteMois: null,
  bio: false,
  nonTraite: false,
  enrobe: false,
  traitement: null,
  notes: null,
  prixTotal: null,
}

beforeEach(() => {
  vi.resetAllMocks()
  mocks.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) => cb(mocks.tx))
  mocks.tx.variete.findMany.mockResolvedValue([
    { id: 'tomate-a', nbGrainesG: 300 },
    { id: 'poireau-b', nbGrainesG: null },
  ])
  mocks.tx.lotSemences.create.mockImplementation(async ({ data }: { data: object }) => ({ id: 'lot-1', ...data }))
  mocks.tx.lotSemences.findMany.mockResolvedValue([{ quantiteRestante: 100 }])
  mocks.tx.lotSemences.count.mockResolvedValue(0)
  mocks.tx.mouvementSemences.count.mockResolvedValue(0)
  mocks.tx.mouvementSemences.createMany.mockResolvedValue({ count: 1 })
  mocks.tx.userStockVariete.findUnique.mockResolvedValue(null)
  mocks.tx.userStockVariete.create.mockImplementation(async ({ data }: { data: object }) => ({ id: 1, ...data }))
  mocks.tx.userStockVariete.update.mockImplementation(async ({ data }: { data: object }) => ({ id: 1, ...data }))
})

describe('creerLots', () => {
  it('crée un lot en graines, restant = initial, puis synchronise le stock dans la même transaction', async () => {
    const r = await creerLots('u1', entete, [{ ...ligneBase, varieteId: 'tomate-a' }])
    expect(r.ok).toBe(true)
    expect(mocks.transaction).toHaveBeenCalledTimes(1)
    const { data } = mocks.tx.lotSemences.create.mock.calls[0][0]
    expect(data).toMatchObject({
      userId: 'u1',
      varieteId: 'tomate-a',
      origine: 'achat',
      reference: 'F-2026-12',
      quantiteInitiale: 100,
      quantiteRestante: 100,
      dateEntree: jour('2026-03-31'),
      dateLimite: null,
    })
    expect(mocks.tx.userStockVariete.create.mock.calls[0][0].data).toMatchObject({
      userId: 'u1',
      varieteId: 'tomate-a',
      stockNbGraines: 100,
    })
  })

  it('convertit les grammes en graines une fois, et le lot reste en graines', async () => {
    const r = await creerLots('u1', entete, [{ ...ligneBase, varieteId: 'tomate-a', quantite: 2, unite: 'g' }])
    expect(r.ok).toBe(true)
    const { data } = mocks.tx.lotSemences.create.mock.calls[0][0]
    expect(data.quantiteInitiale).toBe(600)
    expect(data.quantiteRestante).toBe(600)
    expect(data).not.toHaveProperty('unite')
  })

  it('refuse des grammes sans graines par gramme et n\'écrit rien', async () => {
    const r = await creerLots('u1', entete, [{ ...ligneBase, varieteId: 'poireau-b', quantite: 2, unite: 'g' }])
    expect(r).toEqual({
      ok: false,
      status: 400,
      error: 'Renseignez les graines par gramme de la variété pour saisir en grammes.',
    })
    expect(mocks.tx.lotSemences.create).not.toHaveBeenCalled()
    expect(mocks.tx.userStockVariete.create).not.toHaveBeenCalled()
  })

  it('tout ou rien : une ligne invalide parmi trois, aucune création, message avec le n° de ligne', async () => {
    const r = await creerLots('u1', entete, [
      { ...ligneBase, varieteId: 'tomate-a' },
      { ...ligneBase, varieteId: 'poireau-b', quantite: 3, unite: 'g' },
      { ...ligneBase, varieteId: 'tomate-a', quantite: 50 },
    ])
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/^Ligne 2 : /)
    expect(mocks.tx.lotSemences.create).not.toHaveBeenCalled()
  })

  it('une erreur d\'écriture en cours de route fait échouer la transaction entière', async () => {
    mocks.tx.lotSemences.create
      .mockResolvedValueOnce({ id: 'lot-1' })
      .mockRejectedValueOnce(new Error('panne base'))
    await expect(
      creerLots('u1', entete, [
        { ...ligneBase, varieteId: 'tomate-a' },
        { ...ligneBase, varieteId: 'tomate-a', quantite: 5 },
      ]),
    ).rejects.toThrow('panne base')
  })

  it('refuse une variété non visible par l\'exploitation (404) et applique la règle de visibilité du référentiel', async () => {
    mocks.tx.variete.findMany.mockResolvedValue([])
    const r = await creerLots('u1', entete, [{ ...ligneBase, varieteId: 'privee-autrui' }])
    expect(r).toEqual({ ok: false, status: 404, error: 'Variété introuvable.' })
    expect(mocks.tx.variete.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          id: { in: ['privee-autrui'] },
          AND: [{ OR: [{ userId: null }, { partageCommunaute: true }, { userId: 'u1' }] }],
        },
      }),
    )
    expect(mocks.tx.lotSemences.create).not.toHaveBeenCalled()
  })

  it('refuse un fournisseur inconnu', async () => {
    mocks.tx.fournisseur.findUnique.mockResolvedValue(null)
    const r = await creerLots('u1', { ...entete, fournisseurId: 'Fantome' }, [{ ...ligneBase, varieteId: 'tomate-a' }])
    expect(r).toEqual({ ok: false, status: 404, error: 'Fournisseur introuvable.' })
    expect(mocks.tx.lotSemences.create).not.toHaveBeenCalled()
  })

  it('calcule la date limite depuis la date d\'entrée et la viabilité (fin de mois conservée)', async () => {
    await creerLots('u1', { ...entete, dateEntree: jour('2026-01-31') }, [
      { ...ligneBase, varieteId: 'tomate-a', viabiliteMois: 1 },
    ])
    expect(mocks.tx.lotSemences.create.mock.calls[0][0].data.dateLimite).toEqual(jour('2026-02-28'))
  })

  it('une origine « reprise » est refusée à la création', async () => {
    const r = await creerLots('u1', { ...entete, origine: 'reprise' as never }, [{ ...ligneBase, varieteId: 'tomate-a' }])
    expect(r.ok).toBe(false)
  })

  it('plusieurs lignes d\'une même variété : une seule synchronisation', async () => {
    mocks.tx.lotSemences.findMany.mockResolvedValue([{ quantiteRestante: 100 }, { quantiteRestante: 5 }])
    await creerLots('u1', entete, [
      { ...ligneBase, varieteId: 'tomate-a' },
      { ...ligneBase, varieteId: 'tomate-a', quantite: 5 },
    ])
    expect(mocks.tx.lotSemences.findMany).toHaveBeenCalledTimes(1)
    expect(mocks.tx.userStockVariete.create.mock.calls[0][0].data.stockNbGraines).toBe(105)
  })

  it('variété avec 45 graines saisies à la main et sans lot : un lot « reprise » est créé AVANT le nouveau, total 45 + 35 = 80', async () => {
    mocks.tx.userStockVariete.findUnique.mockResolvedValue({ stockNbGraines: 45, dateStock: jour('2026-02-10') })
    mocks.tx.lotSemences.findMany.mockResolvedValue([{ quantiteRestante: 45 }, { quantiteRestante: 35 }])
    const r = await creerLots('u1', entete, [{ ...ligneBase, varieteId: 'tomate-a', quantite: 35 }])
    expect(r.ok).toBe(true)
    expect(mocks.tx.lotSemences.create).toHaveBeenCalledTimes(2)
    const reprise = mocks.tx.lotSemences.create.mock.calls[0][0].data
    expect(reprise).toMatchObject({
      userId: 'u1',
      varieteId: 'tomate-a',
      origine: 'reprise',
      quantiteInitiale: 45,
      quantiteRestante: 45,
      dateEntree: jour('2026-02-10'),
      notes: 'Reprise du stock saisi avant les lots.',
    })
    expect(reprise.fournisseurId ?? null).toBeNull()
    expect(mocks.tx.lotSemences.create.mock.calls[1][0].data).toMatchObject({ origine: 'achat', quantiteInitiale: 35 })
    expect(mocks.tx.userStockVariete.update.mock.calls[0][0].data.stockNbGraines).toBe(80)
    if (r.ok) {
      expect(r.reprises).toHaveLength(1)
      expect(r.reprises[0]).toMatchObject({ origine: 'reprise', quantiteRestante: 45 })
      expect(r.lots).toHaveLength(1)
    }
  })

  it('écrit une ligne « entree » par lot dans la même transaction : variation et reste = quantité initiale, date d\'entrée, clé entree:<id>', async () => {
    mocks.tx.lotSemences.create
      .mockResolvedValueOnce({ id: 'lot-a', varieteId: 'tomate-a', quantiteInitiale: 100, dateEntree: jour('2026-03-31') })
      .mockResolvedValueOnce({ id: 'lot-b', varieteId: 'poireau-b', quantiteInitiale: 40, dateEntree: jour('2026-03-31') })
    const r = await creerLots('u1', entete, [
      { ...ligneBase, varieteId: 'tomate-a' },
      { ...ligneBase, varieteId: 'poireau-b', quantite: 40 },
    ])
    expect(r.ok).toBe(true)
    expect(mocks.transaction).toHaveBeenCalledTimes(1)
    expect(mocks.tx.mouvementSemences.createMany).toHaveBeenCalledTimes(1)
    const { data, skipDuplicates } = mocks.tx.mouvementSemences.createMany.mock.calls[0][0]
    expect(skipDuplicates).toBe(true)
    expect(data).toEqual([
      { userId: 'u1', lotId: 'lot-a', varieteId: 'tomate-a', date: jour('2026-03-31'), type: 'entree', variation: 100, resteApres: 100, cle: 'entree:lot-a' },
      { userId: 'u1', lotId: 'lot-b', varieteId: 'poireau-b', date: jour('2026-03-31'), type: 'entree', variation: 40, resteApres: 40, cle: 'entree:lot-b' },
    ])
  })

  it('le lot « reprise » a lui aussi sa ligne d\'entrée', async () => {
    mocks.tx.userStockVariete.findUnique.mockResolvedValue({ stockNbGraines: 45, dateStock: jour('2026-02-10') })
    mocks.tx.lotSemences.create
      .mockResolvedValueOnce({ id: 'lot-rep', varieteId: 'tomate-a', quantiteInitiale: 45, dateEntree: jour('2026-02-10') })
      .mockResolvedValueOnce({ id: 'lot-new', varieteId: 'tomate-a', quantiteInitiale: 35, dateEntree: jour('2026-03-31') })
    await creerLots('u1', entete, [{ ...ligneBase, varieteId: 'tomate-a', quantite: 35 }])
    const { data } = mocks.tx.mouvementSemences.createMany.mock.calls[0][0]
    expect(data.map((m: { cle: string; variation: number; date: Date }) => [m.cle, m.variation, m.date])).toEqual([
      ['entree:lot-rep', 45, jour('2026-02-10')],
      ['entree:lot-new', 35, jour('2026-03-31')],
    ])
  })

  it('une panne d\'écriture de l\'entrée fait échouer toute la transaction', async () => {
    mocks.tx.mouvementSemences.createMany.mockRejectedValue(new Error('panne'))
    await expect(creerLots('u1', entete, [{ ...ligneBase, varieteId: 'tomate-a' }])).rejects.toThrow('panne')
  })

  it('reprise : date du jour quand la ligne de stock n\'a pas de date', async () => {
    mocks.tx.userStockVariete.findUnique.mockResolvedValue({ stockNbGraines: 45, dateStock: null })
    await creerLots('u1', entete, [{ ...ligneBase, varieteId: 'tomate-a' }])
    const { dateEntree } = mocks.tx.lotSemences.create.mock.calls[0][0].data
    expect(dateEntree).toEqual(jourUtcAujourdhui())
  })

  it('variété sans stock saisi : pas de reprise', async () => {
    mocks.tx.userStockVariete.findUnique.mockResolvedValue({ stockNbGraines: 0, dateStock: null })
    const r = await creerLots('u1', entete, [{ ...ligneBase, varieteId: 'tomate-a' }])
    expect(mocks.tx.lotSemences.create).toHaveBeenCalledTimes(1)
    expect(r.ok && r.reprises).toEqual([])
  })

  it('variété sans ligne de stock : pas de reprise', async () => {
    const r = await creerLots('u1', entete, [{ ...ligneBase, varieteId: 'tomate-a' }])
    expect(mocks.tx.lotSemences.create).toHaveBeenCalledTimes(1)
    expect(r.ok && r.reprises).toEqual([])
  })

  it('variété qui a déjà un lot : pas de reprise de plus', async () => {
    mocks.tx.lotSemences.count.mockResolvedValue(1)
    mocks.tx.userStockVariete.findUnique.mockResolvedValue({ stockNbGraines: 45, dateStock: null })
    const r = await creerLots('u1', entete, [{ ...ligneBase, varieteId: 'tomate-a' }])
    expect(mocks.tx.lotSemences.create).toHaveBeenCalledTimes(1)
    expect(mocks.tx.lotSemences.create.mock.calls[0][0].data.origine).toBe('achat')
    expect(r.ok && r.reprises).toEqual([])
  })

  it('une seule reprise par variété même avec plusieurs lignes', async () => {
    mocks.tx.userStockVariete.findUnique.mockResolvedValue({ stockNbGraines: 45, dateStock: null })
    await creerLots('u1', entete, [
      { ...ligneBase, varieteId: 'tomate-a' },
      { ...ligneBase, varieteId: 'tomate-a', quantite: 5 },
    ])
    expect(mocks.tx.lotSemences.create).toHaveBeenCalledTimes(3)
    expect(mocks.tx.lotSemences.create.mock.calls.filter(([a]) => a.data.origine === 'reprise')).toHaveLength(1)
  })

  it('refuse une saisie sans ligne', async () => {
    const r = await creerLots('u1', entete, [])
    expect(r.ok).toBe(false)
    expect(mocks.transaction).not.toHaveBeenCalled()
  })

  it('le prix total est gardé tel quel, sans conversion', async () => {
    await creerLots('u1', entete, [{ ...ligneBase, varieteId: 'tomate-a', prixTotal: 12.5 }])
    expect(mocks.tx.lotSemences.create.mock.calls[0][0].data.prixTotal).toBe(12.5)
  })
})

describe('synchroniserStockVariete', () => {
  it('écrit la somme des restes dans stockNbGraines, scopée par utilisateur et variété', async () => {
    mocks.tx.lotSemences.findMany.mockResolvedValue([{ quantiteRestante: 30 }, { quantiteRestante: 12 }])
    mocks.tx.userStockVariete.findUnique.mockResolvedValue({ stockGraines: 9, stockNbGraines: 5, stockPlants: null })
    const r = await synchroniserStockVariete(mocks.tx as never, 'u1', 'tomate-a')
    expect(mocks.tx.lotSemences.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'u1', varieteId: 'tomate-a' } }),
    )
    expect(mocks.tx.userStockVariete.update.mock.calls[0][0].where).toEqual({
      userId_varieteId: { userId: 'u1', varieteId: 'tomate-a' },
    })
    const { data } = mocks.tx.userStockVariete.update.mock.calls[0][0]
    expect(data.stockNbGraines).toBe(42)
    expect(data).not.toHaveProperty('stockGraines')
    expect(r).toMatchObject({ stockNbGraines: 42, nbLots: 2, sansLot: false, message: null })
  })

  it('sans aucun lot : remet le nombre à zéro et le dit', async () => {
    mocks.tx.lotSemences.findMany.mockResolvedValue([])
    mocks.tx.userStockVariete.findUnique.mockResolvedValue({ stockGraines: 9, stockNbGraines: 100, stockPlants: null })
    const r = await synchroniserStockVariete(mocks.tx as never, 'u1', 'tomate-a')
    expect(mocks.tx.userStockVariete.update).toHaveBeenCalledTimes(1)
    const { data } = mocks.tx.userStockVariete.update.mock.calls[0][0]
    expect(data.stockNbGraines).toBe(0)
    expect(data).not.toHaveProperty('stockGraines')
    expect(r).toMatchObject({ stockNbGraines: 0, nbLots: 0, sansLot: true, message: MESSAGE_PLUS_AUCUN_LOT })
    expect(r.message).toBe(
      'Plus aucun lot pour cette variété : le nombre de graines est remis à zéro et peut de nouveau être saisi à la main.',
    )
  })

  it('sans aucun lot ni ligne de stock : la ligne est créée à zéro', async () => {
    mocks.tx.lotSemences.findMany.mockResolvedValue([])
    const r = await synchroniserStockVariete(mocks.tx as never, 'u1', 'tomate-a')
    expect(mocks.tx.userStockVariete.create.mock.calls[0][0].data).toMatchObject({
      userId: 'u1',
      varieteId: 'tomate-a',
      stockNbGraines: 0,
    })
    expect(r).toMatchObject({ stockNbGraines: 0, sansLot: true })
  })
})

describe('listerLots / lireLot', () => {
  it('liste les lots du seul utilisateur, filtrés par variété, fournisseur, espèce et recherche', async () => {
    mocks.tx.lotSemences.findMany.mockResolvedValue([])
    await listerLots('u1', { varieteId: 'tomate-a', fournisseurId: 'Agrosemens', especeId: 'Tomate', recherche: 'F-20' })
    const { where } = mocks.tx.lotSemences.findMany.mock.calls[0][0]
    expect(where).toMatchObject({ userId: 'u1', varieteId: 'tomate-a', fournisseurId: 'Agrosemens', variete: { especeId: 'Tomate' } })
    expect(JSON.stringify(where.OR)).toContain('F-20')
  })

  it('sans filtre : le scoping utilisateur, et les lots épuisés exclus', async () => {
    mocks.tx.lotSemences.findMany.mockResolvedValue([])
    await listerLots('u1', {})
    expect(mocks.tx.lotSemences.findMany.mock.calls[0][0].where).toEqual({ userId: 'u1', quantiteRestante: { gt: 0 } })
  })

  it('epuises vrai : les lots à zéro sont inclus, le compteur des masqués vaut 0 sans requête', async () => {
    mocks.tx.lotSemences.findMany.mockResolvedValue([])
    const r = await listerLots('u1', { epuises: true })
    expect(mocks.tx.lotSemences.findMany.mock.calls[0][0].where).toEqual({ userId: 'u1' })
    expect(r.epuisesMasques).toBe(0)
    expect(mocks.tx.lotSemences.count).not.toHaveBeenCalled()
  })

  it('compteur des lots épuisés masqués : calculé avec les mêmes autres filtres', async () => {
    mocks.tx.lotSemences.findMany.mockResolvedValue([])
    mocks.tx.lotSemences.count.mockResolvedValue(2)
    const r = await listerLots('u1', { varieteId: 'tomate-a', recherche: 'F-20' })
    expect(r.epuisesMasques).toBe(2)
    const { where } = mocks.tx.lotSemences.count.mock.calls[0][0]
    expect(where).toMatchObject({ userId: 'u1', varieteId: 'tomate-a', quantiteRestante: 0 })
    expect(JSON.stringify(where.OR)).toContain('F-20')
  })

  it('chaque lot porte son nombre de mouvements (un seul comptage groupé, pas de N+1)', async () => {
    mocks.tx.lotSemences.findMany.mockResolvedValue([
      { id: 'l1', quantiteRestante: 5, _count: { mouvements: 3 } },
      { id: 'l2', quantiteRestante: 9, _count: { mouvements: 0 } },
    ])
    const r = await listerLots('u1', {})
    expect(mocks.tx.lotSemences.findMany.mock.calls[0][0].include._count).toEqual({ select: { mouvements: { where: { type: { not: 'entree' } } } } })
    expect(r.lots.map((l) => [l.id, l.nbMouvements])).toEqual([['l1', 3], ['l2', 0]])
    expect(r.lots[0]).not.toHaveProperty('_count')
  })

  it('lireLot cherche par id ET par utilisateur', async () => {
    mocks.tx.lotSemences.findFirst.mockResolvedValue(null)
    expect(await lireLot('u1', 'lot-9')).toBeNull()
    expect(mocks.tx.lotSemences.findFirst.mock.calls[0][0].where).toEqual({ id: 'lot-9', userId: 'u1' })
  })
})

describe('modifierLot', () => {
  const existant = { id: 'lot-1', userId: 'u1', varieteId: 'tomate-a', dateEntree: jour('2026-03-31'), viabiliteMois: 12 }

  it('modifie les métadonnées et recalcule la date limite quand la viabilité change', async () => {
    mocks.tx.lotSemences.findFirst.mockResolvedValue(existant)
    mocks.tx.lotSemences.update.mockImplementation(async ({ data }: { data: object }) => ({ ...existant, ...data }))
    const r = await modifierLot('u1', 'lot-1', { viabiliteMois: 24, bio: true, notes: '' })
    expect(r.ok).toBe(true)
    const { data, where } = mocks.tx.lotSemences.update.mock.calls[0][0]
    expect(where).toEqual({ id: 'lot-1' })
    expect(data).toMatchObject({ viabiliteMois: 24, bio: true, notes: null, dateLimite: jour('2028-03-31') })
  })

  it('recalcule aussi la date limite quand la date d\'entrée change', async () => {
    mocks.tx.lotSemences.findFirst.mockResolvedValue(existant)
    mocks.tx.lotSemences.update.mockImplementation(async ({ data }: { data: object }) => data)
    await modifierLot('u1', 'lot-1', { dateEntree: jour('2026-01-31') })
    expect(mocks.tx.lotSemences.update.mock.calls[0][0].data.dateLimite).toEqual(jour('2027-01-31'))
  })

  it('refuse (400) une quantité différente sans rien écrire, même sans mouvement : la quantité passe par un ajustement', async () => {
    mocks.tx.lotSemences.findFirst.mockResolvedValue({ ...existant, quantiteInitiale: 100, quantiteRestante: 100 })
    const r = await modifierLot('u1', 'lot-1', { notes: 'x', quantiteRestante: 9999, quantiteInitiale: 9999 })
    expect(r).toEqual({
      ok: false,
      status: 400,
      error: "La quantité d'un lot ne se modifie pas ici : elle se corrige par un ajustement du stock.",
    })
    expect(mocks.tx.lotSemences.update).not.toHaveBeenCalled()
  })

  it('l\'entrée initiale ne compte pas comme mouvement : le refus reste 400, et le comptage l\'exclut', async () => {
    mocks.tx.lotSemences.findFirst.mockResolvedValue({ ...existant, quantiteInitiale: 100, quantiteRestante: 100 })
    const r = await modifierLot('u1', 'lot-1', { quantiteRestante: 5 })
    expect(r).toMatchObject({ ok: false, status: 400 })
    expect(mocks.tx.mouvementSemences.count).toHaveBeenCalledWith({ where: { lotId: 'lot-1', type: { not: 'entree' } } })
  })

  it('lot d\'un autre compte ou inconnu : 404', async () => {
    mocks.tx.lotSemences.findFirst.mockResolvedValue(null)
    const r = await modifierLot('u1', 'lot-autrui', { bio: true })
    expect(r).toEqual({ ok: false, status: 404, error: 'Lot introuvable.' })
    expect(mocks.tx.lotSemences.update).not.toHaveBeenCalled()
  })
})

describe('supprimerLot', () => {
  it('supprime le lot et resynchronise le stock dans la même transaction', async () => {
    mocks.tx.lotSemences.findFirst.mockResolvedValue({ id: 'lot-1', userId: 'u1', varieteId: 'tomate-a' })
    mocks.tx.lotSemences.findMany.mockResolvedValue([{ quantiteRestante: 40 }])
    mocks.tx.userStockVariete.findUnique.mockResolvedValue({ stockNbGraines: 140 })
    const r = await supprimerLot('u1', 'lot-1')
    expect(mocks.transaction).toHaveBeenCalledTimes(1)
    expect(mocks.tx.lotSemences.delete).toHaveBeenCalledWith({ where: { id: 'lot-1' } })
    expect(mocks.tx.userStockVariete.update.mock.calls[0][0].data.stockNbGraines).toBe(40)
    expect(r.ok).toBe(true)
    expect(r.ok && r.mouvementsEfface).toBe(0)
    // Sans autre mouvement, la ligne d'entrée part avec le lot (clé Restrict), avant lui.
    expect(mocks.tx.mouvementSemences.count).toHaveBeenCalledWith({ where: { lotId: 'lot-1', type: { not: 'entree' } } })
    expect(mocks.tx.mouvementSemences.deleteMany).toHaveBeenCalledWith({ where: { lotId: 'lot-1' } })
  })

  it('dernier lot supprimé : le nombre est remis à zéro, le retour le dit', async () => {
    mocks.tx.lotSemences.findFirst.mockResolvedValue({ id: 'lot-1', userId: 'u1', varieteId: 'tomate-a' })
    mocks.tx.lotSemences.findMany.mockResolvedValue([])
    mocks.tx.userStockVariete.findUnique.mockResolvedValue({ stockNbGraines: 100 })
    const r = await supprimerLot('u1', 'lot-1')
    expect(mocks.tx.userStockVariete.update.mock.calls[0][0].data.stockNbGraines).toBe(0)
    expect(r.ok && r.stock.sansLot).toBe(true)
    expect(r.ok && r.stock.stockNbGraines).toBe(0)
  })

  it('lot d\'un autre compte : 404, rien de supprimé', async () => {
    mocks.tx.lotSemences.findFirst.mockResolvedValue(null)
    const r = await supprimerLot('u1', 'lot-autrui')
    expect(r).toEqual({ ok: false, status: 404, error: 'Lot introuvable.' })
    expect(mocks.tx.lotSemences.delete).not.toHaveBeenCalled()
  })
})

describe('supprimerLot : lot avec historique', () => {
  const lot = (quantiteRestante: number) => ({ id: 'lot-1', userId: 'u1', varieteId: 'tomate-a', quantiteRestante })

  it('épuisé, avec l\'option : efface les mouvements puis le lot dans la même transaction, resynchronise le total', async () => {
    const ordre: string[] = []
    mocks.tx.lotSemences.findFirst.mockResolvedValue(lot(0))
    mocks.tx.mouvementSemences.count.mockResolvedValue(3)
    mocks.tx.mouvementSemences.deleteMany.mockImplementation(async () => {
      ordre.push('mouvements')
      return { count: 3 }
    })
    mocks.tx.lotSemences.delete.mockImplementation(async () => {
      ordre.push('lot')
    })
    mocks.tx.lotSemences.findMany.mockResolvedValue([{ quantiteRestante: 40 }])
    mocks.tx.userStockVariete.findUnique.mockResolvedValue({ stockNbGraines: 140 })
    const r = await supprimerLot('u1', 'lot-1', { avecHistorique: true })
    expect(mocks.transaction).toHaveBeenCalledTimes(1)
    expect(mocks.tx.mouvementSemences.deleteMany).toHaveBeenCalledWith({ where: { lotId: 'lot-1' } })
    expect(ordre).toEqual(['mouvements', 'lot'])
    expect(mocks.tx.userStockVariete.update.mock.calls[0][0].data.stockNbGraines).toBe(40)
    expect(r).toMatchObject({ ok: true, mouvementsEfface: 3 })
  })

  it('épuisé, sans l\'option : 409 avec le message qui la propose, rien n\'est effacé', async () => {
    mocks.tx.lotSemences.findFirst.mockResolvedValue(lot(0))
    mocks.tx.mouvementSemences.count.mockResolvedValue(3)
    const r = await supprimerLot('u1', 'lot-1')
    expect(r).toEqual({
      ok: false,
      status: 409,
      error: 'Ce lot est épuisé et a un historique : il est masqué de la liste. Vous pouvez aussi le supprimer avec son historique.',
    })
    expect(mocks.tx.mouvementSemences.deleteMany).not.toHaveBeenCalled()
    expect(mocks.tx.lotSemences.delete).not.toHaveBeenCalled()
  })

  it('reste > 0 : 409 avec le nombre de graines, même avec l\'option', async () => {
    mocks.tx.lotSemences.findFirst.mockResolvedValue(lot(12))
    mocks.tx.mouvementSemences.count.mockResolvedValue(1)
    for (const options of [undefined, { avecHistorique: false }, { avecHistorique: true }]) {
      expect(await supprimerLot('u1', 'lot-1', options)).toEqual({
        ok: false,
        status: 409,
        error: "Ce lot a un historique et il reste 12 graines : sortez-les ou ajustez le stock à zéro d'abord.",
      })
    }
    expect(mocks.tx.mouvementSemences.deleteMany).not.toHaveBeenCalled()
    expect(mocks.tx.lotSemences.delete).not.toHaveBeenCalled()
  })

  it('reste de une graine : le singulier est accordé', async () => {
    mocks.tx.lotSemences.findFirst.mockResolvedValue(lot(1))
    mocks.tx.mouvementSemences.count.mockResolvedValue(2)
    const r = await supprimerLot('u1', 'lot-1', { avecHistorique: true })
    expect(r).toEqual({
      ok: false,
      status: 409,
      error: "Ce lot a un historique et il reste une graine : sortez-la ou ajustez le stock à zéro d'abord.",
    })
  })

  it('sans mouvement, l\'option ne change rien : le lot se supprime comme avant, même avec un reste', async () => {
    mocks.tx.lotSemences.findFirst.mockResolvedValue(lot(30))
    mocks.tx.mouvementSemences.count.mockResolvedValue(0)
    const r = await supprimerLot('u1', 'lot-1', { avecHistorique: true })
    expect(r).toMatchObject({ ok: true, mouvementsEfface: 0 })
    expect(mocks.tx.mouvementSemences.deleteMany).toHaveBeenCalledWith({ where: { lotId: 'lot-1' } })
    expect(mocks.tx.lotSemences.delete).toHaveBeenCalledWith({ where: { id: 'lot-1' } })
  })

  it('lot d\'un autre compte : 404 même avec l\'option', async () => {
    mocks.tx.lotSemences.findFirst.mockResolvedValue(null)
    expect(await supprimerLot('u1', 'lot-autrui', { avecHistorique: true })).toEqual({ ok: false, status: 404, error: 'Lot introuvable.' })
    expect(mocks.tx.mouvementSemences.deleteMany).not.toHaveBeenCalled()
  })
})
