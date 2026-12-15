/**
 * Outil d'écriture `set_stock_variete` et lecture `get_stocks` (nbGraines).
 *
 * L'outil appelle le VRAI handler de `/api/stocks` PATCH (validation Zod,
 * `enregistrerStockVariete`) ; seuls l'authentification et Prisma sont simulés.
 * Le nombre de graines et le poids en grammes sont deux quantités distinctes :
 * aucun test ne tolère une conversion de l'une vers l'autre.
 */

import { beforeEach, describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  requireAuthApi: vi.fn(),
  getSession: vi.fn(),
  headers: vi.fn(),
  especeFindMany: vi.fn(),
  varieteFindMany: vi.fn(),
  varieteFindFirst: vi.fn(),
  stockFindUnique: vi.fn(),
  stockFindMany: vi.fn(),
  stockCreate: vi.fn(),
  stockUpdate: vi.fn(),
  userFindUnique: vi.fn(),
}))

vi.mock("next/headers", () => ({ headers: mocks.headers }))
vi.mock("@/lib/auth-utils", () => ({ requireAuthApi: mocks.requireAuthApi, getSession: mocks.getSession }))
vi.mock("@/lib/prisma", () => ({
  default: {
    espece: { findMany: mocks.especeFindMany },
    variete: { findMany: mocks.varieteFindMany, findFirst: mocks.varieteFindFirst },
    userStockVariete: {
      findUnique: mocks.stockFindUnique,
      findMany: mocks.stockFindMany,
      create: mocks.stockCreate,
      update: mocks.stockUpdate,
    },
    user: { findUnique: mocks.userFindUnique },
  },
}))

import { executerAvecDroitsChat, executerOutil, outilsChat } from "../chat-tools"

const tenant = "u1"
const session = { user: { id: tenant, role: "USER", peutEcrireExploitation: true } }
const marmande = { id: "v-marmande", nom: "Marmande", userId: null, espece: { nom: "Tomate" } }

const lancer = async (nom: string, args: Record<string, unknown>) =>
  JSON.parse(await executerAvecDroitsChat({ peutEcrire: true }, () => executerOutil(nom, JSON.stringify(args), tenant)))

/** Simule la base : la ligne écrite est celle que la route renvoie. */
function ecrireStock(existant: Record<string, unknown> | null) {
  mocks.stockFindUnique.mockResolvedValue(existant)
  mocks.stockCreate.mockImplementation(async ({ data }) => ({ id: 1, ...data }))
  mocks.stockUpdate.mockImplementation(async ({ data }) => ({ id: 1, ...existant, ...data }))
}

beforeEach(() => {
  vi.clearAllMocks()
  mocks.headers.mockResolvedValue(new Headers({ cookie: "authjs.session-token=abc" }))
  mocks.requireAuthApi.mockResolvedValue({ error: null, session })
  mocks.getSession.mockResolvedValue(session)
  mocks.userFindUnique.mockResolvedValue({ email: "laurent@aides.org" })
  mocks.especeFindMany.mockResolvedValue([{ id: "Tomate", nom: "Tomate", userId: null }])
  mocks.varieteFindMany.mockResolvedValue([marmande])
  mocks.varieteFindFirst.mockResolvedValue(marmande)
  ecrireStock(null)
})

describe("set_stock_variete", () => {
  it("est déclaré comme outil d'écriture, avec une description qui distingue graines et grammes", () => {
    const outil = outilsChat.find((o) => o.name === "set_stock_variete")
    expect(outil).toBeDefined()
    expect(outil!.description).toMatch(/nombre de graines/i)
    expect(outil!.description).toMatch(/grammes/i)
    expect(outil!.description).toMatch(/jamais/i)
  })

  it("résout la variété par son nom et enregistre le nombre de graines SANS toucher au poids", async () => {
    const res = await lancer("set_stock_variete", { varieteNom: "Marmande", nbGraines: 12 })
    expect(res).toMatchObject({ succes: true, variete: { id: "v-marmande", nom: "Marmande" } })
    const data = mocks.stockCreate.mock.calls[0][0].data
    expect(data).toMatchObject({ userId: tenant, varieteId: "v-marmande", stockNbGraines: 12, stockGraines: null })
  })

  it("résolution par varieteId : vérifie la visibilité, n'invente rien", async () => {
    const res = await lancer("set_stock_variete", { varieteId: "v-marmande", plants: 3 })
    expect(res.succes).toBe(true)
    expect(mocks.stockCreate.mock.calls[0][0].data).toMatchObject({ varieteId: "v-marmande", stockPlants: 3 })
    mocks.varieteFindFirst.mockResolvedValue(null)
    const refus = await lancer("set_stock_variete", { varieteId: "inconnue", plants: 3 })
    expect(refus.erreur).toMatch(/introuvable/i)
  })

  it("especeNom lève l'ambiguïté : la recherche est bornée à l'espèce", async () => {
    await lancer("set_stock_variete", { varieteNom: "Marmande", especeNom: "Tomate", grammes: 2.5 })
    const where = JSON.stringify(mocks.varieteFindMany.mock.calls[0][0].where)
    expect(where).toContain("Tomate")
    expect(mocks.stockCreate.mock.calls[0][0].data).toMatchObject({ stockGraines: 2.5, stockNbGraines: null })
  })

  it("mode remplacer (défaut) : la valeur demandée remplace l'existant", async () => {
    ecrireStock({ userId: tenant, varieteId: "v-marmande", stockGraines: 5, stockNbGraines: 40, stockPlants: null })
    const res = await lancer("set_stock_variete", { varieteNom: "Marmande", nbGraines: 7 })
    expect(mocks.stockUpdate.mock.calls[0][0].data).toMatchObject({ stockNbGraines: 7 })
    expect(mocks.stockUpdate.mock.calls[0][0].data).not.toHaveProperty("stockGraines")
    expect(res.stock).toMatchObject({ nbGraines: 7, grammes: 5 })
  })

  it("mode ajouter : s'ajoute au stock existant (12 graines de plus)", async () => {
    ecrireStock({ userId: tenant, varieteId: "v-marmande", stockGraines: 5, stockNbGraines: 40, stockPlants: null })
    const res = await lancer("set_stock_variete", { varieteNom: "Marmande", nbGraines: 12, mode: "ajouter" })
    expect(mocks.stockUpdate.mock.calls[0][0].data).toMatchObject({ stockNbGraines: 52 })
    expect(res).toMatchObject({ succes: true, mode: "ajouter", stock: { nbGraines: 52, grammes: 5 } })
  })

  it("mode ajouter sans stock existant : part de zéro", async () => {
    const res = await lancer("set_stock_variete", { varieteNom: "Marmande", plants: 4, mode: "ajouter" })
    expect(mocks.stockCreate.mock.calls[0][0].data).toMatchObject({ stockPlants: 4 })
    expect(res.stock.plants).toBe(4)
  })

  it("mode inconnu : refus sans appel de route", async () => {
    const res = await lancer("set_stock_variete", { varieteNom: "Marmande", nbGraines: 1, mode: "multiplier" })
    expect(res.erreur).toMatch(/mode/i)
    expect(mocks.requireAuthApi).not.toHaveBeenCalled()
  })

  it("variété introuvable : refus clair, rien d'écrit", async () => {
    mocks.varieteFindMany.mockResolvedValue([])
    const res = await lancer("set_stock_variete", { varieteNom: "Fantôme", nbGraines: 3 })
    expect(res.erreur).toMatch(/Aucune variété/)
    expect(mocks.stockCreate).not.toHaveBeenCalled()
    expect(mocks.stockUpdate).not.toHaveBeenCalled()
  })

  it("variété ambiguë : refus listant les candidats, rien d'écrit", async () => {
    mocks.varieteFindMany.mockResolvedValue([
      { id: "a", nom: "Cœur de bœuf", userId: null, espece: { nom: "Tomate" } },
      { id: "b", nom: "Cœur de pigeon", userId: null, espece: { nom: "Poivron" } },
    ])
    const res = await lancer("set_stock_variete", { varieteNom: "Cœur", nbGraines: 3 })
    expect(res.erreur).toMatch(/Plusieurs variétés/)
    expect(res.erreur).toMatch(/Cœur de bœuf/)
    expect(mocks.stockCreate).not.toHaveBeenCalled()
  })

  it("aucune quantité : refus sans appel de route", async () => {
    const res = await lancer("set_stock_variete", { varieteNom: "Marmande" })
    expect(res.erreur).toMatch(/nbGraines|grammes|plants/)
    expect(mocks.requireAuthApi).not.toHaveBeenCalled()
  })

  it.each([
    ["nbGraines négatif", { nbGraines: -1 }],
    ["nbGraines décimal", { nbGraines: 2.5 }],
    ["plants décimal", { plants: 1.5 }],
    ["grammes négatif", { grammes: -3 }],
    ["nbGraines non numérique", { nbGraines: "beaucoup" }],
  ])("%s : refusé, rien d'écrit", async (_nom, quantite) => {
    const res = await lancer("set_stock_variete", { varieteNom: "Marmande", ...quantite })
    expect(res.erreur).toBeTruthy()
    expect(mocks.stockCreate).not.toHaveBeenCalled()
    expect(mocks.stockUpdate).not.toHaveBeenCalled()
  })

  it("accepte zéro (stock épuisé)", async () => {
    const res = await lancer("set_stock_variete", { varieteNom: "Marmande", nbGraines: 0 })
    expect(res.stock.nbGraines).toBe(0)
  })

  it("le résultat reflète la valeur ENREGISTRÉE, pas la valeur demandée", async () => {
    mocks.stockCreate.mockResolvedValue({ id: 1, stockNbGraines: 9, stockGraines: null, stockPlants: null })
    const res = await lancer("set_stock_variete", { varieteNom: "Marmande", nbGraines: 12 })
    expect(res.stock).toEqual({ nbGraines: 9, grammes: null, plants: null })
  })

  it("compte administrateur : refusé", async () => {
    mocks.getSession.mockResolvedValue({ user: { id: tenant, role: "ADMIN" } })
    const res = await lancer("set_stock_variete", { varieteNom: "Marmande", nbGraines: 3 })
    expect(res.erreur).toMatch(/administrateur/i)
    expect(mocks.stockCreate).not.toHaveBeenCalled()
  })

  it("compte de démonstration : refusé", async () => {
    mocks.userFindUnique.mockResolvedValue({ email: "demo@gleba.fr" })
    const res = await lancer("set_stock_variete", { varieteNom: "Marmande", nbGraines: 3 })
    expect(res.erreur).toMatch(/démonstration/i)
    expect(mocks.stockCreate).not.toHaveBeenCalled()
  })

  it("membre en consultation : refusé par la garde lecture seule", async () => {
    const res = JSON.parse(
      await executerAvecDroitsChat({ peutEcrire: false }, () =>
        executerOutil("set_stock_variete", JSON.stringify({ varieteNom: "Marmande", nbGraines: 3 }), tenant),
      ),
    )
    expect(res.erreur).toMatch(/lecture seule/i)
  })
})

describe("get_stocks : nbGraines", () => {
  it("renvoie nbGraines à côté de quantite (grammes), format existant conservé", async () => {
    mocks.stockFindMany.mockResolvedValue([
      { stockGraines: 5, stockNbGraines: 40, uniteStock: null, variete: { nom: "Marmande", espece: { nom: "Tomate" } } },
      { stockGraines: 12, stockNbGraines: null, uniteStock: "g", variete: { nom: "Nantaise", espece: { nom: "Carotte" } } },
    ])
    const res = await lancer("get_stocks", { type: "semences" })
    expect(res.semences[0]).toEqual({ espece: "Tomate", variete: "Marmande", quantite: 5, unite: "graines", nbGraines: 40 })
    expect(res.semences[1]).toMatchObject({ quantite: 12, unite: "g", nbGraines: null })
  })
})
