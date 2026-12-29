/**
 * Journal de semences, brique A : lots d'entrée.
 *
 * Un lot se compte en graines, à l'unité (`lots.ts`). Le nombre de graines
 * affiché d'une variété (`UserStockVariete.stockNbGraines`) est la SOMME des
 * restes de ses lots dès qu'elle en a un : `synchroniserStockVariete` est la
 * seule fonction qui l'écrit dans ce cas, dans la même transaction que le lot.
 * Un nombre saisi à la main AVANT le premier lot n'est jamais perdu : `creerLots`
 * le reprend d'abord dans un lot d'origine `reprise`, comme la migration.
 * Le poids mesuré (`stockGraines`) n'est jamais touché par les lots.
 *
 * Chaque lot reçoit à sa création un mouvement `entree` (`type-entree.ts`) qui
 * n'est pas un historique : seuls les autres mouvements comptent.
 *
 * La quantité d'un lot ne se modifie pas ici : elle se corrige par des
 * mouvements (`mouvements.ts`, brique B). Aucune écriture comptable : le lot garde fournisseur, date,
 * référence et prix total, rien de plus.
 */
import type { Prisma, PrismaClient } from '@prisma/client'
import prisma from '@/lib/prisma'
import { visibiliteReferentiel } from '@/lib/referentiel-communaute'
import { ecrireStockVariete } from '@/lib/stocks/stock-variete'
import { REPERE_LOT_REPRISE } from './historique'
import { messageLotAvecHistoriqueEtReste } from './liste-lots'
import { cleEntree, HORS_ENTREE, TYPE_ENTREE } from './type-entree'
import {
  calculerDateLimite,
  normaliserLigneLot,
  ORIGINES_LOT,
  sommeRestes,
  type OrigineLot,
  type UniteSaisieLot,
} from './lots'

type Db = PrismaClient | Prisma.TransactionClient

export interface EnteteLots {
  origine: OrigineLot
  fournisseurId?: string | null
  dateEntree: Date
  reference?: string | null
}

export interface LigneLotEntree {
  varieteId: string
  quantite: number
  unite: UniteSaisieLot
  numeroLot?: string | null
  viabiliteMois?: number | null
  bio?: boolean
  nonTraite?: boolean
  enrobe?: boolean
  traitement?: string | null
  notes?: string | null
  prixTotal?: number | null
}

export interface FiltresLots {
  varieteId?: string
  fournisseurId?: string
  especeId?: string
  recherche?: string
  /** Vrai : inclut les lots épuisés (reste à 0). Faux ou absent : ils sont masqués. */
  epuises?: boolean
}

export interface ModificationLot {
  fournisseurId?: string | null
  numeroLot?: string | null
  reference?: string | null
  dateEntree?: Date
  viabiliteMois?: number | null
  bio?: boolean
  nonTraite?: boolean
  enrobe?: boolean
  traitement?: string | null
  notes?: string | null
  prixTotal?: number | null
  /** Jamais modifiables ici : présents pour être refusés (400, ou 409 si le lot a des mouvements). */
  quantiteInitiale?: number
  quantiteRestante?: number
}

export interface SynchroStock {
  varieteId: string
  stockNbGraines: number | null
  nbLots: number
  /** Vrai quand la variété n'a plus aucun lot : le nombre a alors été remis à zéro. */
  sansLot: boolean
  message: string | null
}

export type ResultatJournal<T> = ({ ok: true } & T) | { ok: false; status: number; error: string }

export { messageLotAvecHistoriqueEtReste }

export const MESSAGE_QUANTITE_LOT_AVEC_MOUVEMENTS =
  "Ce lot a des mouvements : sa quantité ne se change plus ici, ajustez le stock ou annulez ses mouvements."

export const MESSAGE_QUANTITE_LOT_FIGEE =
  "La quantité d'un lot ne se modifie pas ici : elle se corrige par un ajustement du stock."

export const MESSAGE_PLUS_AUCUN_LOT =
  "Plus aucun lot pour cette variété : le nombre de graines est remis à zéro et peut de nouveau être saisi à la main."

const LIMITE_LISTE = 500

const SELECT_VARIETE_LOT = { id: true, nom: true, especeId: true, nbGrainesG: true } as const
const INCLUDE_LOT = {
  variete: { select: SELECT_VARIETE_LOT },
  fournisseur: { select: { id: true } },
} as const

/** Échec métier levé dans une transaction pour l'annuler, rendu tel quel à l'appelant. */
export class ErreurJournal extends Error {
  constructor(readonly status: number, message: string) {
    super(message)
  }
}

export const echec = (e: ErreurJournal) => ({ ok: false as const, status: e.status, error: e.message })

/** Texte vide ou absent → null. */
function versNull(valeur: string | null | undefined): string | null {
  const texte = valeur?.trim()
  return texte ? texte : null
}

/** Minuit UTC du jour : les dates d'un lot sont des jours sans heure. */
export function jourUtc(date: Date): Date {
  return new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()))
}

async function verifierFournisseur(db: Db, fournisseurId: string | null) {
  if (!fournisseurId) return
  const trouve = await db.fournisseur.findUnique({ where: { id: fournisseurId }, select: { id: true } })
  if (!trouve) throw new ErreurJournal(404, 'Fournisseur introuvable.')
}

/**
 * Recalcule `stockNbGraines` de la variété (somme des restes de ses lots) et
 * l'écrit dans `UserStockVariete` avec les mêmes écritures et le même scoping
 * que `enregistrerStockVariete`, sans la règle des lots (c'est elle qui l'écrit).
 *
 * Quand le dernier lot a disparu, le nombre est remis à zéro (ligne de stock
 * créée si elle n'existe pas) : afficher l'ancien total serait faux. Le retour
 * porte `sansLot` et un message, et le nombre redevient saisissable à la main.
 */
export async function synchroniserStockVariete(
  tx: Db,
  userId: string,
  varieteId: string,
): Promise<SynchroStock> {
  const lots = await tx.lotSemences.findMany({
    where: { userId, varieteId },
    select: { quantiteRestante: true },
  })
  if (lots.length === 0) {
    const ligne = await ecrireStockVariete(tx, userId, varieteId, { stockNbGraines: 0 })
    return {
      varieteId,
      stockNbGraines: ligne?.stockNbGraines ?? 0,
      nbLots: 0,
      sansLot: true,
      message: MESSAGE_PLUS_AUCUN_LOT,
    }
  }
  const total = sommeRestes(lots)
  const ligne = await ecrireStockVariete(tx, userId, varieteId, { stockNbGraines: total })
  return { varieteId, stockNbGraines: ligne?.stockNbGraines ?? total, nbLots: lots.length, sansLot: false, message: null }
}

/** Après une restauration : le total du fichier ne vaut pas, seule la somme des lots compte. */
export async function resynchroniserStocksDesLots(tx: Db, userId: string): Promise<void> {
  const lots = await tx.lotSemences.findMany({ where: { userId }, select: { varieteId: true, quantiteRestante: true } })
  if (lots.length === 0) return
  const stocks = await tx.userStockVariete.findMany({ where: { userId }, select: { varieteId: true, stockNbGraines: true } })
  const ecrits = new Map(stocks.map((s) => [s.varieteId, s.stockNbGraines]))
  for (const varieteId of new Set(lots.map((l) => l.varieteId))) {
    // Un total déjà juste n'est pas réécrit : sa date de comptage resterait fausse.
    if (ecrits.get(varieteId) === sommeRestes(lots.filter((l) => l.varieteId === varieteId))) continue
    await synchroniserStockVariete(tx, userId, varieteId)
  }
}

/**
 * Crée les lots d'une saisie groupée en UNE transaction : toutes les lignes sont
 * contrôlées avant la première écriture, et une panne d'écriture annule tout.
 * Le stock de chaque variété touchée est synchronisé dans la même transaction.
 *
 * Une variété sans lot dont le nombre de graines saisi à la main est positif
 * reçoit d'abord un lot `reprise` (ce nombre, daté de `dateStock` ou du jour),
 * pour que le total devienne ancien stock + nouveaux lots. Ces lots sont rendus
 * dans `reprises`.
 */
export async function creerLots(userId: string, entete: EnteteLots, lignes: LigneLotEntree[]) {
  type Cree = Awaited<ReturnType<typeof prisma.lotSemences.create>>
  if (!ORIGINES_LOT.includes(entete.origine) || entete.origine === 'reprise') {
    return echec(new ErreurJournal(400, "Choisissez l'origine des semences : achat, production, échange ou don reçu."))
  }
  if (lignes.length === 0) return echec(new ErreurJournal(400, 'Ajoutez au moins une ligne.'))
  try {
    return await prisma.$transaction(async (tx): Promise<ResultatJournal<{ lots: Cree[]; reprises: Cree[]; stocks: SynchroStock[] }>> => {
      const fournisseurId = versNull(entete.fournisseurId)
      await verifierFournisseur(tx, fournisseurId)

      const ids = [...new Set(lignes.map((l) => l.varieteId))]
      const varietes = await tx.variete.findMany({
        where: { id: { in: ids }, AND: [visibiliteReferentiel(userId)] },
        select: { id: true, nbGrainesG: true },
      })
      const parId = new Map(varietes.map((v) => [v.id, v]))

      const dateEntree = jourUtc(entete.dateEntree)
      const prefixe = (i: number) => (lignes.length > 1 ? `Ligne ${i + 1} : ` : '')
      const preparees = lignes.map((ligne, i) => {
        const variete = parId.get(ligne.varieteId)
        if (!variete) throw new ErreurJournal(404, `${prefixe(i)}Variété introuvable.`)
        const quantite = normaliserLigneLot({ quantite: ligne.quantite, unite: ligne.unite }, variete)
        if (!quantite.ok) throw new ErreurJournal(400, `${prefixe(i)}${quantite.error}`)
        return { ligne, quantite: quantite.quantite }
      })

      const reprises: Cree[] = []
      for (const varieteId of ids) {
        if ((await tx.lotSemences.count({ where: { userId, varieteId } })) > 0) continue
        const ligneStock = await tx.userStockVariete.findUnique({ where: { userId_varieteId: { userId, varieteId } } })
        const saisi = ligneStock?.stockNbGraines ?? 0
        if (saisi <= 0) continue
        reprises.push(
          await tx.lotSemences.create({
            data: {
              userId,
              varieteId,
              origine: 'reprise',
              dateEntree: jourUtc(ligneStock?.dateStock ?? new Date()),
              quantiteInitiale: saisi,
              quantiteRestante: saisi,
              notes: 'Reprise du stock saisi avant les lots.',
            },
            include: INCLUDE_LOT,
          }),
        )
      }

      const lots: Cree[] = []
      for (const { ligne, quantite } of preparees) {
        lots.push(
          await tx.lotSemences.create({
            data: {
              userId,
              varieteId: ligne.varieteId,
              fournisseurId,
              origine: entete.origine,
              numeroLot: versNull(ligne.numeroLot),
              reference: versNull(entete.reference),
              dateEntree,
              quantiteInitiale: quantite,
              quantiteRestante: quantite,
              prixTotal: ligne.prixTotal ?? null,
              viabiliteMois: ligne.viabiliteMois ?? null,
              dateLimite: calculerDateLimite(dateEntree, ligne.viabiliteMois),
              bio: ligne.bio ?? false,
              nonTraite: ligne.nonTraite ?? false,
              enrobe: ligne.enrobe ?? false,
              traitement: versNull(ligne.traitement),
              notes: versNull(ligne.notes),
            },
            include: INCLUDE_LOT,
          }),
        )
      }
      // Une ligne d'entrée par lot (reprises comprises), dans la même transaction ; la clé la rend idempotente.
      await tx.mouvementSemences.createMany({
        data: [...reprises, ...lots].map((lot) => ({
          userId,
          lotId: lot.id,
          lotNumero: lot.numeroLot,
          varieteId: lot.varieteId,
          date: lot.dateEntree,
          type: TYPE_ENTREE,
          variation: lot.quantiteInitiale,
          resteApres: lot.quantiteInitiale,
          cle: cleEntree(lot.id),
        })),
        skipDuplicates: true,
      })
      const stocks: SynchroStock[] = []
      for (const varieteId of ids) stocks.push(await synchroniserStockVariete(tx, userId, varieteId))
      return { ok: true, lots, reprises, stocks }
    })
  } catch (e) {
    if (e instanceof ErreurJournal) return echec(e)
    throw e
  }
}

/**
 * Lots de l'utilisateur, les plus récents d'abord, filtrés. Les lots épuisés
 * (reste à 0) sont masqués sauf `epuises` : `epuisesMasques` en donne alors le
 * nombre, avec les mêmes autres filtres. Chaque lot porte `nbMouvements`, lu
 * dans la même requête (aucun comptage par lot).
 */
export async function listerLots(userId: string, filtres: FiltresLots) {
  const recherche = filtres.recherche?.trim()
  const commun: Prisma.LotSemencesWhereInput = {
    userId,
    ...(filtres.varieteId ? { varieteId: filtres.varieteId } : {}),
    ...(filtres.fournisseurId ? { fournisseurId: filtres.fournisseurId } : {}),
    ...(filtres.especeId ? { variete: { especeId: filtres.especeId } } : {}),
    ...(recherche
      ? {
          OR: [
            { numeroLot: { contains: recherche, mode: 'insensitive' } },
            { reference: { contains: recherche, mode: 'insensitive' } },
            { notes: { contains: recherche, mode: 'insensitive' } },
            { fournisseurId: { contains: recherche, mode: 'insensitive' } },
            { variete: { nom: { contains: recherche, mode: 'insensitive' } } },
            { variete: { especeId: { contains: recherche, mode: 'insensitive' } } },
          ],
        }
      : {}),
  }
  const epuises = filtres.epuises === true
  const [trouves, epuisesMasques] = await Promise.all([
    prisma.lotSemences.findMany({
      where: epuises ? commun : { ...commun, quantiteRestante: { gt: 0 } },
      include: { ...INCLUDE_LOT, _count: { select: { mouvements: { where: HORS_ENTREE } } } },
      orderBy: [{ dateEntree: 'desc' }, { createdAt: 'desc' }],
      take: LIMITE_LISTE,
    }),
    epuises ? Promise.resolve(0) : prisma.lotSemences.count({ where: { ...commun, quantiteRestante: 0 } }),
  ])
  const lots = trouves.map(({ _count, ...lot }) => ({ ...lot, nbMouvements: _count.mouvements }))
  return { lots, epuisesMasques }
}

/** Un lot de l'utilisateur, ou `null` (un lot d'un autre compte est inexistant). */
export async function lireLot(userId: string, id: string) {
  return prisma.lotSemences.findFirst({ where: { id, userId }, include: INCLUDE_LOT })
}

/**
 * Modifie les métadonnées d'un lot. La quantité n'est jamais modifiée ici : une
 * quantité (initiale ou restante) différente de celle du lot est refusée, en 409
 * si le lot a des mouvements, en 400 sinon. La date limite est recalculée quand
 * la date d'entrée ou la viabilité change.
 */
export async function modifierLot(userId: string, id: string, modif: ModificationLot) {
  try {
    return await prisma.$transaction(async (tx): Promise<ResultatJournal<{ lot: Awaited<ReturnType<typeof lireLot>> }>> => {
      const existant = await tx.lotSemences.findFirst({ where: { id, userId } })
      if (!existant) throw new ErreurJournal(404, 'Lot introuvable.')
      const changeQuantite =
        (modif.quantiteInitiale !== undefined && modif.quantiteInitiale !== existant.quantiteInitiale) ||
        (modif.quantiteRestante !== undefined && modif.quantiteRestante !== existant.quantiteRestante)
      if (changeQuantite) {
        const nbMouvements = await tx.mouvementSemences.count({ where: { lotId: id, ...HORS_ENTREE } })
        throw new ErreurJournal(nbMouvements > 0 ? 409 : 400, nbMouvements > 0 ? MESSAGE_QUANTITE_LOT_AVEC_MOUVEMENTS : MESSAGE_QUANTITE_LOT_FIGEE)
      }
      const data: Prisma.LotSemencesUncheckedUpdateInput = {}
      if (modif.fournisseurId !== undefined) {
        const fournisseurId = versNull(modif.fournisseurId)
        await verifierFournisseur(tx, fournisseurId)
        data.fournisseurId = fournisseurId
      }
      if (modif.numeroLot !== undefined) data.numeroLot = versNull(modif.numeroLot)
      if (modif.reference !== undefined) data.reference = versNull(modif.reference)
      if (modif.traitement !== undefined) data.traitement = versNull(modif.traitement)
      if (modif.notes !== undefined) data.notes = versNull(modif.notes)
      if (modif.prixTotal !== undefined) data.prixTotal = modif.prixTotal
      if (modif.bio !== undefined) data.bio = modif.bio
      if (modif.nonTraite !== undefined) data.nonTraite = modif.nonTraite
      if (modif.enrobe !== undefined) data.enrobe = modif.enrobe
      if (modif.dateEntree !== undefined || modif.viabiliteMois !== undefined) {
        const dateEntree = modif.dateEntree ? jourUtc(modif.dateEntree) : existant.dateEntree
        const viabiliteMois = modif.viabiliteMois !== undefined ? modif.viabiliteMois : existant.viabiliteMois
        if (modif.dateEntree !== undefined) data.dateEntree = dateEntree
        if (modif.viabiliteMois !== undefined) data.viabiliteMois = viabiliteMois
        data.dateLimite = calculerDateLimite(dateEntree, viabiliteMois)
      }
      const lot = await tx.lotSemences.update({ where: { id }, data, include: INCLUDE_LOT })
      return { ok: true, lot }
    })
  } catch (e) {
    if (e instanceof ErreurJournal) return echec(e)
    throw e
  }
}

/**
 * Supprime un lot et resynchronise le stock de sa variété dans la même transaction.
 * Sans mouvement hors entrée, le lot se supprime toujours, même avec des graines :
 * sa ligne d'entrée part avec lui (il n'a jamais vraiment existé). Avec des mouvements,
 * il faut qu'il soit épuisé (409 sinon) ; ses mouvements, ENTRÉE INITIALE COMPRISE,
 * sont CONSERVÉS : la clé étrangère les détache (`lot_id` NULL, SET NULL) et ils gardent
 * le numéro du lot, recopié ici à sa valeur du moment.
 */
export async function supprimerLot(userId: string, id: string) {
  try {
    return await prisma.$transaction(async (tx): Promise<ResultatJournal<{ stock: SynchroStock }>> => {
      const existant = await tx.lotSemences.findFirst({ where: { id, userId } })
      if (!existant) throw new ErreurJournal(404, 'Lot introuvable.')
      // L'entrée initiale n'est pas un historique : seuls les autres mouvements comptent.
      const nbMouvements = await tx.mouvementSemences.count({ where: { lotId: id, ...HORS_ENTREE } })
      if (nbMouvements > 0 && existant.quantiteRestante > 0) {
        throw new ErreurJournal(409, messageLotAvecHistoriqueEtReste(existant.quantiteRestante))
      }
      if (nbMouvements > 0) {
        // Entrée initiale comprise : elle garde l'origine des graines qui explique le reste affiché.
        // Un lot de reprise n'a pas de numéro : le repère « Reprise » le remplace, pour que l'historique le nomme.
        const repere = existant.numeroLot?.trim() ? existant.numeroLot : existant.origine === 'reprise' ? REPERE_LOT_REPRISE : existant.numeroLot
        await tx.mouvementSemences.updateMany({ where: { lotId: id }, data: { lotNumero: repere } })
      } else {
        // « Lot créé par erreur » : jamais de vrai mouvement, l'entrée part avec le lot.
        await tx.mouvementSemences.deleteMany({ where: { lotId: id, type: TYPE_ENTREE } })
      }
      await tx.lotSemences.delete({ where: { id } })
      const stock = await synchroniserStockVariete(tx, userId, existant.varieteId)
      return { ok: true, stock }
    })
  } catch (e) {
    if (e instanceof ErreurJournal) return echec(e)
    throw e
  }
}
