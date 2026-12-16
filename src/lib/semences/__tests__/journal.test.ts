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
  }
  return { tx, transaction: vi.fn() }
})

vi.mock('@/lib/prisma', () => ({
  default: { ...mocks.tx, $transaction: mocks.transaction },
}))

import {
  creerLots,
  listerLots,
  lireLot,
  modifierLot,
  supprimerLot,
  synchroniserStockVariete,
} from '../journal'

const jour = (iso: string) => new Date(`${iso}T00:00:00.000Z`)
const entete = { origine: 'achat' as const, fournisseurId: null, dateEntree: jour('2026-03-31'), reference: 'F-2026-12' }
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

  it('sans aucun lot : n\'écrit rien et le dit', async () => {
    mocks.tx.lotSemences.findMany.mockResolvedValue([])
    mocks.tx.userStockVariete.findUnique.mockResolvedValue({ stockNbGraines: 0 })
    const r = await synchroniserStockVariete(mocks.tx as never, 'u1', 'tomate-a')
    expect(mocks.tx.userStockVariete.update).not.toHaveBeenCalled()
    expect(mocks.tx.userStockVariete.create).not.toHaveBeenCalled()
    expect(r.sansLot).toBe(true)
    expect(r.stockNbGraines).toBe(0)
    expect(r.message).toContain('Plus aucun lot')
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

  it('sans filtre : seulement le scoping utilisateur', async () => {
    mocks.tx.lotSemences.findMany.mockResolvedValue([])
    await listerLots('u1', {})
    expect(mocks.tx.lotSemences.findMany.mock.calls[0][0].where).toEqual({ userId: 'u1' })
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

  it('ne touche jamais aux quantités', async () => {
    mocks.tx.lotSemences.findFirst.mockResolvedValue(existant)
    mocks.tx.lotSemences.update.mockImplementation(async ({ data }: { data: object }) => data)
    await modifierLot('u1', 'lot-1', { notes: 'x', quantiteRestante: 9999, quantiteInitiale: 9999 } as never)
    const { data } = mocks.tx.lotSemences.update.mock.calls[0][0]
    expect(data).not.toHaveProperty('quantiteRestante')
    expect(data).not.toHaveProperty('quantiteInitiale')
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
  })

  it('dernier lot supprimé : le nombre n\'est pas forcé à zéro, le retour le dit', async () => {
    mocks.tx.lotSemences.findFirst.mockResolvedValue({ id: 'lot-1', userId: 'u1', varieteId: 'tomate-a' })
    mocks.tx.lotSemences.findMany.mockResolvedValue([])
    mocks.tx.userStockVariete.findUnique.mockResolvedValue({ stockNbGraines: 0 })
    const r = await supprimerLot('u1', 'lot-1')
    expect(mocks.tx.userStockVariete.update).not.toHaveBeenCalled()
    expect(r.ok && r.stock.sansLot).toBe(true)
  })

  it('lot d\'un autre compte : 404, rien de supprimé', async () => {
    mocks.tx.lotSemences.findFirst.mockResolvedValue(null)
    const r = await supprimerLot('u1', 'lot-autrui')
    expect(r).toEqual({ ok: false, status: 404, error: 'Lot introuvable.' })
    expect(mocks.tx.lotSemences.delete).not.toHaveBeenCalled()
  })
})
