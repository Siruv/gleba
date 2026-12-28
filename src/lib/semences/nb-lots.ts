/**
 * Nombre de lots (et de mouvements) de semences par variété, pour les écrans qui montrent le
 * nombre de graines : une variété avec lots affiche son total en lecture seule.
 *
 * UNE requête groupée par appel (jamais une par variété), limitée au compte.
 */
import prisma from '@/lib/prisma'
import { debutJourDateLimite } from './liste-lots'

/** Variété → nombre de lots du compte. Une variété absente de la Map n'a aucun lot. */
export async function compterLotsParVariete(
  userId: string,
  varieteIds?: readonly string[],
): Promise<Map<string, number>> {
  const lignes = await prisma.lotSemences.groupBy({
    by: ['varieteId'],
    where: { userId, ...(varieteIds ? { varieteId: { in: [...varieteIds] } } : {}) },
    _count: { _all: true },
  })
  return new Map(lignes.map((l) => [l.varieteId, l._count._all]))
}

/**
 * Variété → nombre de mouvements de semences du compte (entrées initiales comprises),
 * lots supprimés compris : une variété sans lot peut garder son historique.
 * UNE requête groupée par appel, jamais une par variété.
 */
export async function compterMouvementsParVariete(
  userId: string,
  varieteIds?: readonly string[],
): Promise<Map<string, number>> {
  const lignes = await prisma.mouvementSemences.groupBy({
    by: ['varieteId'],
    where: { userId, ...(varieteIds ? { varieteId: { in: [...varieteIds] } } : {}) },
    _count: { _all: true },
  })
  return new Map(lignes.map((l) => [l.varieteId, l._count._all]))
}

/**
 * Variété → graines restantes des lots à date limite dépassée (même jour limite
 * que le badge). Un lot sans date n'est jamais dépassé. UNE requête groupée.
 */
export async function compterGrainesDepassees(
  userId: string,
  varieteIds?: readonly string[],
  aujourdhui: Date = new Date(),
): Promise<Map<string, number>> {
  const lignes = await prisma.lotSemences.groupBy({
    by: ['varieteId'],
    where: {
      userId,
      ...(varieteIds ? { varieteId: { in: [...varieteIds] } } : {}),
      quantiteRestante: { gt: 0 },
      dateLimite: { lt: debutJourDateLimite(aujourdhui) },
    },
    _sum: { quantiteRestante: true },
  })
  return new Map(lignes.map((l) => [l.varieteId, l._sum.quantiteRestante ?? 0]))
}
