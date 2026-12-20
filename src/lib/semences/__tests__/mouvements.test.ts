/**
 * Journal de semences, brique B : mouvements de stock, avec une base simulée
 * en mémoire (lots, mouvements, stock affiché). La base réelle est couverte par
 * `mouvements.integration.test.ts`.
 */
import { beforeEach, describe, expect, it, vi } from 'vitest'

type Lot = { id: string; userId: string; varieteId: string; numeroLot: string | null; origine?: string; quantiteInitiale: number; quantiteRestante: number }
type Mouvement = {
  id: string
  userId: string
  lotId: string | null
  lotNumero?: string | null
  cause?: string | null
  varieteId: string
  date: Date
  type: string
  variation: number
  resteApres: number
  motif: string | null
  notes: string | null
  cle: string | null
  createdAt: Date
  seq: number
}

const base = vi.hoisted(() => {
  const etat = {
    lots: [] as Lot[],
    mouvements: [] as Mouvement[],
    stock: new Map<string, number | null>(),
    seq: 0,
    listage: null as null | Record<string, unknown>,
    ecritures: 0,
  }
  const tx = {
    lotSemences: {
      findFirst: async ({ where }: { where: { id: string; userId: string } }) =>
        etat.lots.find((l) => l.id === where.id && l.userId === where.userId) ?? null,
      findMany: async ({ where }: { where: { userId: string; varieteId: string } }) =>
        etat.lots.filter((l) => l.userId === where.userId && l.varieteId === where.varieteId),
      updateMany: async ({ where, data }: { where: { id: string; userId: string; quantiteRestante: number }; data: { quantiteRestante: number } }) => {
        const lot = etat.lots.find((l) => l.id === where.id && l.userId === where.userId && l.quantiteRestante === where.quantiteRestante)
        if (!lot) return { count: 0 }
        lot.quantiteRestante = data.quantiteRestante
        etat.ecritures++
        return { count: 1 }
      },
      // Comme la clé SET NULL de la base : les mouvements du lot supprimé restent, détachés.
      delete: async ({ where }: { where: { id: string } }) => {
        etat.lots = etat.lots.filter((l) => l.id !== where.id)
        for (const m of etat.mouvements) if (m.lotId === where.id) m.lotId = null
      },
      update: vi.fn(),
    },
    mouvementSemences: {
      findUnique: async ({ where }: { where: { userId_cle: { userId: string; cle: string } } }) =>
        etat.mouvements.find((m) => m.userId === where.userId_cle.userId && m.cle === where.userId_cle.cle) ?? null,
      findFirst: async ({ where }: { where: { id?: string; userId?: string; lotId?: string; type?: { not: string } } }) => {
        const liste = etat.mouvements.filter(
          (m) =>
            (!where.id || m.id === where.id) &&
            (!where.userId || m.userId === where.userId) &&
            (!where.lotId || m.lotId === where.lotId) &&
            (!where.type || m.type !== where.type.not),
        )
        return [...liste].sort((a, b) => b.seq - a.seq)[0] ?? null
      },
      create: async ({ data }: { data: Partial<Mouvement> }) => {
        etat.seq++
        etat.ecritures++
        const m = { motif: null, notes: null, cle: null, ...data, id: `m${etat.seq}`, seq: etat.seq, createdAt: new Date(2026, 11, 20, 8, 0, etat.seq) } as Mouvement
        etat.mouvements.push(m)
        return m
      },
      delete: async ({ where }: { where: { id: string } }) => {
        etat.ecritures++
        etat.mouvements = etat.mouvements.filter((m) => m.id !== where.id)
      },
      count: async ({ where }: { where: { lotId: string; type?: { not: string } } }) =>
        etat.mouvements.filter((m) => m.lotId === where.lotId && (!where.type || m.type !== where.type.not)).length,
      deleteMany: async ({ where }: { where: { lotId: string; type?: string } }) => {
        const avant = etat.mouvements.length
        etat.mouvements = etat.mouvements.filter((m) => !(m.lotId === where.lotId && (!where.type || m.type === where.type)))
        return { count: avant - etat.mouvements.length }
      },
      updateMany: async ({ where, data }: { where: { lotId: string }; data: { lotNumero: string | null } }) => {
        const touches = etat.mouvements.filter((m) => m.lotId === where.lotId)
        for (const m of touches) m.lotNumero = data.lotNumero
        return { count: touches.length }
      },
      findMany: async (args: Record<string, unknown>) => {
        etat.listage = args
        return []
      },
    },
    userStockVariete: {
      findUnique: async ({ where }: { where: { userId_varieteId: { varieteId: string } } }) => {
        const v = where.userId_varieteId.varieteId
        return etat.stock.has(v) ? { stockNbGraines: etat.stock.get(v), stockGraines: null, stockPlants: null } : null
      },
      create: async ({ data }: { data: { varieteId: string; stockNbGraines: number } }) => {
        etat.stock.set(data.varieteId, data.stockNbGraines)
        return data
      },
      update: async ({ where, data }: { where: { userId_varieteId: { varieteId: string } }; data: { stockNbGraines: number } }) => {
        etat.stock.set(where.userId_varieteId.varieteId, data.stockNbGraines)
        return data
      },
    },
  }
  return { etat, tx, transaction: vi.fn() }
})

vi.mock('@/lib/prisma', () => ({ default: { ...base.tx, $transaction: base.transaction } }))

import { annulerMouvement, ajusterLot, enregistrerSortie, listerMouvements, TYPES_SORTIE } from '../mouvements'
import { modifierLot, supprimerLot } from '../journal'

const jour = (iso: string) => new Date(`${iso}T00:00:00.000Z`)
const totalAffiche = (varieteId: string) => base.etat.stock.get(varieteId)
const sommeDesRestes = (varieteId: string) =>
  base.etat.lots.filter((l) => l.userId === 'u1' && l.varieteId === varieteId).reduce((s, l) => s + l.quantiteRestante, 0)
const entree = (lotId: string, quantite: number): Mouvement => ({
  id: `entree-${lotId}`,
  userId: 'u1',
  lotId,
  varieteId: 'tomate-a',
  date: jour('2026-03-31'),
  type: 'entree',
  variation: quantite,
  resteApres: quantite,
  motif: null,
  notes: null,
  cle: `entree:${lotId}`,
  createdAt: new Date(2026, 11, 21, 8, 0, 0),
  seq: 9999,
})
const sortie = (extra: { type?: 'perte' | 'don' | 'vente' | 'echange'; cause?: string } & object = {}) => ({
  lotId: 'lot-1',
  type: 'perte' as const,
  quantite: 30,
  date: jour('2026-12-20'),
  // Une perte porte toujours une cause ; les autres types n'en ont pas.
  ...((extra.type ?? 'perte') === 'perte' ? { cause: 'moisissure_humidite' } : {}),
  ...extra,
})

beforeEach(() => {
  vi.clearAllMocks()
  Object.assign(base.etat, { lots: [], mouvements: [], stock: new Map(), seq: 0, listage: null, ecritures: 0 })
  base.etat.lots.push(
    { id: 'lot-1', userId: 'u1', varieteId: 'tomate-a', numeroLot: 'L1', quantiteInitiale: 100, quantiteRestante: 100 },
    { id: 'lot-2', userId: 'u1', varieteId: 'tomate-a', numeroLot: 'L2', quantiteInitiale: 50, quantiteRestante: 50 },
    { id: 'lot-autre', userId: 'u2', varieteId: 'tomate-a', numeroLot: null, quantiteInitiale: 10, quantiteRestante: 10 },
  )
  base.transaction.mockImplementation(async (cb: (tx: unknown) => unknown) => cb(base.tx))
})

describe('enregistrerSortie', () => {
  it('retire la quantité du lot, écrit un mouvement négatif avec le reste après, et resynchronise le total', async () => {
    const r = await enregistrerSortie('u1', sortie({ motif: 'Moisissure', notes: 'Sachet humide' }))
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.mouvement).toMatchObject({
      userId: 'u1',
      lotId: 'lot-1',
      varieteId: 'tomate-a',
      type: 'perte',
      variation: -30,
      resteApres: 70,
      motif: 'Moisissure',
      notes: 'Sachet humide',
      date: jour('2026-12-20'),
    })
    expect(r.lot.quantiteRestante).toBe(70)
    expect(r.stock.stockNbGraines).toBe(120)
    expect(totalAffiche('tomate-a')).toBe(120)
    expect(base.transaction).toHaveBeenCalledTimes(1)
  })

  it('accepte de vider exactement le lot', async () => {
    const r = await enregistrerSortie('u1', sortie({ quantite: 100, type: 'don' }))
    expect(r.ok).toBe(true)
    expect(sommeDesRestes('tomate-a')).toBe(50)
    expect(base.etat.lots[0].quantiteRestante).toBe(0)
  })

  it('refuse une sortie plus grande que le reste (409) et n\'écrit rien', async () => {
    const r = await enregistrerSortie('u1', sortie({ quantite: 101 }))
    expect(r).toEqual({ ok: false, status: 409, error: 'Il ne reste que 100 graines dans ce lot.' })
    expect(base.etat.ecritures).toBe(0)
    expect(base.etat.mouvements).toHaveLength(0)
    expect(base.etat.lots[0].quantiteRestante).toBe(100)
  })

  it('dit « aucune » ou « une » graine selon le reste', async () => {
    base.etat.lots[0].quantiteRestante = 0
    expect(await enregistrerSortie('u1', sortie({ quantite: 1 }))).toMatchObject({ status: 409, error: 'Il ne reste aucune graine dans ce lot.' })
    base.etat.lots[0].quantiteRestante = 1
    expect(await enregistrerSortie('u1', sortie({ quantite: 2 }))).toMatchObject({ status: 409, error: 'Il ne reste qu\'une graine dans ce lot.' })
  })

  it.each([0, -5, 1.5, Number.NaN])('refuse la quantité %s (400)', async (quantite) => {
    const r = await enregistrerSortie('u1', sortie({ quantite }))
    expect(r).toEqual({ ok: false, status: 400, error: 'La quantité doit être un nombre entier supérieur à zéro.' })
    expect(base.etat.ecritures).toBe(0)
  })

  it('refuse un type qui n\'est pas une sortie (ajustement, semis)', async () => {
    for (const type of ['ajustement', 'semis', 'n_importe_quoi']) {
      const r = await enregistrerSortie('u1', sortie({ type }) as never)
      expect(r).toMatchObject({ ok: false, status: 400 })
    }
    expect(TYPES_SORTIE).toEqual(['perte', 'don', 'vente', 'echange'])
  })

  it('un lot d\'un autre compte est introuvable (404)', async () => {
    const r = await enregistrerSortie('u1', sortie({ lotId: 'lot-autre' }))
    expect(r).toEqual({ ok: false, status: 404, error: 'Lot introuvable.' })
    expect(base.etat.ecritures).toBe(0)
  })

  it('perte du reste concurrente : le lot a changé entre la lecture et l\'écriture (409)', async () => {
    const original = base.tx.lotSemences.updateMany
    base.tx.lotSemences.updateMany = async () => ({ count: 0 })
    const r = await enregistrerSortie('u1', sortie())
    base.tx.lotSemences.updateMany = original
    expect(r).toEqual({ ok: false, status: 409, error: 'Le lot vient d\'être modifié : rechargez et recommencez.' })
  })

  it('sans date : le jour courant', async () => {
    const r = await enregistrerSortie('u1', { lotId: 'lot-1', type: 'vente', quantite: 1 })
    const n = new Date()
    expect(r.ok && r.mouvement.date).toEqual(new Date(Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate())))
  })
})

describe('ajusterLot', () => {
  it('la variation est la nouvelle quantité moins le reste actuel (baisse)', async () => {
    const r = await ajusterLot('u1', { lotId: 'lot-1', cause: 'recomptage', nouvelleQuantite: 82, date: jour('2026-12-20'), motif: 'Recomptage' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.mouvement).toMatchObject({ type: 'ajustement', variation: -18, resteApres: 82, motif: 'Recomptage' })
    expect(r.lot.quantiteRestante).toBe(82)
    expect(totalAffiche('tomate-a')).toBe(132)
  })

  it('la variation est positive quand on retrouve des graines, et peut dépasser la quantité initiale', async () => {
    const r = await ajusterLot('u1', { lotId: 'lot-1', cause: 'recomptage', nouvelleQuantite: 140 })
    expect(r.ok && r.mouvement.variation).toBe(40)
    expect(totalAffiche('tomate-a')).toBe(190)
  })

  it('un lot soldé à zéro est permis', async () => {
    const r = await ajusterLot('u1', { lotId: 'lot-1', cause: 'recomptage', nouvelleQuantite: 0 })
    expect(r.ok && r.mouvement).toMatchObject({ variation: -100, resteApres: 0 })
  })

  it('un ajustement nul est refusé (400) : rien à ajuster', async () => {
    const r = await ajusterLot('u1', { lotId: 'lot-1', cause: 'recomptage', nouvelleQuantite: 100 })
    expect(r).toEqual({ ok: false, status: 400, error: 'Le lot contient déjà 100 graines : il n\'y a rien à ajuster.' })
    expect(base.etat.ecritures).toBe(0)
  })

  it.each([-1, 2.5, Number.NaN])('refuse la nouvelle quantité %s (400)', async (nouvelleQuantite) => {
    const r = await ajusterLot('u1', { lotId: 'lot-1', cause: 'recomptage', nouvelleQuantite })
    expect(r).toEqual({ ok: false, status: 400, error: 'La nouvelle quantité doit être un nombre entier, zéro ou plus.' })
  })
})

describe('idempotence par clé', () => {
  it('rejouer la même clé renvoie le mouvement existant sans rien réécrire ni décompter deux fois', async () => {
    const premier = await enregistrerSortie('u1', sortie({ cle: 'cle-1' }))
    expect(premier.ok && premier.dejaEnregistre).toBe(false)
    const ecritures = base.etat.ecritures
    const second = await enregistrerSortie('u1', sortie({ cle: 'cle-1', quantite: 99 }))
    expect(second.ok).toBe(true)
    if (!second.ok || !premier.ok) return
    expect(second.dejaEnregistre).toBe(true)
    expect(second.mouvement.id).toBe(premier.mouvement.id)
    expect(second.lot.quantiteRestante).toBe(70)
    expect(second.stock.stockNbGraines).toBe(120)
    expect(base.etat.ecritures).toBe(ecritures)
    expect(base.etat.mouvements).toHaveLength(1)
    expect(base.etat.lots[0].quantiteRestante).toBe(70)
  })

  it('vaut aussi pour un ajustement, et deux utilisateurs peuvent partager une clé', async () => {
    await ajusterLot('u1', { lotId: 'lot-1', cause: 'recomptage', nouvelleQuantite: 90, cle: 'k' })
    const rejeu = await ajusterLot('u1', { lotId: 'lot-1', cause: 'recomptage', nouvelleQuantite: 10, cle: 'k' })
    expect(rejeu.ok && rejeu.dejaEnregistre).toBe(true)
    expect(base.etat.lots[0].quantiteRestante).toBe(90)
    const autre = await ajusterLot('u2', { lotId: 'lot-autre', cause: 'recomptage', nouvelleQuantite: 5, cle: 'k' })
    expect(autre.ok && autre.dejaEnregistre).toBe(false)
  })

  it('une collision de clé en base (course entre deux requêtes) rend le mouvement du gagnant', async () => {
    // Entre notre lecture (clé inconnue) et notre écriture, l'autre requête valide.
    base.transaction.mockImplementationOnce(async () => {
      base.etat.mouvements.push({
        id: 'm-gagnant', userId: 'u1', lotId: 'lot-1', varieteId: 'tomate-a', date: jour('2026-12-20'), type: 'perte',
        variation: -30, resteApres: 70, motif: null, notes: null, cle: 'c', createdAt: new Date(), seq: 99,
      })
      base.etat.lots[0].quantiteRestante = 70
      throw Object.assign(new Error('Unique constraint failed'), { code: 'P2002' })
    })
    const r = await enregistrerSortie('u1', sortie({ cle: 'c' }))
    expect(r.ok && r.dejaEnregistre).toBe(true)
    expect(r.ok && r.mouvement.id).toBe('m-gagnant')
  })
})

describe('annulerMouvement', () => {
  it('annule le dernier mouvement du lot, restitue la variation et resynchronise le total', async () => {
    await enregistrerSortie('u1', sortie({ quantite: 30 }))
    const dernier = await enregistrerSortie('u1', sortie({ quantite: 20, type: 'don' }))
    expect(base.etat.lots[0].quantiteRestante).toBe(50)
    if (!dernier.ok) throw new Error('préparation')
    const r = await annulerMouvement('u1', dernier.mouvement.id)
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.lot.quantiteRestante).toBe(70)
    expect(r.stock.stockNbGraines).toBe(120)
    expect(base.etat.mouvements).toHaveLength(1)
    expect(totalAffiche('tomate-a')).toBe(sommeDesRestes('tomate-a'))
  })

  it('restitue aussi un ajustement à la hausse (retire les graines retrouvées)', async () => {
    const aj = await ajusterLot('u1', { lotId: 'lot-1', cause: 'recomptage', nouvelleQuantite: 140 })
    if (!aj.ok) throw new Error('préparation')
    const r = await annulerMouvement('u1', aj.mouvement.id)
    expect(r.ok && r.lot.quantiteRestante).toBe(100)
  })

  it('refuse d\'annuler un mouvement qui n\'est pas le dernier de son lot (409)', async () => {
    const ancien = await enregistrerSortie('u1', sortie({ quantite: 30 }))
    await enregistrerSortie('u1', sortie({ quantite: 20 }))
    if (!ancien.ok) throw new Error('préparation')
    const r = await annulerMouvement('u1', ancien.mouvement.id)
    expect(r).toEqual({
      ok: false,
      status: 409,
      error: 'Ce mouvement n\'est pas le dernier de son lot : annulez d\'abord les mouvements plus récents.',
    })
    expect(base.etat.mouvements).toHaveLength(2)
    expect(base.etat.lots[0].quantiteRestante).toBe(50)
  })

  it('l\'entrée initiale d\'un lot ne s\'annule pas : 409 et message qui renvoie à la suppression du lot', async () => {
    base.etat.mouvements.push(entree('lot-1', 100))
    const r = await annulerMouvement('u1', 'entree-lot-1')
    expect(r).toEqual({
      ok: false,
      status: 409,
      error: "L'entrée d'un lot ne s'annule pas : supprimez le lot si c'est une erreur.",
    })
    expect(base.etat.mouvements).toHaveLength(1)
    expect(base.etat.lots[0].quantiteRestante).toBe(100)
  })

  it('le « dernier mouvement » ignore l\'entrée : une sortie reste annulable même si l\'entrée est plus récente par création', async () => {
    const sortieFaite = await enregistrerSortie('u1', sortie({ quantite: 30 }))
    base.etat.mouvements.push(entree('lot-1', 100))
    if (!sortieFaite.ok) throw new Error('préparation')
    const r = await annulerMouvement('u1', sortieFaite.mouvement.id)
    expect(r.ok && r.lot.quantiteRestante).toBe(100)
    expect(base.etat.mouvements.map((m) => m.type)).toEqual(['entree'])
  })

  it('un mouvement d\'un autre lot ne gêne pas : le « dernier » se juge par lot', async () => {
    const sur1 = await enregistrerSortie('u1', sortie({ lotId: 'lot-1', quantite: 10 }))
    await enregistrerSortie('u1', sortie({ lotId: 'lot-2', quantite: 10 }))
    if (!sur1.ok) throw new Error('préparation')
    expect((await annulerMouvement('u1', sur1.mouvement.id)).ok).toBe(true)
  })

  it('un mouvement d\'un autre compte est introuvable (404)', async () => {
    const mine = await enregistrerSortie('u1', sortie())
    if (!mine.ok) throw new Error('préparation')
    expect(await annulerMouvement('u2', mine.mouvement.id)).toEqual({ ok: false, status: 404, error: 'Mouvement introuvable.' })
    expect(base.etat.mouvements).toHaveLength(1)
  })
})

describe('lot détaché et numéro recopié', () => {
  it('chaque mouvement recopie le numéro de son lot à sa création', async () => {
    const r = await enregistrerSortie('u1', sortie({ lotId: 'lot-2', quantite: 5 }))
    if (!r.ok) throw new Error('préparation')
    expect(r.mouvement.lotNumero).toBe('L2')
    const a = await ajusterLot('u1', { lotId: 'lot-1', cause: 'recomptage', nouvelleQuantite: 80 })
    expect(a.ok && a.mouvement.lotNumero).toBe('L1')
  })

  it('un mouvement dont le lot est supprimé (lot_id NULL) ne s\'annule pas', async () => {
    base.etat.mouvements.push({
      id: 'm-orphelin', userId: 'u1', lotId: null, lotNumero: 'L9', varieteId: 'tomate-a', date: jour('2026-12-01'),
      type: 'perte', variation: -5, resteApres: 0, motif: null, notes: null, cle: null, createdAt: new Date(2026, 11, 1), seq: 1,
    })
    expect(await annulerMouvement('u1', 'm-orphelin')).toEqual({
      ok: false,
      status: 409,
      error: 'Ce mouvement appartient à un lot supprimé : il ne s\'annule pas.',
    })
    expect(base.etat.mouvements).toHaveLength(1)
  })
})

describe('lot avec mouvements', () => {
  it('supprimerLot refuse (409) un lot qui a un historique et des graines, et le dit avec le reste', async () => {
    await enregistrerSortie('u1', sortie())
    const r = await supprimerLot('u1', 'lot-1')
    expect(r).toEqual({
      ok: false,
      status: 409,
      error: "Ce lot a un historique et il reste 70 graines : sortez-les ou ajustez le stock à zéro d'abord.",
    })
    expect(base.etat.lots.some((l) => l.id === 'lot-1')).toBe(true)
  })

  it('lot vidé avec historique : supprimé directement, ses mouvements restent détachés avec leur numéro ; total et autre lot justes', async () => {
    base.etat.mouvements.push(entree('lot-1', 100))
    await enregistrerSortie('u1', sortie({ quantite: 100 }))
    const r = await supprimerLot('u1', 'lot-1')
    expect(r.ok).toBe(true)
    expect(base.etat.lots.some((l) => l.id === 'lot-1')).toBe(false)
    // L'entrée initiale reste avec la perte : toutes deux sans lot, avec le numéro recopié (ordre fixé par la variation).
    const restes = [...base.etat.mouvements].sort((a, b) => b.variation - a.variation)
    expect(restes.map((m) => [m.type, m.lotId, m.lotNumero, m.variation])).toEqual([
      ['entree', null, 'L1', 100],
      ['perte', null, 'L1', -100],
    ])
    expect(totalAffiche('tomate-a')).toBe(50)
    expect(base.etat.lots.find((l) => l.id === 'lot-2')?.quantiteRestante).toBe(50)
  })

  it('lot de reprise sans numéro vidé avec historique : ses mouvements détachés portent « Reprise » ; un lot sans numéro d\'une autre origine reste sans repère', async () => {
    base.etat.lots.push(
      { id: 'lot-rep', userId: 'u1', varieteId: 'tomate-a', numeroLot: null, origine: 'reprise', quantiteInitiale: 40, quantiteRestante: 40 },
      { id: 'lot-achat', userId: 'u1', varieteId: 'tomate-a', numeroLot: null, origine: 'achat', quantiteInitiale: 40, quantiteRestante: 40 },
    )
    base.etat.mouvements.push(entree('lot-rep', 40), entree('lot-achat', 40))
    await enregistrerSortie('u1', sortie({ lotId: 'lot-rep', quantite: 40 }))
    await enregistrerSortie('u1', sortie({ lotId: 'lot-achat', quantite: 40 }))
    expect((await supprimerLot('u1', 'lot-rep')).ok).toBe(true)
    expect((await supprimerLot('u1', 'lot-achat')).ok).toBe(true)
    expect(base.etat.mouvements.every((m) => m.lotId === null)).toBe(true)
    // Ordre fixé par l'identifiant du lot d'origine (porté par la clé de l'entrée ou le motif), pas par created_at.
    const reperes = (cle: string) => base.etat.mouvements.filter((m) => m.cle === cle).map((m) => m.lotNumero ?? null)
    expect(reperes('entree:lot-rep')).toEqual(['Reprise'])
    expect(reperes('entree:lot-achat')).toEqual([null])
    expect(base.etat.mouvements.filter((m) => m.type === 'perte').map((m) => m.lotNumero ?? null)).toEqual(['Reprise', null])
  })

  it('le numéro recopié suit le numéro courant du lot au moment de la suppression', async () => {
    await enregistrerSortie('u1', sortie({ quantite: 100 }))
    base.etat.lots[0].numeroLot = 'L1-corrige'
    await supprimerLot('u1', 'lot-1')
    expect(base.etat.mouvements[0]).toMatchObject({ lotId: null, lotNumero: 'L1-corrige' })
  })

  it('supprimerLot garde son comportement pour un lot sans mouvement', async () => {
    const r = await supprimerLot('u1', 'lot-1')
    expect(r.ok).toBe(true)
    expect(base.etat.lots.some((l) => l.id === 'lot-1')).toBe(false)
    expect(totalAffiche('tomate-a')).toBe(50)
  })

  it('supprimerLot : un lot qui n\'a que son entrée se supprime, la ligne d\'entrée part avec lui, même avec des graines', async () => {
    base.etat.mouvements.push(entree('lot-1', 100), entree('lot-2', 50))
    const r = await supprimerLot('u1', 'lot-1')
    expect(r.ok).toBe(true)
    expect(base.etat.lots.some((l) => l.id === 'lot-1')).toBe(false)
    expect(base.etat.mouvements.map((m) => m.lotId)).toEqual(['lot-2'])
  })

  it('supprimerLot : une entrée + un don avec des graines reste refusé (409), rien n\'est touché', async () => {
    base.etat.mouvements.push(entree('lot-1', 100))
    await enregistrerSortie('u1', sortie({ type: 'don', quantite: 40 }))
    expect(await supprimerLot('u1', 'lot-1')).toMatchObject({ ok: false, status: 409 })
    expect(base.etat.mouvements).toHaveLength(2)
    expect(base.etat.mouvements.every((m) => m.lotId === 'lot-1')).toBe(true)
  })

  it('l\'option avecHistorique n\'existe plus : un lot épuisé avec historique n\'est plus refusé en 409', async () => {
    await enregistrerSortie('u1', sortie({ type: 'don', quantite: 100 }))
    const r = await supprimerLot('u1', 'lot-1')
    expect(r).toEqual({ ok: true, stock: expect.objectContaining({ varieteId: 'tomate-a' }) })
  })

  it('modifierLot : avec la seule entrée, la quantité reste refusée en 400 (pas 409)', async () => {
    base.etat.mouvements.push(entree('lot-1', 100))
    const r = await modifierLot('u1', 'lot-1', { quantiteRestante: 5 } as never)
    expect(r).toMatchObject({ ok: false, status: 400 })
  })

  it('modifierLot refuse de changer une quantité quand le lot a des mouvements, mais accepte les autres champs', async () => {
    await enregistrerSortie('u1', sortie())
    const refus = await modifierLot('u1', 'lot-1', { quantiteInitiale: 500 } as never)
    expect(refus).toMatchObject({ ok: false, status: 409 })
    const refusReste = await modifierLot('u1', 'lot-1', { quantiteRestante: 5 } as never)
    expect(refusReste).toMatchObject({ ok: false, status: 409 })
    expect(base.tx.lotSemences.update).not.toHaveBeenCalled()
    base.tx.lotSemences.update.mockResolvedValue({ id: 'lot-1' })
    const ok = await modifierLot('u1', 'lot-1', { notes: 'Étiquette refaite', quantiteInitiale: 100, quantiteRestante: 70 } as never)
    expect(ok.ok).toBe(true)
    expect(base.tx.lotSemences.update).toHaveBeenCalledTimes(1)
    expect(base.tx.lotSemences.update.mock.calls[0][0].data).toEqual({ notes: 'Étiquette refaite' })
  })
})

describe('total de la variété = somme des restes après chaque opération', () => {
  it('sur une suite de sorties, d\'ajustements et d\'annulations', async () => {
    const ids: string[] = []
    const etapes = [
      () => enregistrerSortie('u1', sortie({ quantite: 30 })),
      () => enregistrerSortie('u1', sortie({ lotId: 'lot-2', quantite: 50, type: 'vente' })),
      () => ajusterLot('u1', { lotId: 'lot-1', cause: 'recomptage', nouvelleQuantite: 12 }),
      () => enregistrerSortie('u1', sortie({ quantite: 12, type: 'echange' })),
      () => enregistrerSortie('u1', sortie({ quantite: 1 })), // refusée : lot vide
    ]
    for (const etape of etapes) {
      const r = await etape()
      if (r.ok) ids.push(r.mouvement.id)
      expect(totalAffiche('tomate-a')).toBe(sommeDesRestes('tomate-a'))
    }
    expect(ids).toHaveLength(4)
    for (const id of [ids[3], ids[2]]) {
      expect((await annulerMouvement('u1', id)).ok).toBe(true)
      expect(totalAffiche('tomate-a')).toBe(sommeDesRestes('tomate-a'))
    }
    expect(sommeDesRestes('tomate-a')).toBe(70)
  })
})

describe('listerMouvements', () => {
  const argsListage = () => base.etat.listage as { where: Record<string, unknown>; orderBy: unknown; take: number; include: unknown }

  it('scope par utilisateur, tri par date puis création décroissants, limite par défaut 200', async () => {
    await listerMouvements('u1', {})
    expect(argsListage().where).toEqual({ userId: 'u1' })
    expect(argsListage().orderBy).toEqual([{ date: 'desc' }, { createdAt: 'desc' }])
    expect(argsListage().take).toBe(200)
    expect(JSON.stringify(argsListage().include)).toContain('nom')
    expect(JSON.stringify(argsListage().include)).toContain('numeroLot')
  })

  it('filtre par variété, lot, type et période (bornes incluses)', async () => {
    await listerMouvements('u1', { varieteId: 'tomate-a', lotId: 'lot-1', type: 'perte', du: jour('2026-12-01'), au: jour('2026-12-31') })
    expect(argsListage().where).toEqual({
      userId: 'u1',
      varieteId: 'tomate-a',
      lotId: 'lot-1',
      type: 'perte',
      date: { gte: jour('2026-12-01'), lte: jour('2026-12-31') },
    })
  })

  it('la lecture d\'une variété ne filtre pas sur le lot : les mouvements détachés (lot_id NULL) sont rendus', async () => {
    await listerMouvements('u1', { varieteId: 'tomate-a' })
    expect(argsListage().where).toEqual({ userId: 'u1', varieteId: 'tomate-a' })
    expect(argsListage().where).not.toHaveProperty('lotId')
  })

  it('filtre par cause', async () => {
    await listerMouvements('u1', { type: 'perte', cause: 'ravageur' })
    expect(argsListage().where).toEqual({ userId: 'u1', type: 'perte', cause: 'ravageur' })
  })

  it('plafonne la limite à 500 et la ramène à 1 au moins', async () => {
    await listerMouvements('u1', { limite: 9999 })
    expect(argsListage().take).toBe(500)
    await listerMouvements('u1', { limite: 0 })
    expect(argsListage().take).toBe(1)
    await listerMouvements('u1', { limite: 50 })
    expect(argsListage().take).toBe(50)
  })
})

describe('causes des ajustements et des pertes', () => {
  const MESSAGE =
    'Choisissez la cause : recomptage, moisissure, germination ratée, ravageur, périmé, semé sans passer par Gleba, erreur de saisie ou autre.'

  it('un ajustement sans cause, ou avec une cause inconnue, est refusé (400) sans rien écrire', async () => {
    for (const cause of [undefined, null, '', 'Recomptage', 'inconnue']) {
      const r = await ajusterLot('u1', { lotId: 'lot-1', nouvelleQuantite: 80, cause } as never)
      expect(r).toEqual({ ok: false, status: 400, error: MESSAGE })
    }
    expect(base.etat.mouvements).toHaveLength(0)
    expect(base.etat.ecritures).toBe(0)
  })

  it('une perte sans cause est refusée (400) sans rien écrire', async () => {
    const r = await enregistrerSortie('u1', { lotId: 'lot-1', type: 'perte', quantite: 10 } as never)
    expect(r).toEqual({ ok: false, status: 400, error: MESSAGE })
    expect(base.etat.mouvements).toHaveLength(0)
  })

  it('don, vente et échange refusent une cause (400 explicite, jamais ignorée)', async () => {
    for (const type of ['don', 'vente', 'echange'] as const) {
      const r = await enregistrerSortie('u1', { lotId: 'lot-1', type, quantite: 10, cause: 'autre' } as never)
      expect(r).toEqual({
        ok: false,
        status: 400,
        error: "Une cause ne s'applique qu'aux pertes et aux ajustements : retirez-la pour un don, une vente ou un échange.",
      })
    }
    expect(base.etat.mouvements).toHaveLength(0)
  })

  it('la cause est enregistrée avec le mouvement ; le complément libre reste dans motif, facultatif', async () => {
    const a = await ajusterLot('u1', { lotId: 'lot-1', nouvelleQuantite: 80, cause: 'recomptage', motif: '  Sachet recompté ' })
    expect(a.ok && [a.mouvement.cause, a.mouvement.motif]).toEqual(['recomptage', 'Sachet recompté'])
    const p = await enregistrerSortie('u1', { lotId: 'lot-2', type: 'perte', quantite: 5, cause: 'ravageur' })
    expect(p.ok && [p.mouvement.cause, p.mouvement.motif]).toEqual(['ravageur', null])
    const d = await enregistrerSortie('u1', { lotId: 'lot-2', type: 'don', quantite: 5, motif: 'Pour Paul' })
    expect(d.ok && [d.mouvement.cause ?? null, d.mouvement.motif]).toEqual([null, 'Pour Paul'])
  })

  it('une clé rejouée rend le mouvement d\'origine sans revérifier une cause absente du rejeu', async () => {
    const premier = await enregistrerSortie('u1', sortie({ cle: 'k-cause', cause: 'perime' }))
    const rejeu = await enregistrerSortie('u1', sortie({ cle: 'k-cause', cause: 'perime' }))
    expect(premier.ok && rejeu.ok && rejeu.dejaEnregistre).toBe(true)
    expect(base.etat.mouvements).toHaveLength(1)
  })
})
