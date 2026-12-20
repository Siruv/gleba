/**
 * Journal de semences, brique B : mouvements de stock d'un lot.
 *
 * Le reste d'un lot (`quantiteRestante`) n'est écrit que par
 * `appliquerVariation`, dans la MÊME transaction que le mouvement et que la
 * resynchronisation du stock de la variété (`synchroniserStockVariete`). Un
 * mouvement garde sa variation (signée) et le reste du lot après lui : l'historique
 * se lit sans recalcul. Une sortie ne rend jamais le reste négatif : elle est
 * refusée (409), jamais ramenée à zéro en silence.
 *
 * `TYPES_MOUVEMENT` est une liste de texte : le type `semis` s'y ajoutera à la
 * brique C. Aucune écriture comptable.
 */
import type { Prisma } from '@prisma/client'
import prisma from '@/lib/prisma'
import {
  echec,
  ErreurJournal,
  jourUtc,
  synchroniserStockVariete,
  type ResultatJournal,
  type SynchroStock,
} from './journal'
import { verifierCause } from './causes'
import { sommeRestes } from './lots'
import { HORS_ENTREE, MESSAGE_ENTREE_NON_ANNULABLE, TYPE_ENTREE } from './type-entree'

export const TYPES_SORTIE = ['perte', 'don', 'vente', 'echange'] as const
export const TYPES_MOUVEMENT = [...TYPES_SORTIE, 'ajustement'] as const
export type TypeSortie = (typeof TYPES_SORTIE)[number]
export type TypeMouvement = (typeof TYPES_MOUVEMENT)[number] | (string & {})

export const LIMITE_MOUVEMENTS_DEFAUT = 200
export const LIMITE_MOUVEMENTS_MAX = 500

export const MESSAGE_QUANTITE_SORTIE = 'La quantité doit être un nombre entier supérieur à zéro.'
export const MESSAGE_NOUVELLE_QUANTITE = 'La nouvelle quantité doit être un nombre entier, zéro ou plus.'
export const MESSAGE_PAS_LE_DERNIER =
  "Ce mouvement n'est pas le dernier de son lot : annulez d'abord les mouvements plus récents."
export const MESSAGE_MOUVEMENT_DETACHE = "Ce mouvement appartient à un lot supprimé : il ne s'annule pas."
export const MESSAGE_LOT_MODIFIE = "Le lot vient d'être modifié : rechargez et recommencez."

type Db = Prisma.TransactionClient

interface ChampsCommuns {
  lotId: string
  date?: Date
  /** Code de `causes.ts` : obligatoire pour une perte et un ajustement, refusé pour les autres types. */
  cause?: string | null
  /** Complément libre : précision d'une cause, ou « à qui, pourquoi ? ». */
  motif?: string | null
  notes?: string | null
  cle?: string | null
}

export interface SortieSaisie extends ChampsCommuns {
  type: TypeSortie
  quantite: number
}

export interface AjustementSaisie extends ChampsCommuns {
  nouvelleQuantite: number
}

export interface FiltresMouvements {
  varieteId?: string
  lotId?: string
  type?: string
  cause?: string
  du?: Date
  au?: Date
  limite?: number
}

type Mouvement = Awaited<ReturnType<Db['mouvementSemences']['create']>>
type Lot = NonNullable<Awaited<ReturnType<Db['lotSemences']['findFirst']>>>

export interface EcritureMouvement {
  mouvement: Mouvement
  /** Le lot, avec son reste après le mouvement. */
  lot: Lot
  /** Nouveau total de la variété (somme des restes de ses lots). */
  stock: SynchroStock
  /** Vrai quand la clé existait déjà : rien n'a été écrit, c'est le mouvement d'origine. */
  dejaEnregistre: boolean
}

const texte = (valeur: string | null | undefined) => valeur?.trim() || null

function messageReste(reste: number): string {
  if (reste <= 0) return 'Il ne reste aucune graine dans ce lot.'
  if (reste === 1) return "Il ne reste qu'une graine dans ce lot."
  return `Il ne reste que ${reste} graines dans ce lot.`
}

async function lireLotDe(tx: Db, userId: string, lotId: string): Promise<Lot> {
  const lot = await tx.lotSemences.findFirst({ where: { id: lotId, userId } })
  if (!lot) throw new ErreurJournal(404, 'Lot introuvable.')
  return lot
}

/**
 * LA fonction d'écriture du reste d'un lot : met à jour `quantiteRestante`
 * (seulement si le lot n'a pas bougé depuis sa lecture), écrit le mouvement avec
 * son reste après, puis resynchronise le stock de la variété. À appeler dans une
 * transaction.
 */
async function appliquerVariation(
  tx: Db,
  userId: string,
  lot: Lot,
  mouvement: { type: TypeMouvement; variation: number } & Pick<ChampsCommuns, 'date' | 'cause' | 'motif' | 'notes' | 'cle'>,
): Promise<EcritureMouvement> {
  const resteApres = lot.quantiteRestante + mouvement.variation
  if (resteApres < 0) throw new ErreurJournal(409, messageReste(lot.quantiteRestante))
  const maj = await tx.lotSemences.updateMany({
    where: { id: lot.id, userId, quantiteRestante: lot.quantiteRestante },
    data: { quantiteRestante: resteApres },
  })
  if (maj.count !== 1) throw new ErreurJournal(409, MESSAGE_LOT_MODIFIE)
  const cree = await tx.mouvementSemences.create({
    data: {
      userId,
      lotId: lot.id,
      lotNumero: lot.numeroLot,
      varieteId: lot.varieteId,
      date: jourUtc(mouvement.date ?? new Date()),
      type: mouvement.type,
      variation: mouvement.variation,
      resteApres,
      cause: texte(mouvement.cause),
      motif: texte(mouvement.motif),
      notes: texte(mouvement.notes),
      cle: texte(mouvement.cle),
    },
  })
  const stock = await synchroniserStockVariete(tx, userId, lot.varieteId)
  return { mouvement: cree, lot: { ...lot, quantiteRestante: resteApres }, stock, dejaEnregistre: false }
}

/** Mouvement déjà enregistré sous cette clé : rendu tel quel, avec l'état courant du lot et de la variété, sans écriture. */
async function mouvementDeLaCle(db: Db | typeof prisma, userId: string, cle: string): Promise<EcritureMouvement | null> {
  const existant = await db.mouvementSemences.findUnique({ where: { userId_cle: { userId, cle } } })
  if (!existant?.lotId) return null
  const lot = await db.lotSemences.findFirst({ where: { id: existant.lotId, userId } })
  if (!lot) return null
  const lots = await db.lotSemences.findMany({ where: { userId, varieteId: lot.varieteId }, select: { quantiteRestante: true } })
  const stock: SynchroStock = {
    varieteId: lot.varieteId,
    stockNbGraines: sommeRestes(lots),
    nbLots: lots.length,
    sansLot: false,
    message: null,
  }
  return { mouvement: existant, lot, stock, dejaEnregistre: true }
}

const estCollisionDeCle = (e: unknown) => (e as { code?: string } | null)?.code === 'P2002'

/**
 * Exécute une écriture de mouvement en transaction avec l'idempotence : une clé
 * déjà connue rend le mouvement d'origine sans rien écrire, y compris quand deux
 * requêtes portant la même clé se croisent (perdante rejouée en lecture).
 */
async function ecrire(
  userId: string,
  cle: string | null | undefined,
  operation: (tx: Db) => Promise<EcritureMouvement>,
): Promise<ResultatJournal<EcritureMouvement>> {
  const cleTexte = texte(cle)
  try {
    return await prisma.$transaction(async (tx): Promise<ResultatJournal<EcritureMouvement>> => {
      if (cleTexte) {
        const rejeu = await mouvementDeLaCle(tx, userId, cleTexte)
        if (rejeu) return { ok: true, ...rejeu }
      }
      return { ok: true, ...(await operation(tx)) }
    })
  } catch (e) {
    // Deux requêtes de même clé qui se croisent : la perdante échoue sur le lot
    // (409, reste déjà changé) ou sur l'unicité de la clé ; la clé est alors
    // committée par l'autre, dont le mouvement est la réponse.
    if (cleTexte && (e instanceof ErreurJournal ? e.status === 409 : estCollisionDeCle(e))) {
      const rejeu = await mouvementDeLaCle(prisma, userId, cleTexte)
      if (rejeu) return { ok: true, ...rejeu }
    }
    if (e instanceof ErreurJournal) return echec(e)
    throw e
  }
}

/** Sortie de graines d'un lot : perte (avec cause), don, vente ou échange (sans cause). Refusée (409) au-delà du reste. */
export function enregistrerSortie(userId: string, saisie: SortieSaisie) {
  return ecrire(userId, saisie.cle, async (tx) => {
    if (!(TYPES_SORTIE as readonly string[]).includes(saisie.type)) {
      throw new ErreurJournal(400, 'Choisissez le type de sortie : perte, don, vente ou échange.')
    }
    const refusCause = verifierCause(saisie.type, saisie.cause)
    if (refusCause) throw new ErreurJournal(400, refusCause)
    if (!Number.isInteger(saisie.quantite) || saisie.quantite <= 0) throw new ErreurJournal(400, MESSAGE_QUANTITE_SORTIE)
    const lot = await lireLotDe(tx, userId, saisie.lotId)
    if (saisie.quantite > lot.quantiteRestante) throw new ErreurJournal(409, messageReste(lot.quantiteRestante))
    return appliquerVariation(tx, userId, lot, { ...saisie, variation: -saisie.quantite })
  })
}

/** Recomptage : le reste devient `nouvelleQuantite`, la variation est la différence. Refusé (400) si elle est nulle ou sans cause valide. */
export function ajusterLot(userId: string, saisie: AjustementSaisie) {
  return ecrire(userId, saisie.cle, async (tx) => {
    const refusCause = verifierCause('ajustement', saisie.cause)
    if (refusCause) throw new ErreurJournal(400, refusCause)
    if (!Number.isInteger(saisie.nouvelleQuantite) || saisie.nouvelleQuantite < 0) {
      throw new ErreurJournal(400, MESSAGE_NOUVELLE_QUANTITE)
    }
    const lot = await lireLotDe(tx, userId, saisie.lotId)
    const variation = saisie.nouvelleQuantite - lot.quantiteRestante
    if (variation === 0) {
      throw new ErreurJournal(400, `Le lot contient déjà ${lot.quantiteRestante} graines : il n'y a rien à ajuster.`)
    }
    return appliquerVariation(tx, userId, lot, { ...saisie, type: 'ajustement', variation })
  })
}

/**
 * Annule un mouvement : le supprime et restitue sa variation au lot. Seul le
 * DERNIER mouvement du lot (par création) peut être annulé, sinon 409. L'entrée
 * initiale ne s'annule pas et n'est jamais « le dernier » : on supprime le lot.
 */
export async function annulerMouvement(userId: string, id: string) {
  try {
    return await prisma.$transaction(async (tx): Promise<ResultatJournal<{ lot: Lot; stock: SynchroStock }>> => {
      const mouvement = await tx.mouvementSemences.findFirst({ where: { id, userId } })
      if (!mouvement) throw new ErreurJournal(404, 'Mouvement introuvable.')
      if (mouvement.type === TYPE_ENTREE) throw new ErreurJournal(409, MESSAGE_ENTREE_NON_ANNULABLE)
      if (mouvement.lotId === null) throw new ErreurJournal(409, MESSAGE_MOUVEMENT_DETACHE)
      const dernier = await tx.mouvementSemences.findFirst({
        where: { lotId: mouvement.lotId, ...HORS_ENTREE },
        orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
        select: { id: true },
      })
      if (dernier?.id !== mouvement.id) throw new ErreurJournal(409, MESSAGE_PAS_LE_DERNIER)
      const lot = await lireLotDe(tx, userId, mouvement.lotId)
      const resteApres = lot.quantiteRestante - mouvement.variation
      if (resteApres < 0) throw new ErreurJournal(409, MESSAGE_LOT_MODIFIE)
      const maj = await tx.lotSemences.updateMany({
        where: { id: lot.id, userId, quantiteRestante: lot.quantiteRestante },
        data: { quantiteRestante: resteApres },
      })
      if (maj.count !== 1) throw new ErreurJournal(409, MESSAGE_LOT_MODIFIE)
      await tx.mouvementSemences.delete({ where: { id: mouvement.id } })
      const stock = await synchroniserStockVariete(tx, userId, lot.varieteId)
      return { ok: true, lot: { ...lot, quantiteRestante: resteApres }, stock }
    })
  } catch (e) {
    if (e instanceof ErreurJournal) return echec(e)
    throw e
  }
}

/**
 * Historique de l'utilisateur, le plus récent d'abord, avec le nom de variété et le numéro de lot.
 * Les mouvements dont le lot a été supprimé (`lotId` NULL, `lot` NULL) sont rendus aussi.
 */
export async function listerMouvements(userId: string, filtres: FiltresMouvements) {
  const limite = Math.min(Math.max(Math.trunc(filtres.limite ?? LIMITE_MOUVEMENTS_DEFAUT) || 1, 1), LIMITE_MOUVEMENTS_MAX)
  const where: Prisma.MouvementSemencesWhereInput = {
    userId,
    ...(filtres.varieteId ? { varieteId: filtres.varieteId } : {}),
    ...(filtres.lotId ? { lotId: filtres.lotId } : {}),
    ...(filtres.type ? { type: filtres.type } : {}),
    ...(filtres.cause ? { cause: filtres.cause } : {}),
    ...(filtres.du || filtres.au
      ? { date: { ...(filtres.du ? { gte: jourUtc(filtres.du) } : {}), ...(filtres.au ? { lte: jourUtc(filtres.au) } : {}) } }
      : {}),
  }
  return prisma.mouvementSemences.findMany({
    where,
    include: { lot: { select: { id: true, numeroLot: true, reference: true, variete: { select: { id: true, nom: true } } } } },
    orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
    take: limite,
  })
}
