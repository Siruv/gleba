import { describe, expect, it, vi } from "vitest"
import { formaterStockBas } from "./detect"
import { chargerStocksBas } from "./queries"

const mocks = vi.hoisted(() => ({ varietes: vi.fn(), depassees: vi.fn() }))
vi.mock("@/lib/prisma", () => ({
  default: {
    userStockVariete: { findMany: mocks.varietes },
    userStockFertilisant: { findMany: async () => [] },
    userStockAliment: { findMany: async () => [] },
  },
}))
vi.mock("@/lib/semences/nb-lots", () => ({ compterGrainesDepassees: mocks.depassees }))

describe("stock bas quand tous les lots sont à date dépassée", () => {
  it.each([
    [70, "Nantaise : aucune graine à date valide, 70 à date dépassée (seuil 40 graines)"],
    [0, "Nantaise : plus aucune graine (seuil 40 graines)"],
  ])("total %i : le texte dit ce qui reste vraiment", async (total, texte) => {
    mocks.varietes.mockResolvedValue([{ id: 1, varieteId: "nantaise", stockNbGraines: total, stockMinNbGraines: 40, variete: { nom: "Nantaise", especeId: "Carotte" } }])
    mocks.depassees.mockResolvedValue(new Map(total ? [["nantaise", total]] : []))

    expect((await chargerStocksBas("u1")).map(formaterStockBas)).toEqual([texte])
  })
})
