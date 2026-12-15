/**
 * Restriction de modules d'un membre appliquée aux outils de l'assistant :
 * `/api/chat` est transversal pour upstream, la restriction par chemin ne
 * s'y applique donc pas d'elle-même.
 */

import { describe, expect, it, vi } from "vitest"

const mocks = vi.hoisted(() => ({
  cultureFindMany: vi.fn(),
  plancheFindMany: vi.fn(),
}))

vi.mock("@/lib/prisma", () => ({
  default: {
    culture: { findMany: mocks.cultureFindMany, count: vi.fn().mockResolvedValue(0) },
    planche: { findMany: mocks.plancheFindMany },
  },
}))

import { executerAvecDroitsChat, executerOutil, outilsChat } from "../chat-tools"
import { refusModuleOutil } from "../chat/modules-outils"

describe("refusModuleOutil", () => {
  it("sans restriction (null ou absente), tout est ouvert", () => {
    expect(refusModuleOutil("get_cultures", null)).toBeNull()
    expect(refusModuleOutil("delete_culture", undefined)).toBeNull()
  })

  it("un membre limité à l'élevage ne touche ni aux cultures ni aux planches", () => {
    for (const outil of ["get_cultures", "create_culture", "update_culture", "delete_culture", "get_planches", "create_planche", "get_recoltes"]) {
      expect(refusModuleOutil(outil, ["elevage"])?.erreur).toMatch(/module ne vous est pas ouvert/)
    }
  })

  it("un membre limité au maraîchage garde les cultures et les surfaces transversales", () => {
    for (const outil of ["get_cultures", "create_culture", "get_especes", "get_stocks", "set_stock_variete", "create_intervention"]) {
      expect(refusModuleOutil(outil, ["maraichage"])).toBeNull()
    }
  })

  it("chaque outil du plugin est évalué avec un chemin connu (aucun outil oublié)", () => {
    // Un outil absent de la table resterait ouvert à tous : on exige l'inverse,
    // sauf les surfaces transversales listées ici.
    const sansRestriction = new Set<string>()
    for (const outil of outilsChat) {
      if (refusModuleOutil(outil.name, ["comptabilite"]) === null) sansRestriction.add(outil.name)
    }
    // Avec le seul module « comptabilité », seuls les outils transversaux restent.
    expect([...sansRestriction].sort()).toEqual(
      ["create_intervention", "create_objet_jardin", "create_variete_perso", "delete_objet_jardin", "delete_variete_perso", "get_especes", "get_meteo_parcelles", "get_stocks", "set_stock_variete"].sort()
    )
  })
})

describe("executerOutil avec les droits de la requête", () => {
  it("refuse un outil d'un module fermé AVANT toute lecture en base", async () => {
    const res = JSON.parse(
      await executerAvecDroitsChat({ peutEcrire: true, modules: ["elevage"] }, () => executerOutil("get_cultures", "{}", "proprio1"))
    )
    expect(res.erreur).toMatch(/module ne vous est pas ouvert/)
    expect(mocks.cultureFindMany).not.toHaveBeenCalled()
  })

  it("laisse passer un outil d'un module ouvert", async () => {
    mocks.cultureFindMany.mockResolvedValue([])
    const res = JSON.parse(
      await executerAvecDroitsChat({ peutEcrire: true, modules: ["maraichage"] }, () => executerOutil("get_cultures", "{}", "proprio1"))
    )
    expect(res.erreur).toBeUndefined()
    expect(mocks.cultureFindMany).toHaveBeenCalled()
  })
})
