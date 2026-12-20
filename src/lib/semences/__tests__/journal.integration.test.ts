/**
 * Lots de semences (journal, brique A) sur une base PostgreSQL JETABLE, jamais
 * sur une base utilisateur. Suite ignorée sans base de test :
 *
 *   TEST_DATABASE_URL=… DATABASE_URL="$TEST_DATABASE_URL" node scripts/tests-integration.mjs
 *
 * (base `gleba_tests`, migrations appliquées, dont `20261217090000_lots_semences`).
 */
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import prisma from '@/lib/prisma'
import { enregistrerStockVariete, StockNbGrainesDesLots } from '@/lib/stocks/stock-variete'
import { creerLots, listerLots, lireLot, modifierLot, supprimerLot } from '../journal'
import { enregistrerSortie } from '../mouvements'

const url = process.env.DATABASE_URL
const active = !!url && url === process.env.TEST_DATABASE_URL && new URL(url).pathname === '/gleba_tests'

const jour = (iso: string) => new Date(`${iso}T00:00:00.000Z`)
const entete = { origine: 'achat' as const, fournisseurId: null, dateEntree: jour('2026-03-31'), reference: 'F-1' }
const ligne = (varieteId: string, quantite: number, extra: object = {}) => ({
  varieteId,
  quantite,
  unite: 'graines' as const,
  numeroLot: null,
  viabiliteMois: null,
  bio: false,
  nonTraite: false,
  enrobe: false,
  traitement: null,
  notes: null,
  prixTotal: null,
  ...extra,
})

describe.skipIf(!active)('journal de semences : PostgreSQL', () => {
  const suffixe = randomUUID().slice(0, 8)
  const A = `lots-a-${suffixe}`
  const B = `lots-b-${suffixe}`
  const especeId = `Espece-lots-${suffixe}`
  const avecPoids = `Var-poids-${suffixe}`
  const sansPoids = `Var-sans-poids-${suffixe}`
  const percoA = `Var-perso-a-${suffixe}`
  const reprise = `Var-reprise-${suffixe}`
  const saisie = `Var-saisie-${suffixe}`

  beforeAll(async () => {
    await prisma.user.createMany({ data: [A, B].map((id) => ({ id, email: `${id}@example.invalid` })) })
    await prisma.espece.create({ data: { id: especeId, nom: 'Espèce fictive' } })
    const variete = (id: string, extra: object = {}) =>
      prisma.variete.create({ data: { id, nom: id, nomNormalise: id.toLowerCase(), especeId, ...extra } })
    await variete(avecPoids, { nbGrainesG: 300 })
    await variete(sansPoids)
    await variete(percoA, { userId: A })
    await variete(reprise)
    await variete(saisie)
  })

  // Chaque cas part d'un état vide : sans cela, la ligne de stock laissée par un
  // cas (conservée à 0 après la suppression du dernier lot) fait échouer le
  // `create` du suivant sur l'unicité (user_id, variete_id).
  beforeEach(async () => {
    const utilisateurs = { userId: { in: [A, B] } }
    await prisma.mouvementSemences.deleteMany({ where: utilisateurs })
    await prisma.lotSemences.deleteMany({ where: utilisateurs })
    await prisma.userStockVariete.deleteMany({ where: utilisateurs })
  })

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: [A, B] } } }) // lots et stocks partent en cascade
    await prisma.variete.deleteMany({ where: { especeId } })
    await prisma.espece.deleteMany({ where: { id: especeId } })
    await prisma.$disconnect()
  })

  it('création groupée atomique : une ligne invalide annule toutes les lignes', async () => {
    const r = await creerLots(A, entete, [ligne(avecPoids, 100), ligne(sansPoids, 5, { unite: 'g' }), ligne(avecPoids, 50)])
    expect(r.ok).toBe(false)
    expect(await prisma.lotSemences.count({ where: { userId: A } })).toBe(0)
    expect(await prisma.userStockVariete.count({ where: { userId: A } })).toBe(0)
  })

  it('une panne en cours d\'écriture annule aussi les lignes déjà créées', async () => {
    // La 2e ligne passe les contrôles du service mais échoue à l'écriture (entier
    // hors plage PostgreSQL) : la 1re ligne, déjà créée, doit disparaître.
    await expect(
      creerLots(A, entete, [ligne(avecPoids, 10), ligne(avecPoids, 3_000_000_000)]),
    ).rejects.toThrow()
    expect(await prisma.lotSemences.count({ where: { userId: A } })).toBe(0)
    expect(await prisma.userStockVariete.count({ where: { userId: A } })).toBe(0)
  })

  it('convertit les grammes en graines une fois, le lot reste en graines', async () => {
    const r = await creerLots(A, entete, [ligne(avecPoids, 2, { unite: 'g', viabiliteMois: 12 })])
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.lots[0].quantiteInitiale).toBe(600)
    expect(r.lots[0].quantiteRestante).toBe(600)
    expect(r.lots[0].dateLimite).toEqual(jour('2027-03-31'))
    await supprimerLot(A, r.lots[0].id)
  })

  it('le stock affiché est la somme des restes, le poids mesuré n\'est pas touché', async () => {
    await prisma.userStockVariete.create({ data: { userId: A, varieteId: avecPoids, stockGraines: 12.5, dateStock: jour('2026-01-01') } })
    const r = await creerLots(A, entete, [ligne(avecPoids, 100), ligne(avecPoids, 40)])
    expect(r.ok).toBe(true)
    const stock = await prisma.userStockVariete.findUnique({ where: { userId_varieteId: { userId: A, varieteId: avecPoids } } })
    expect(stock?.stockNbGraines).toBe(140)
    expect(stock?.stockGraines).toBe(12.5)
    if (!r.ok) return
    await supprimerLot(A, r.lots[0].id)
    const apres = await prisma.userStockVariete.findUnique({ where: { userId_varieteId: { userId: A, varieteId: avecPoids } } })
    expect(apres?.stockNbGraines).toBe(40)
  })

  it('règle serveur : avec des lots, écrire le nombre de graines est refusé ; le poids reste modifiable', async () => {
    expect((await creerLots(A, entete, [ligne(avecPoids, 40)])).ok).toBe(true)
    await expect(enregistrerStockVariete(prisma, A, avecPoids, { stockNbGraines: 999 })).rejects.toBeInstanceOf(StockNbGrainesDesLots)
    await enregistrerStockVariete(prisma, A, avecPoids, { stockGraines: 20 })
    const stock = await prisma.userStockVariete.findUnique({ where: { userId_varieteId: { userId: A, varieteId: avecPoids } } })
    expect(stock?.stockGraines).toBe(20)
    expect(stock?.stockNbGraines).toBe(40)
  })

  it('dernier lot supprimé : le nombre est remis à zéro et l\'écriture directe redevient permise', async () => {
    expect((await creerLots(A, entete, [ligne(avecPoids, 100), ligne(avecPoids, 40)])).ok).toBe(true)
    const { lots } = await listerLots(A, { varieteId: avecPoids })
    expect(lots).toHaveLength(2)
    let dernier
    for (const lot of lots) dernier = await supprimerLot(A, lot.id)
    expect(dernier?.ok && dernier.stock.sansLot).toBe(true)
    const stock = await prisma.userStockVariete.findUnique({ where: { userId_varieteId: { userId: A, varieteId: avecPoids } } })
    expect(stock?.stockNbGraines).toBe(0)
    await enregistrerStockVariete(prisma, A, avecPoids, { stockNbGraines: 55 })
    expect((await prisma.userStockVariete.findUnique({ where: { userId_varieteId: { userId: A, varieteId: avecPoids } } }))?.stockNbGraines).toBe(55)
  })

  it('un lot vidé est masqué par défaut et compté, visible avec epuises: true', async () => {
    const r = await creerLots(A, entete, [ligne(avecPoids, 20), ligne(avecPoids, 10)])
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const vide = r.lots.find((l) => l.quantiteRestante === 20)!
    const sortie = await enregistrerSortie(A, { lotId: vide.id, type: 'perte', cause: 'moisissure_humidite', quantite: 20 })
    expect(sortie.ok).toBe(true)
    const defaut = await listerLots(A, {})
    expect(defaut.lots.map((l) => l.id)).not.toContain(vide.id)
    expect(defaut.lots).toHaveLength(1)
    expect(defaut.epuisesMasques).toBe(1)
    const avecEpuises = await listerLots(A, { epuises: true })
    expect(avecEpuises.lots.map((l) => l.id)).toContain(vide.id)
    expect(avecEpuises.lots).toHaveLength(2)
  })

  it('scoping par utilisateur : lots, lecture, modification, suppression et variétés privées', async () => {
    const r = await creerLots(A, entete, [ligne(percoA, 30)])
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const id = r.lots[0].id
    expect(await lireLot(B, id)).toBeNull()
    expect((await listerLots(B, {})).lots).toEqual([])
    expect(await modifierLot(B, id, { bio: true })).toMatchObject({ ok: false, status: 404 })
    expect(await supprimerLot(B, id)).toMatchObject({ ok: false, status: 404 })
    // La variété perso de A est invisible pour B.
    expect(await creerLots(B, entete, [ligne(percoA, 5)])).toMatchObject({ ok: false, status: 404 })
    expect(await prisma.lotSemences.count({ where: { userId: B } })).toBe(0)
    // Le stock de B n'est jamais touché par les lots de A.
    expect(await prisma.userStockVariete.count({ where: { userId: B } })).toBe(0)
    expect(await lireLot(A, id)).not.toBeNull()
  })

  it('modifier un lot recalcule la date limite et ne touche pas la quantité', async () => {
    const r = await creerLots(A, entete, [ligne(sansPoids, 70, { viabiliteMois: 1 })])
    expect(r.ok).toBe(true)
    if (!r.ok) return
    const m = await modifierLot(A, r.lots[0].id, { viabiliteMois: 24 })
    expect(m.ok && m.lot?.dateLimite).toEqual(jour('2028-03-31'))
    expect(m.ok && m.lot?.quantiteRestante).toBe(70)
  })

  it('reprise : un stock saisi avant les lots devient un lot, une seule fois (idempotente)', async () => {
    await prisma.userStockVariete.create({ data: { userId: B, varieteId: reprise, stockNbGraines: 250, dateStock: jour('2026-02-10') } })
    // Rejoue l'INSERT de reprise de la migration (la partie qui suit les contraintes).
    const sql = readFileSync(
      path.join(process.cwd(), 'prisma/migrations/20261217090000_lots_semences/migration.sql'),
      'utf8',
    )
    const insert = sql.slice(sql.indexOf('INSERT INTO "lots_semences"'))
    await prisma.$executeRawUnsafe(insert)
    const apres1 = await prisma.lotSemences.findMany({ where: { userId: B, varieteId: reprise } })
    expect(apres1).toHaveLength(1)
    expect(apres1[0]).toMatchObject({
      origine: 'reprise',
      quantiteInitiale: 250,
      quantiteRestante: 250,
      notes: 'Reprise du stock saisi avant les lots.',
    })
    expect(apres1[0].dateEntree).toEqual(jour('2026-02-10'))
    await prisma.$executeRawUnsafe(insert)
    expect(await prisma.lotSemences.count({ where: { userId: B, varieteId: reprise } })).toBe(1)
    // Le stock affiché n'a pas bougé.
    expect((await prisma.userStockVariete.findUnique({ where: { userId_varieteId: { userId: B, varieteId: reprise } } }))?.stockNbGraines).toBe(250)
  })

  it('45 graines saisies à la main sans lot : le premier lot de 35 les reprend, total 80, puis 0 après suppression de tout', async () => {
    await prisma.userStockVariete.create({ data: { userId: A, varieteId: saisie, stockNbGraines: 45, dateStock: jour('2026-02-10') } })
    const r = await creerLots(A, entete, [ligne(saisie, 35)])
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.reprises).toHaveLength(1)
    expect(r.reprises[0]).toMatchObject({ origine: 'reprise', quantiteInitiale: 45, quantiteRestante: 45, notes: 'Reprise du stock saisi avant les lots.' })
    expect(r.reprises[0].dateEntree).toEqual(jour('2026-02-10'))
    expect(r.reprises[0].fournisseurId).toBeNull()
    const cle = { userId_varieteId: { userId: A, varieteId: saisie } }
    expect((await prisma.userStockVariete.findUnique({ where: cle }))?.stockNbGraines).toBe(80)
    // Un second lot ne crée pas de nouvelle reprise.
    const r2 = await creerLots(A, entete, [ligne(saisie, 5)])
    expect(r2.ok && r2.reprises).toEqual([])
    expect(await prisma.lotSemences.count({ where: { userId: A, varieteId: saisie } })).toBe(3)
    for (const lot of (await listerLots(A, { varieteId: saisie })).lots) await supprimerLot(A, lot.id)
    expect((await prisma.userStockVariete.findUnique({ where: cle }))?.stockNbGraines).toBe(0)
  })
})
