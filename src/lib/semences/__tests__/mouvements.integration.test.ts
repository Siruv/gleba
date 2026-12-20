/**
 * Mouvements de stock de semences (journal, brique B) sur une base PostgreSQL
 * JETABLE, jamais sur une base utilisateur. Suite ignorée sans base de test :
 *
 *   TEST_DATABASE_URL=… DATABASE_URL="$TEST_DATABASE_URL" node scripts/tests-integration.mjs
 *
 * (base `gleba_tests`, migrations appliquées, dont `20261220090000_mouvements_semences` et `20261221090000_entrees_initiales_lots`).
 */
import { randomUUID } from 'node:crypto'
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'

import prisma from '@/lib/prisma'
import { creerLots, modifierLot, supprimerLot } from '../journal'
import { ajusterLot, annulerMouvement, enregistrerSortie, listerMouvements } from '../mouvements'

const url = process.env.DATABASE_URL
const active = !!url && url === process.env.TEST_DATABASE_URL && new URL(url).pathname === '/gleba_tests'

/** Sépare un script SQL sur les `;` de fin d'instruction, hors blocs `$$ ... $$`, chaînes et commentaires `--`. */
function decouperInstructions(sql: string): string[] {
  const sansCommentaires = sql.replace(/^\s*--.*$/gm, '')
  const instructions: string[] = []
  let courante = ''
  let dansDollars = false
  let dansChaine = false
  for (let i = 0; i < sansCommentaires.length; i++) {
    const c = sansCommentaires[i]
    if (!dansChaine && sansCommentaires.startsWith('$$', i)) {
      dansDollars = !dansDollars
      courante += '$$'
      i++
      continue
    }
    if (!dansDollars && c === "'") dansChaine = !dansChaine
    if (c === ';' && !dansDollars && !dansChaine) {
      if (courante.trim()) instructions.push(courante.trim())
      courante = ''
      continue
    }
    courante += c
  }
  if (courante.trim()) instructions.push(courante.trim())
  return instructions
}

const jour = (iso: string) => new Date(`${iso}T00:00:00.000Z`)
const entete = { origine: 'achat' as const, fournisseurId: null, dateEntree: jour('2026-03-31'), reference: 'F-1' }
const ligne = (varieteId: string, quantite: number) => ({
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
})

describe.skipIf(!active)('mouvements de semences : PostgreSQL', () => {
  const suffixe = randomUUID().slice(0, 8)
  const A = `mvt-a-${suffixe}`
  const B = `mvt-b-${suffixe}`
  const especeId = `Espece-mvt-${suffixe}`
  const variete = `Var-mvt-${suffixe}`
  const autreVariete = `Var-mvt-2-${suffixe}`

  const lotsDe = async (userId: string, varieteId: string, quantites: number[]) => {
    const r = await creerLots(userId, entete, quantites.map((q) => ligne(varieteId, q)))
    if (!r.ok) throw new Error(r.error)
    return r.lots
  }
  // Vrais mouvements : l'entrée initiale de chaque lot n'est pas un historique.
  const reels = (where: { userId?: string; lotId?: string }) =>
    prisma.mouvementSemences.count({ where: { ...where, type: { not: 'entree' } } })
  const total = async (userId: string, varieteId: string) =>
    (await prisma.userStockVariete.findUnique({ where: { userId_varieteId: { userId, varieteId } } }))?.stockNbGraines
  const sommeRestes = async (userId: string, varieteId: string) =>
    (await prisma.lotSemences.findMany({ where: { userId, varieteId } })).reduce((s, l) => s + l.quantiteRestante, 0)

  beforeAll(async () => {
    await prisma.user.createMany({ data: [A, B].map((id) => ({ id, email: `${id}@example.invalid` })) })
    await prisma.espece.create({ data: { id: especeId, nom: 'Espèce fictive' } })
    for (const id of [variete, autreVariete]) {
      await prisma.variete.create({ data: { id, nom: id, nomNormalise: id.toLowerCase(), especeId } })
    }
  })

  // Chaque cas part d'un état vide : les mouvements d'abord (la clé vers le lot
  // est en SET NULL : sans cela, des mouvements détachés resteraient), puis les lots, puis les lignes de stock.
  beforeEach(async () => {
    const utilisateurs = { userId: { in: [A, B] } }
    await prisma.mouvementSemences.deleteMany({ where: utilisateurs })
    await prisma.lotSemences.deleteMany({ where: utilisateurs })
    await prisma.userStockVariete.deleteMany({ where: utilisateurs })
  })

  afterAll(async () => {
    const utilisateurs = { userId: { in: [A, B] } }
    await prisma.mouvementSemences.deleteMany({ where: utilisateurs })
    await prisma.user.deleteMany({ where: { id: { in: [A, B] } } })
    await prisma.variete.deleteMany({ where: { especeId } })
    await prisma.espece.deleteMany({ where: { id: especeId } })
    await prisma.$disconnect()
  })

  it('une sortie baisse le reste du lot et le total affiché, le mouvement garde variation et reste après', async () => {
    const [lot] = await lotsDe(A, variete, [100, 50])
    const r = await enregistrerSortie(A, { lotId: lot.id, type: 'perte', cause: 'moisissure_humidite', quantite: 30, date: jour('2026-12-20'), motif: 'Moisissure' })
    expect(r.ok).toBe(true)
    if (!r.ok) return
    expect(r.mouvement).toMatchObject({ type: 'perte', variation: -30, resteApres: 70, varieteId: variete, date: jour('2026-12-20') })
    expect(r.stock.stockNbGraines).toBe(120)
    expect(await total(A, variete)).toBe(120)
    expect(await sommeRestes(A, variete)).toBe(120)
  })

  it('une sortie trop grande est refusée en 409 et ne change rien', async () => {
    const [lot] = await lotsDe(A, variete, [100])
    const r = await enregistrerSortie(A, { lotId: lot.id, type: 'don', quantite: 101 })
    expect(r).toEqual({ ok: false, status: 409, error: 'Il ne reste que 100 graines dans ce lot.' })
    expect(await reels({ userId: A })).toBe(0)
    expect((await prisma.lotSemences.findUnique({ where: { id: lot.id } }))?.quantiteRestante).toBe(100)
  })

  it('un ajustement vaut la différence, un ajustement nul est refusé', async () => {
    const [lot] = await lotsDe(A, variete, [100])
    const r = await ajusterLot(A, { lotId: lot.id, cause: 'recomptage', nouvelleQuantite: 82, motif: 'Recomptage' })
    expect(r.ok && r.mouvement).toMatchObject({ type: 'ajustement', variation: -18, resteApres: 82 })
    expect(await total(A, variete)).toBe(82)
    const nul = await ajusterLot(A, { lotId: lot.id, cause: 'recomptage', nouvelleQuantite: 82 })
    expect(nul).toMatchObject({ ok: false, status: 400 })
    expect(await reels({ userId: A })).toBe(1)
  })

  it('la même clé rejouée ne décompte qu\'une fois, aussi quand deux requêtes se croisent', async () => {
    const [lot] = await lotsDe(A, variete, [100])
    const sortie = { lotId: lot.id, type: 'vente' as const, quantite: 10, cle: 'cle-unique' }
    const [x, y] = await Promise.all([enregistrerSortie(A, sortie), enregistrerSortie(A, sortie)])
    expect(x.ok && y.ok).toBe(true)
    if (!x.ok || !y.ok) return
    expect(x.mouvement.id).toBe(y.mouvement.id)
    expect(await reels({ userId: A })).toBe(1)
    expect((await prisma.lotSemences.findUnique({ where: { id: lot.id } }))?.quantiteRestante).toBe(90)
    expect(await total(A, variete)).toBe(90)
    // Un autre utilisateur peut réutiliser la même clé sur son propre lot.
    const [lotB] = await lotsDe(B, variete, [20])
    const autre = await enregistrerSortie(B, { lotId: lotB.id, type: 'vente', quantite: 5, cle: 'cle-unique' })
    expect(autre.ok && autre.dejaEnregistre).toBe(false)
  })

  it('deux sorties simultanées qui dépassent ensemble le reste : une seule passe, le reste ne devient jamais négatif', async () => {
    const [lot] = await lotsDe(A, variete, [100])
    const essais = await Promise.allSettled([
      enregistrerSortie(A, { lotId: lot.id, type: 'perte', cause: 'moisissure_humidite', quantite: 70 }),
      enregistrerSortie(A, { lotId: lot.id, type: 'perte', cause: 'moisissure_humidite', quantite: 70 }),
    ])
    const reussies = essais.filter((e) => e.status === 'fulfilled' && e.value.ok)
    expect(reussies).toHaveLength(1)
    expect((await prisma.lotSemences.findUnique({ where: { id: lot.id } }))?.quantiteRestante).toBe(30)
    expect(await total(A, variete)).toBe(30)
  })

  it('annulation : seul le dernier mouvement du lot, le reste et le total sont restitués', async () => {
    const [lot] = await lotsDe(A, variete, [100])
    const premier = await enregistrerSortie(A, { lotId: lot.id, type: 'perte', cause: 'moisissure_humidite', quantite: 30 })
    const dernier = await enregistrerSortie(A, { lotId: lot.id, type: 'don', quantite: 20 })
    if (!premier.ok || !dernier.ok) throw new Error('préparation')
    const refus = await annulerMouvement(A, premier.mouvement.id)
    expect(refus).toMatchObject({ ok: false, status: 409 })
    expect(await annulerMouvement(B, dernier.mouvement.id)).toMatchObject({ ok: false, status: 404 })
    const ok = await annulerMouvement(A, dernier.mouvement.id)
    expect(ok.ok && ok.lot.quantiteRestante).toBe(70)
    expect(await total(A, variete)).toBe(70)
    expect((await annulerMouvement(A, premier.mouvement.id)).ok).toBe(true)
    expect(await total(A, variete)).toBe(100)
    expect(await reels({ userId: A })).toBe(0)
  })

  it('lot avec mouvements : suppression refusée, quantité non modifiable, métadonnées modifiables', async () => {
    const [lot] = await lotsDe(A, variete, [100])
    await enregistrerSortie(A, { lotId: lot.id, type: 'perte', cause: 'moisissure_humidite', quantite: 10 })
    expect(await supprimerLot(A, lot.id)).toMatchObject({
      ok: false,
      status: 409,
      error: "Ce lot a un historique et il reste 90 graines : sortez-les ou ajustez le stock à zéro d'abord.",
    })
    expect(await modifierLot(A, lot.id, { quantiteInitiale: 500 })).toMatchObject({ ok: false, status: 409 })
    expect((await modifierLot(A, lot.id, { notes: 'Étiquette refaite' })).ok).toBe(true)
    expect(await prisma.lotSemences.count({ where: { id: lot.id } })).toBe(1)
    // Soldé à zéro puis mouvements annulés : le lot redevient supprimable.
    const aj = await ajusterLot(A, { lotId: lot.id, cause: 'recomptage', nouvelleQuantite: 0 })
    expect(aj.ok).toBe(true)
    expect(await total(A, variete)).toBe(0)
  })

  it('suppression d\'un lot épuisé : ses mouvements restent, lot_id passe à NULL (SET NULL réel), lot_numero est rempli ; total et autre lot justes', async () => {
    const [vide, autre] = await lotsDe(A, variete, [100, 50])
    await prisma.lotSemences.update({ where: { id: vide.id }, data: { numeroLot: 'MR-22' } })
    const [lotB] = await lotsDe(B, variete, [999])
    const perte = await enregistrerSortie(A, { lotId: vide.id, type: 'perte', cause: 'ravageur', quantite: 40 })
    await enregistrerSortie(A, { lotId: autre.id, type: 'don', quantite: 5 })
    await ajusterLot(A, { lotId: vide.id, cause: 'recomptage', nouvelleQuantite: 0 })
    if (!perte.ok) throw new Error('préparation')
    expect(await total(A, variete)).toBe(45)
    const idsReels = (await prisma.mouvementSemences.findMany({ where: { lotId: vide.id, type: { not: 'entree' } } })).map((m) => m.id)
    expect(idsReels).toHaveLength(2)

    const r = await supprimerLot(A, vide.id)
    expect(r.ok).toBe(true)
    expect(await prisma.lotSemences.count({ where: { id: vide.id } })).toBe(0)
    // Les deux mouvements restent, détachés, avec le numéro ; l'entrée initiale est partie avec le lot. Ordre fixé par la variation (perte -40, ajustement -60), sans dépendre de created_at.
    const restes = await prisma.mouvementSemences.findMany({ where: { id: { in: idsReels } }, orderBy: { variation: 'desc' } })
    expect(restes.map((m) => [m.lotId, m.lotNumero, m.type, m.cause])).toEqual([
      [null, 'MR-22', 'perte', 'ravageur'],
      [null, 'MR-22', 'ajustement', 'recomptage'],
    ])
    // L'entrée initiale est conservée et détachée comme les autres, avec le numéro du lot (origine des graines).
    const entreeGardee = await prisma.mouvementSemences.findMany({ where: { userId: A, type: 'entree', cle: `entree:${vide.id}` } })
    expect(entreeGardee.map((m) => [m.lotId, m.lotNumero, m.variation, m.resteApres])).toEqual([[null, 'MR-22', 100, 100]])
    expect(await total(A, variete)).toBe(45)
    expect(await sommeRestes(A, variete)).toBe(45)
    // L'autre lot garde son reste et son mouvement ; un autre compte n'est pas touché.
    expect((await prisma.lotSemences.findUnique({ where: { id: autre.id } }))?.quantiteRestante).toBe(45)
    expect(await reels({ lotId: autre.id })).toBe(1)
    expect((await prisma.lotSemences.findUnique({ where: { id: lotB.id } }))?.quantiteRestante).toBe(999)
    expect(await total(B, variete)).toBe(999)
    // La lecture par variété rend les mouvements détachés, sans lot ; un détaché ne s'annule pas.
    const lus = await listerMouvements(A, { varieteId: variete })
    const detaches = lus.filter((m) => m.lotId === null)
    expect(detaches).toHaveLength(3)
    expect(detaches.every((m) => m.lot === null && m.lotNumero === 'MR-22')).toBe(true)
    // Ordre explicite et déterministe : par variation décroissante (entrée +100, perte -40, ajustement -60), jamais par created_at seul.
    const parVariation = [...detaches].sort((a, b) => b.variation - a.variation)
    expect(parVariation.map((m) => [m.type, m.variation, m.resteApres])).toEqual([
      ['entree', 100, 100],
      ['perte', -40, 60],
      ['ajustement', -60, 0],
    ])
    expect(await annulerMouvement(A, perte.mouvement.id)).toEqual({
      ok: false,
      status: 409,
      error: "Ce mouvement appartient à un lot supprimé : il ne s'annule pas.",
    })
    expect(await reels({ userId: A })).toBe(3)
    const entreeDetachee = detaches.find((m) => m.type === 'entree')
    if (!entreeDetachee) throw new Error('entrée conservée attendue')
    expect(await annulerMouvement(A, entreeDetachee.id)).toMatchObject({ ok: false, status: 409 })
  })

  it('lot de reprise sans numéro supprimé avec ses mouvements : lot_numero « Reprise » sur chacun ; un lot d\'achat sans numéro reste sans repère', async () => {
    const [reprise, achat] = await lotsDe(A, variete, [100, 60])
    await prisma.lotSemences.update({ where: { id: reprise.id }, data: { origine: 'reprise', numeroLot: null } })
    await prisma.lotSemences.update({ where: { id: achat.id }, data: { origine: 'achat', numeroLot: null } })
    await enregistrerSortie(A, { lotId: reprise.id, type: 'perte', cause: 'ravageur', quantite: 100 })
    await enregistrerSortie(A, { lotId: achat.id, type: 'perte', cause: 'ravageur', quantite: 60 })
    expect((await supprimerLot(A, reprise.id)).ok).toBe(true)
    expect((await supprimerLot(A, achat.id)).ok).toBe(true)
    const detaches = await prisma.mouvementSemences.findMany({ where: { userId: A, lotId: null, varieteId: variete } })
    // Tri explicite : par variation décroissante, puis par reste (entrée +100, entrée +60, pertes -60 et -100).
    const tries = [...detaches].sort((a, b) => b.variation - a.variation)
    expect(tries.map((m) => [m.type, m.variation, m.lotNumero])).toEqual([
      ['entree', 100, 'Reprise'],
      ['entree', 60, null],
      ['perte', -60, null],
      ['perte', -100, 'Reprise'],
    ])
    expect((await listerMouvements(A, { varieteId: variete })).filter((m) => m.lotNumero === 'Reprise' && m.lot === null)).toHaveLength(2)
  })

  it('un lot sans mouvement hors entrée se supprime, même avec des graines, et sa ligne d\'entrée part avec lui', async () => {
    const [lot] = await lotsDe(A, variete, [100])
    expect((await supprimerLot(A, lot.id)).ok).toBe(true)
    expect(await prisma.mouvementSemences.count({ where: { userId: A } })).toBe(0)
    expect(await total(A, variete)).toBe(0)
  })

  it('lot qui contient encore des graines : refusé, historique intact', async () => {
    const [lot] = await lotsDe(A, variete, [100])
    await enregistrerSortie(A, { lotId: lot.id, type: 'perte', cause: 'perime', quantite: 10 })
    expect(await supprimerLot(A, lot.id)).toMatchObject({ ok: false, status: 409 })
    expect(await reels({ lotId: lot.id })).toBe(1)
    expect(await prisma.lotSemences.count({ where: { id: lot.id } })).toBe(1)
  })

  it('la base elle-même détache les mouvements d\'un lot supprimé (SET NULL), elle ne refuse plus', async () => {
    const [lot] = await lotsDe(A, variete, [100])
    const r = await enregistrerSortie(A, { lotId: lot.id, type: 'perte', cause: 'perime', quantite: 10 })
    if (!r.ok) throw new Error('préparation')
    await prisma.mouvementSemences.deleteMany({ where: { lotId: lot.id, type: 'entree' } })
    await prisma.lotSemences.delete({ where: { id: lot.id } })
    const m = await prisma.mouvementSemences.findUniqueOrThrow({ where: { id: r.mouvement.id } })
    expect([m.lotId, m.lotNumero, m.varieteId]).toEqual([null, null, variete])
  })

  it('cause : obligatoire pour une perte et un ajustement, refusée pour un don, une vente et un échange, stockée sinon', async () => {
    const [lot] = await lotsDe(A, variete, [100])
    expect(await enregistrerSortie(A, { lotId: lot.id, type: 'perte', quantite: 5 } as never)).toMatchObject({ ok: false, status: 400 })
    expect(await ajusterLot(A, { lotId: lot.id, nouvelleQuantite: 50 } as never)).toMatchObject({ ok: false, status: 400 })
    for (const type of ['don', 'vente', 'echange'] as const) {
      expect(await enregistrerSortie(A, { lotId: lot.id, type, quantite: 5, cause: 'autre' } as never)).toMatchObject({ ok: false, status: 400 })
    }
    expect(await reels({ userId: A })).toBe(0)
    await enregistrerSortie(A, { lotId: lot.id, type: 'perte', cause: 'germination_ratee', quantite: 5, motif: 'Lot de 2024' })
    await enregistrerSortie(A, { lotId: lot.id, type: 'don', quantite: 5, motif: 'Pour Paul' })
    const lignes = await prisma.mouvementSemences.findMany({ where: { lotId: lot.id, type: { not: 'entree' } }, orderBy: { type: 'asc' } })
    expect(lignes.map((m) => [m.type, m.cause, m.motif, m.lotNumero])).toEqual([
      ['don', null, 'Pour Paul', null],
      ['perte', 'germination_ratee', 'Lot de 2024', null],
    ])
    expect((await listerMouvements(A, { cause: 'germination_ratee' })).map((m) => m.type)).toEqual(['perte'])
    expect(await listerMouvements(A, { cause: 'ravageur' })).toHaveLength(0)
  })

  it('total de la variété = somme des restes de ses lots après chaque opération, et un autre compte n\'est pas touché', async () => {
    const [l1, l2] = await lotsDe(A, variete, [100, 50])
    const [lotB] = await lotsDe(B, variete, [999])
    const ids: string[] = []
    for (const op of [
      () => enregistrerSortie(A, { lotId: l1.id, type: 'perte', cause: 'moisissure_humidite', quantite: 30 }),
      () => enregistrerSortie(A, { lotId: l2.id, type: 'echange', quantite: 50 }),
      () => ajusterLot(A, { lotId: l1.id, cause: 'recomptage', nouvelleQuantite: 12 }),
      () => enregistrerSortie(A, { lotId: l1.id, type: 'don', quantite: 13 }), // refusée
    ]) {
      const r = await op()
      if (r.ok) ids.push(r.mouvement.id)
      expect(await total(A, variete)).toBe(await sommeRestes(A, variete))
    }
    for (const id of ids.reverse()) {
      expect((await annulerMouvement(A, id)).ok).toBe(true)
      expect(await total(A, variete)).toBe(await sommeRestes(A, variete))
    }
    expect(await total(A, variete)).toBe(150)
    expect(await total(B, variete)).toBe(999)
    expect((await prisma.lotSemences.findUnique({ where: { id: lotB.id } }))?.quantiteRestante).toBe(999)
  })

  it('historique : tri par date puis création décroissants, filtres, nom de variété et numéro de lot', async () => {
    const [l1] = await lotsDe(A, variete, [100])
    const [l2] = await lotsDe(A, autreVariete, [40])
    await enregistrerSortie(A, { lotId: l1.id, type: 'perte', cause: 'moisissure_humidite', quantite: 1, date: jour('2026-12-10') })
    await enregistrerSortie(A, { lotId: l1.id, type: 'don', quantite: 2, date: jour('2026-12-20') })
    await enregistrerSortie(A, { lotId: l1.id, type: 'vente', quantite: 3, date: jour('2026-12-20') })
    await enregistrerSortie(A, { lotId: l2.id, type: 'perte', cause: 'moisissure_humidite', quantite: 4, date: jour('2026-12-15') })
    await lotsDe(B, variete, [10]).then((l) => enregistrerSortie(B, { lotId: l[0].id, type: 'perte', cause: 'moisissure_humidite', quantite: 5 }))

    const sansEntree = <T extends { type: string }>(l: T[]) => l.filter((m) => m.type !== 'entree')
    const tous = sansEntree(await listerMouvements(A, {}))
    expect(tous.map((m) => m.variation)).toEqual([-3, -2, -4, -1])
    expect(tous[0].lot.variete.nom).toBe(variete)
    expect(tous[0].lot).toHaveProperty('numeroLot')
    expect(sansEntree(await listerMouvements(A, { varieteId: autreVariete })).map((m) => m.variation)).toEqual([-4])
    expect((await listerMouvements(A, { lotId: l1.id, type: 'don' })).map((m) => m.variation)).toEqual([-2])
    expect(sansEntree(await listerMouvements(A, { du: jour('2026-12-11'), au: jour('2026-12-15') })).map((m) => m.variation)).toEqual([-4])
    expect(await listerMouvements(A, { limite: 2 })).toHaveLength(2)
  })

  it('la création d\'un lot écrit sa ligne « Entrée initiale » (aussi pour le lot « reprise »), clé entree:<id>', async () => {
    await prisma.userStockVariete.create({ data: { userId: A, varieteId: variete, stockNbGraines: 45, dateStock: jour('2026-02-10') } })
    const r = await creerLots(A, entete, [ligne(variete, 35)])
    if (!r.ok) throw new Error(r.error)
    const lots = [...r.reprises, ...r.lots]
    expect(lots).toHaveLength(2)
    const entrees = await prisma.mouvementSemences.findMany({ where: { userId: A, type: 'entree' }, orderBy: { variation: 'desc' } })
    expect(entrees.map((e) => [e.lotId, e.variation, e.resteApres, e.cle, e.date])).toEqual([
      [r.reprises[0].id, 45, 45, `entree:${r.reprises[0].id}`, jour('2026-02-10')],
      [r.lots[0].id, 35, 35, `entree:${r.lots[0].id}`, jour('2026-03-31')],
    ])
    expect(await total(A, variete)).toBe(80)
  })

  it('un lot qui n\'a que son entrée se supprime, et la ligne d\'entrée part avec lui', async () => {
    const [lot, autre] = await lotsDe(A, variete, [100, 50])
    expect((await supprimerLot(A, lot.id)).ok).toBe(true)
    expect(await prisma.mouvementSemences.count({ where: { lotId: lot.id } })).toBe(0)
    expect(await prisma.mouvementSemences.count({ where: { lotId: autre.id, type: 'entree' } })).toBe(1)
    expect(await total(A, variete)).toBe(50)
  })

  it('un lot avec un don reste refusé à la suppression ; sa quantité reste non modifiable à la main (400 sans autre mouvement, 409 avec)', async () => {
    const [sans, avec] = await lotsDe(A, variete, [100, 100])
    expect(await modifierLot(A, sans.id, { quantiteRestante: 5 })).toMatchObject({ ok: false, status: 400 })
    await enregistrerSortie(A, { lotId: avec.id, type: 'don', quantite: 10 })
    expect(await supprimerLot(A, avec.id)).toMatchObject({ ok: false, status: 409 })
    expect(await modifierLot(A, avec.id, { quantiteRestante: 5 })).toMatchObject({ ok: false, status: 409 })
    expect(await prisma.mouvementSemences.count({ where: { lotId: avec.id } })).toBe(2)
  })

  it('l\'entrée initiale ne s\'annule pas ; supprimer un lot qui a un mouvement garde l\'entrée et le mouvement, détachés', async () => {
    const [lot] = await lotsDe(A, variete, [100])
    const entree = await prisma.mouvementSemences.findFirstOrThrow({ where: { lotId: lot.id, type: 'entree' } })
    expect(await annulerMouvement(A, entree.id)).toEqual({
      ok: false,
      status: 409,
      error: "L'entrée d'un lot ne s'annule pas : supprimez le lot si c'est une erreur.",
    })
    await ajusterLot(A, { lotId: lot.id, cause: 'erreur_saisie', nouvelleQuantite: 0 })
    expect((await supprimerLot(A, lot.id)).ok).toBe(true)
    expect(await prisma.mouvementSemences.count({ where: { lotId: lot.id } })).toBe(0)
    expect(await prisma.mouvementSemences.count({ where: { userId: A, lotId: null, type: 'ajustement' } })).toBe(1)
    expect(await prisma.mouvementSemences.count({ where: { userId: A, lotId: null, type: 'entree' } })).toBe(1)
    expect(await prisma.mouvementSemences.count({ where: { userId: A } })).toBe(2)
  })

  it('le dernier mouvement annulable ignore l\'entrée : on annule la sortie, l\'entrée reste', async () => {
    const [lot] = await lotsDe(A, variete, [100])
    const sortie = await enregistrerSortie(A, { lotId: lot.id, type: 'perte', cause: 'moisissure_humidite', quantite: 10 })
    if (!sortie.ok) throw new Error('préparation')
    expect((await annulerMouvement(A, sortie.mouvement.id)).ok).toBe(true)
    expect(await prisma.mouvementSemences.count({ where: { lotId: lot.id, type: 'entree' } })).toBe(1)
  })

  it('la migration des entrées initiales est idempotente : des lots existants, rejouée deux fois, une seule ligne par lot', async () => {
    const sql = readFileSync(path.join(process.cwd(), 'prisma/migrations/20261221090000_entrees_initiales_lots/migration.sql'), 'utf8')
    const [l1, l2] = await lotsDe(A, variete, [100, 50])
    await enregistrerSortie(A, { lotId: l1.id, type: 'perte', cause: 'moisissure_humidite', quantite: 10 })
    // Lots d'avant la brique : leurs entrées n'existent pas encore.
    await prisma.mouvementSemences.deleteMany({ where: { lotId: l2.id } })
    await prisma.mouvementSemences.deleteMany({ where: { lotId: l1.id, type: 'entree' } })
    const instructions = decouperInstructions(sql)
    expect(instructions.length).toBeGreaterThanOrEqual(1)
    for (let passage = 0; passage < 2; passage++) {
      for (const instruction of instructions) await prisma.$executeRawUnsafe(instruction)
      const entrees = await prisma.mouvementSemences.findMany({ where: { userId: A, type: 'entree' }, orderBy: { variation: 'desc' } })
      expect(entrees.map((e) => [e.lotId, e.variation, e.resteApres, e.cle, e.date])).toEqual([
        [l1.id, 100, 100, `entree:${l1.id}`, jour('2026-03-31')],
        [l2.id, 50, 50, `entree:${l2.id}`, jour('2026-03-31')],
      ])
    }
    const lot1 = await prisma.lotSemences.findUniqueOrThrow({ where: { id: l1.id } })
    const entree1 = await prisma.mouvementSemences.findFirstOrThrow({ where: { lotId: l1.id, type: 'entree' } })
    expect(entree1.createdAt).toEqual(lot1.createdAt)
    expect(lot1.quantiteRestante).toBe(90)
    expect(await reels({ userId: A })).toBe(1)
  })

  it('la migration des causes reprend les mouvements « à l\'ancienne » : résultat attendu, identique au deuxième passage', async () => {
    const sql = readFileSync(path.join(process.cwd(), 'prisma/migrations/20261222090000_causes_mouvements_semences/migration.sql'), 'utf8')
    const r = await creerLots(A, entete, [{ ...ligne(variete, 500), numeroLot: 'MR-1' }])
    if (!r.ok) throw new Error(r.error)
    const [lot] = r.lots
    const ancien = (type: string, motif: string | null, notes: string | null, n: number) =>
      prisma.mouvementSemences.create({
        data: { userId: A, lotId: lot.id, varieteId: variete, date: jour('2026-12-01'), type, variation: -n, resteApres: 500 - n, motif, notes, cle: `ancien-${type}-${n}` },
      })
    const ids = {
      recomptage: (await ancien('ajustement', 'Recomptage', 'Compté deux fois', 1)).id,
      moisissure: (await ancien('ajustement', 'Perte ou moisissure', null, 2)).id,
      germination: (await ancien('ajustement', 'Germination ratée', null, 3)).id,
      erreur: (await ancien('ajustement', 'Erreur de saisie', null, 4)).id,
      autre: (await ancien('ajustement', 'Autre', 'Sachet percé', 5)).id,
      libre: (await ancien('ajustement', 'Vérifié au labo', null, 6)).id,
      perteLibre: (await ancien('perte', 'souris', null, 7)).id,
      perteVide: (await ancien('perte', null, null, 8)).id,
      don: (await ancien('don', 'Pour Paul', null, 9)).id,
      vente: (await ancien('vente', null, null, 10)).id,
    }
    // Avant la brique : ni cause ni numéro recopié.
    await prisma.mouvementSemences.updateMany({ where: { userId: A }, data: { cause: null, lotNumero: null } })
    const instructions = decouperInstructions(sql)
    expect(instructions.length).toBeGreaterThanOrEqual(10)
    const lire = async () => {
      const lignes = await prisma.mouvementSemences.findMany({ where: { userId: A }, orderBy: { variation: 'desc' } })
      return Object.fromEntries(lignes.map((m) => [m.id, [m.cause, m.motif, m.notes, m.lotNumero]]))
    }
    const attendu = {
      [ids.recomptage]: ['recomptage', null, 'Compté deux fois', 'MR-1'],
      [ids.moisissure]: ['moisissure_humidite', null, null, 'MR-1'],
      [ids.germination]: ['germination_ratee', null, null, 'MR-1'],
      [ids.erreur]: ['erreur_saisie', null, null, 'MR-1'],
      [ids.autre]: ['autre', null, 'Sachet percé', 'MR-1'],
      [ids.libre]: ['autre', 'Vérifié au labo', null, 'MR-1'],
      [ids.perteLibre]: ['autre', 'souris', null, 'MR-1'],
      [ids.perteVide]: ['autre', null, null, 'MR-1'],
      [ids.don]: [null, 'Pour Paul', null, 'MR-1'],
      [ids.vente]: [null, null, null, 'MR-1'],
    }
    let premier: unknown
    for (let passage = 0; passage < 2; passage++) {
      for (const instruction of instructions) await prisma.$executeRawUnsafe(instruction)
      const etat = await lire()
      expect(etat).toMatchObject(attendu)
      // L'entrée initiale n'a pas de cause ; son numéro est recopié.
      const entree = await prisma.mouvementSemences.findFirstOrThrow({ where: { lotId: lot.id, type: 'entree' } })
      expect([entree.cause, entree.lotNumero]).toEqual([null, 'MR-1'])
      if (passage === 0) premier = etat
      else expect(etat).toEqual(premier)
    }
  })

  it('suppression du compte : lots et mouvements partent avec lui', async () => {
    const C = `mvt-c-${suffixe}`
    await prisma.user.create({ data: { id: C, email: `${C}@example.invalid` } })
    const [lot] = await lotsDe(C, variete, [100])
    await enregistrerSortie(C, { lotId: lot.id, type: 'perte', cause: 'moisissure_humidite', quantite: 10 })
    await prisma.user.delete({ where: { id: C } })
    expect(await prisma.lotSemences.count({ where: { userId: C } })).toBe(0)
    expect(await prisma.mouvementSemences.count({ where: { userId: C } })).toBe(0)
  })

  it('la migration est idempotente : la rejouer ne change rien et ne casse rien', async () => {
    const sql = readFileSync(path.join(process.cwd(), 'prisma/migrations/20261220090000_mouvements_semences/migration.sql'), 'utf8')
    const [lot] = await lotsDe(A, variete, [100])
    await enregistrerSortie(A, { lotId: lot.id, type: 'perte', cause: 'moisissure_humidite', quantite: 10 })
    const instructions = decouperInstructions(sql)
    expect(instructions.length).toBeGreaterThanOrEqual(5)
    for (const instruction of instructions) {
      await prisma.$executeRawUnsafe(instruction)
    }
    expect(await reels({ userId: A })).toBe(1)
  })
})
