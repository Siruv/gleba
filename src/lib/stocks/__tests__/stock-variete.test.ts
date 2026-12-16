/**
 * Ticket cmv29j6q7 — le stock d'une variété est celui de l'utilisateur, jamais
 * une colonne de la variété partagée par tous les comptes.
 */
import { describe, expect, it, vi } from 'vitest'
import {
  enregistrerStockVariete,
  ecrireStockVariete,
  MESSAGE_NB_GRAINES_DES_LOTS,
  StockNbGrainesDesLots,
  porteUnStockVariete,
  separerStockVariete,
  serialiserVariete,
  stockVarieteSchema,
} from '../stock-variete'

function fauxDb(existant: Record<string, unknown> | null = null, nbLots = 0) {
  const findUnique = vi.fn().mockResolvedValue(existant)
  const countLots = vi.fn().mockResolvedValue(nbLots)
  const create = vi.fn().mockImplementation(async ({ data }) => ({ id: 1, ...data }))
  const update = vi.fn().mockImplementation(async ({ data }) => ({ ...(existant ?? {}), ...data }))
  return {
    db: { userStockVariete: { findUnique, create, update }, lotSemences: { count: countLots } } as never,
    findUnique,
    create,
    update,
    countLots,
  }
}

describe('separerStockVariete / porteUnStockVariete', () => {
  it('retire les champs de stock du corps catalogue', () => {
    const { catalogue, stock } = separerStockVariete({
      especeId: 'Tomate',
      nbGrainesG: 300,
      stockGraines: 80,
      stockPlants: null,
      dateStock: undefined,
    })
    expect(catalogue).toEqual({ especeId: 'Tomate', nbGrainesG: 300 })
    expect(stock).toEqual({ stockGraines: 80, stockNbGraines: undefined, stockPlants: null, dateStock: undefined })
    expect(porteUnStockVariete(stock)).toBe(true)
    expect(porteUnStockVariete({})).toBe(false)
    expect(porteUnStockVariete({ dateStock: new Date() })).toBe(true)
  })

  it('refuse une quantité négative ou des plants non entiers', () => {
    expect(stockVarieteSchema.safeParse({ stockPlants: -5 }).success).toBe(false)
    expect(stockVarieteSchema.safeParse({ stockPlants: 12.7 }).success).toBe(false)
    expect(stockVarieteSchema.safeParse({ stockGraines: 12.7, stockPlants: 12 }).success).toBe(true)
  })
})

describe('nombre de graines', () => {
  it('le schéma accepte un entier >= 0 ou null, refuse un négatif et un décimal', () => {
    expect(stockVarieteSchema.safeParse({ stockNbGraines: 15 }).success).toBe(true)
    expect(stockVarieteSchema.safeParse({ stockNbGraines: 0 }).success).toBe(true)
    expect(stockVarieteSchema.safeParse({ stockNbGraines: null }).success).toBe(true)
    expect(stockVarieteSchema.safeParse({ stockNbGraines: -1 }).success).toBe(false)
    expect(stockVarieteSchema.safeParse({ stockNbGraines: 12.5 }).success).toBe(false)
  })

  it('une saisie du seul nombre de graines compte comme un stock saisi', () => {
    expect(porteUnStockVariete({ stockNbGraines: 15 })).toBe(true)
    expect(porteUnStockVariete({ stockNbGraines: null })).toBe(true)
  })

  it('separerStockVariete retire le nombre de graines du corps catalogue', () => {
    const { catalogue, stock } = separerStockVariete({ especeId: 'Tomate', stockNbGraines: 35 })
    expect(catalogue).toEqual({ especeId: 'Tomate' })
    expect(stock.stockNbGraines).toBe(35)
  })

  it('crée la ligne avec le nombre de graines seul, sans poids', async () => {
    const { db, create } = fauxDb(null)
    await enregistrerStockVariete(db, 'u1', 'v', { stockNbGraines: 15 })
    expect(create.mock.calls[0][0].data).toMatchObject({ stockNbGraines: 15, stockGraines: null, stockPlants: null })
  })

  it('deux quantités vides plus un nombre de graines vide : pas de ligne créée', async () => {
    const { db, create } = fauxDb(null)
    await expect(
      enregistrerStockVariete(db, 'u1', 'v', { stockGraines: null, stockPlants: null, stockNbGraines: null }),
    ).resolves.toBeNull()
    expect(create).not.toHaveBeenCalled()
  })

  it('écrire le nombre de graines ne touche pas le poids, et inversement', async () => {
    const existant = { stockGraines: 80, stockNbGraines: 15, stockPlants: null, dateStock: new Date('2026-09-01') }
    const { db, update } = fauxDb(existant)
    await enregistrerStockVariete(db, 'u1', 'v', { stockNbGraines: 35 })
    expect(update.mock.calls[0][0].data).toMatchObject({ stockNbGraines: 35 })
    expect(update.mock.calls[0][0].data).not.toHaveProperty('stockGraines')
    await enregistrerStockVariete(db, 'u1', 'v', { stockGraines: 90 })
    expect(update.mock.calls[1][0].data).toMatchObject({ stockGraines: 90 })
    expect(update.mock.calls[1][0].data).not.toHaveProperty('stockNbGraines')
  })

  it('serialiserVariete expose userStockNbGraines', () => {
    const sortie = serialiserVariete({ id: 'v' }, { stockGraines: 20, stockNbGraines: 15, stockPlants: null, dateStock: null })
    expect(sortie.userStockNbGraines).toBe(15)
    expect(sortie.userStockGraines).toBe(20)
    expect(serialiserVariete({ id: 'v' }, null).userStockNbGraines).toBeNull()
  })
})

describe('enregistrerStockVariete', () => {
  it("rend la ligne existante sans écrire quand aucun stock n'est saisi", async () => {
    const ligne = { stockGraines: 80, stockPlants: null, dateStock: new Date('2026-09-01') }
    const { db, create, update } = fauxDb(ligne)
    await expect(enregistrerStockVariete(db, 'u1', 'Tomate Cerise', {})).resolves.toBe(ligne)
    expect(create).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
  })

  it("ne crée pas de ligne vide quand les deux quantités sont null et qu'aucune ligne n'existe", async () => {
    const { db, create, update } = fauxDb(null)
    await expect(
      enregistrerStockVariete(db, 'u1', 'Tomate Cerise', { stockGraines: null, stockPlants: null }),
    ).resolves.toBeNull()
    expect(create).not.toHaveBeenCalled()
    expect(update).not.toHaveBeenCalled()
  })

  it("crée la ligne de l'utilisateur, par (userId, varieteId)", async () => {
    const { db, create } = fauxDb(null)
    await enregistrerStockVariete(db, 'u1', 'Tomate Cerise', { stockGraines: 80 })
    expect(create).toHaveBeenCalledTimes(1)
    const { data } = create.mock.calls[0][0]
    expect(data).toMatchObject({ userId: 'u1', varieteId: 'Tomate Cerise', stockGraines: 80, stockPlants: null })
    expect(data.dateStock).toBeInstanceOf(Date)
  })

  it("met à jour une quantité sans toucher l'autre, et vide celle explicitement null", async () => {
    const { db, update } = fauxDb({ stockGraines: 80, stockPlants: 12, dateStock: new Date('2026-09-01') })
    await enregistrerStockVariete(db, 'u1', 'v', { stockGraines: null })
    const { where, data } = update.mock.calls[0][0]
    expect(where).toEqual({ userId_varieteId: { userId: 'u1', varieteId: 'v' } })
    expect(data).toMatchObject({ stockGraines: null })
    expect(data).not.toHaveProperty('stockPlants')
    expect(data.dateStock).toBeInstanceOf(Date)
  })

  it("une date seule corrige la date d'une ligne existante", async () => {
    const date = new Date('2026-09-01')
    const { db, update } = fauxDb({ stockGraines: 80, stockPlants: null, dateStock: new Date() })
    await enregistrerStockVariete(db, 'u1', 'v', { dateStock: date })
    expect(update.mock.calls[0][0].data).toEqual({ dateStock: date })
  })
})

describe('serialiserVariete', () => {
  it("retire les colonnes de stock de la variété et expose le stock de l'appelant", () => {
    const sortie = serialiserVariete(
      { id: 'Tomate Cerise', nbGrainesG: 300, stockGraines: 80, stockPlants: 3, dateStock: new Date() },
      { stockGraines: 20, stockNbGraines: null, stockPlants: null, dateStock: null },
    )
    expect(sortie).toEqual({ id: 'Tomate Cerise', nbGrainesG: 300, userStockGraines: 20, userStockNbGraines: null, userStockPlants: null, userStockDate: null })
    expect(serialiserVariete({ id: 'v' }, null).userStockGraines).toBeNull()
  })
})

describe('règle serveur : le nombre de graines vient des lots', () => {
  const existant = { stockGraines: 12, stockNbGraines: 300, stockPlants: null, dateStock: new Date('2026-09-01') }

  it('refuse d\'écrire stockNbGraines quand la variété a un lot, avec un message explicite', async () => {
    const { db, update, countLots } = fauxDb(existant, 2)
    await expect(enregistrerStockVariete(db, 'u1', 'Tomate', { stockNbGraines: 500 })).rejects.toThrow(
      MESSAGE_NB_GRAINES_DES_LOTS,
    )
    expect(MESSAGE_NB_GRAINES_DES_LOTS).toBe(
      'Le nombre de graines de cette variété vient de ses lots. Ajoutez un lot ou ajustez-en un.',
    )
    expect(countLots).toHaveBeenCalledWith({ where: { userId: 'u1', varieteId: 'Tomate' } })
    expect(update).not.toHaveBeenCalled()
  })

  it('l\'erreur porte le statut 409', async () => {
    const { db } = fauxDb(existant, 1)
    const erreur = await enregistrerStockVariete(db, 'u1', 'Tomate', { stockNbGraines: null }).catch((e) => e)
    expect(erreur).toBeInstanceOf(StockNbGrainesDesLots)
    expect(erreur.status).toBe(409)
  })

  it('refuse aussi de créer la ligne avec un nombre de graines quand un lot existe', async () => {
    const { db, create } = fauxDb(null, 1)
    await expect(enregistrerStockVariete(db, 'u1', 'Tomate', { stockNbGraines: 40 })).rejects.toBeInstanceOf(
      StockNbGrainesDesLots,
    )
    expect(create).not.toHaveBeenCalled()
  })

  it('le poids et les plants restent modifiables malgré les lots', async () => {
    const { db, update, countLots } = fauxDb(existant, 3)
    await enregistrerStockVariete(db, 'u1', 'Tomate', { stockGraines: 20, stockPlants: 8 })
    expect(countLots).not.toHaveBeenCalled()
    expect(update).toHaveBeenCalledTimes(1)
    const data = update.mock.calls[0][0].data
    expect(data).toMatchObject({ stockGraines: 20, stockPlants: 8 })
    expect(data).not.toHaveProperty('stockNbGraines')
  })

  it('renvoyer le même total (formulaire qui renvoie tout) n\'est pas une écriture : poids modifié, total intact', async () => {
    const { db, update } = fauxDb(existant, 2)
    await enregistrerStockVariete(db, 'u1', 'Tomate', { stockGraines: 25, stockNbGraines: 300 })
    const data = update.mock.calls[0][0].data
    expect(data.stockGraines).toBe(25)
    expect(data).not.toHaveProperty('stockNbGraines')
  })

  it('sans lot, comportement inchangé : le nombre de graines s\'écrit', async () => {
    const { db, update, countLots } = fauxDb(existant, 0)
    await enregistrerStockVariete(db, 'u1', 'Tomate', { stockNbGraines: 500 })
    expect(countLots).toHaveBeenCalled()
    expect(update.mock.calls[0][0].data).toMatchObject({ stockNbGraines: 500 })
  })

  it('sans lot, la création avec un nombre de graines fonctionne', async () => {
    const { db, create } = fauxDb(null, 0)
    await enregistrerStockVariete(db, 'u1', 'Tomate', { stockNbGraines: 40 })
    expect(create.mock.calls[0][0].data).toMatchObject({ stockNbGraines: 40 })
  })

  it('ecrireStockVariete (réservé au journal) n\'applique pas la règle', async () => {
    const { db, update, countLots } = fauxDb(existant, 5)
    await ecrireStockVariete(db, 'u1', 'Tomate', { stockNbGraines: 120 })
    expect(countLots).not.toHaveBeenCalled()
    expect(update.mock.calls[0][0].data).toMatchObject({ stockNbGraines: 120 })
  })
})
