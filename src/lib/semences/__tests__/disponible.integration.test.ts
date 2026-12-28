/**
 * Graines à date dépassée, sur une base PostgreSQL JETABLE (`gleba_tests`),
 * jamais sur une base utilisateur. Suite ignorée sans base de test.
 */
import { randomUUID } from 'node:crypto'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'

import prisma from '@/lib/prisma'
import { computeStocksUnifies } from '@/lib/comptabilite/stocks-unifies'
import { detecterStocksVarietesBas } from '@/lib/notifications/detect'
import { fetchStocksPourDetection } from '@/lib/notifications/queries'
import { compterGrainesDepassees } from '../nb-lots'

const url = process.env.DATABASE_URL
const active = !!url && url === process.env.TEST_DATABASE_URL && new URL(url).pathname === '/gleba_tests'
const jour = (iso: string) => new Date(`${iso}T00:00:00.000Z`)

describe.skipIf(!active)('graines à date dépassée : PostgreSQL', () => {
  const suffixe = randomUUID().slice(0, 8)
  const A = `depasse-a-${suffixe}`
  const B = `depasse-b-${suffixe}`
  const especeId = `Espece-depasse-${suffixe}`
  const variete = `Var-depasse-${suffixe}`
  const sansLot = `Var-sans-lot-${suffixe}`
  const aujourdhui = new Date(2026, 11, 28, 12)

  beforeAll(async () => {
    await prisma.user.createMany({ data: [A, B].map((id) => ({ id, email: `${id}@example.invalid` })) })
    await prisma.espece.create({ data: { id: especeId, nom: 'Espèce fictive' } })
    for (const id of [variete, sansLot]) {
      await prisma.variete.create({ data: { id, nom: id, nomNormalise: id.toLowerCase(), especeId } })
    }
    const lot = (userId: string, quantiteRestante: number, dateLimite: Date | null) => ({
      userId, varieteId: variete, origine: 'achat', dateEntree: jour('2020-01-01'),
      quantiteInitiale: 100, quantiteRestante, dateLimite,
    })
    await prisma.lotSemences.createMany({
      data: [
        lot(A, 30, jour('2026-12-27')),
        lot(A, 10, jour('2020-06-01')),
        lot(A, 25, jour('2026-12-28')), // jour limite : encore disponible
        lot(A, 5, null),
        lot(B, 90, jour('2020-06-01')),
      ],
    })
    await prisma.userStockVariete.createMany({
      data: [
        { userId: A, varieteId: variete, stockNbGraines: 70, stockMinNbGraines: 40 },
        { userId: A, varieteId: sansLot, stockNbGraines: 70, stockMinNbGraines: 40 },
      ],
    })
  })

  afterAll(async () => {
    await prisma.user.deleteMany({ where: { id: { in: [A, B] } } })
    await prisma.variete.deleteMany({ where: { especeId } })
    await prisma.espece.deleteMany({ where: { id: especeId } })
    await prisma.$disconnect()
  })

  it('somme les restes dépassés du seul compte, sans les lots sans date', async () => {
    expect(await compterGrainesDepassees(A, undefined, aujourdhui)).toEqual(new Map([[variete, 40]]))
    expect(await compterGrainesDepassees(A, [sansLot], aujourdhui)).toEqual(new Map())
  })

  it('comptabilité : total inchangé, alerte sur le seul disponible', async () => {
    const { data } = await computeStocksUnifies(A, aujourdhui)
    const ligne = (id: string) => data.find((s) => s.id === `variete-nbgraines-${id}`)
    expect(ligne(variete)).toMatchObject({ stock: 70, grainesDepassees: 40, alerteBas: true })
    expect(ligne(sansLot)).toMatchObject({ stock: 70, grainesDepassees: 0, alerteBas: false })
  })

  it('notifications : seule la variété aux graines dépassées passe sous le seuil, rien n’est écrit', async () => {
    const { varietes } = await fetchStocksPourDetection(A, aujourdhui)
    expect(detecterStocksVarietesBas(varietes).map((s) => [s.quantite, s.seuilMin])).toEqual([[30, 40]])
    const stock = await prisma.userStockVariete.findUnique({ where: { userId_varieteId: { userId: A, varieteId: variete } } })
    expect(stock?.stockNbGraines).toBe(70)
  })
})
