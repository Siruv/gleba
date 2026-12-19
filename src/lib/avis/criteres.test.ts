import { describe, expect, it } from "vitest"

import { AVIS_CONFIG, criteresKeys } from "./criteres"
import { avisSchema, calculerStats } from "./stats"

describe("critère « eau » des variétés", () => {
  it("existe pour VARIETE avec son libellé et son aide", () => {
    const eau = AVIS_CONFIG.VARIETE.criteres.find((c) => c.key === "eau")
    expect(eau?.label).toBe("Sobriété en eau")
    expect(eau?.aide).toBe("5 étoiles : se contente de peu d’arrosage")
  })

  it("n'existe pour aucun autre type", () => {
    for (const type of ["PORTE_GREFFE", "ESPECE", "RACE", "ITP"] as const) {
      expect(criteresKeys(type)).not.toContain("eau")
    }
  })

  it("est accepté par la validation serveur de VARIETE et refusé (ignoré) ailleurs", () => {
    const ok = avisSchema(criteresKeys("VARIETE")).safeParse({ notes: { eau: 4 } })
    expect(ok.success && ok.data.notes).toEqual({ eau: 4 })
    const ailleurs = avisSchema(criteresKeys("ESPECE")).safeParse({ reprend: true, notes: { eau: 4 } })
    expect(ailleurs.success && (ailleurs.data.notes as object)).not.toHaveProperty("eau", 4)
  })

  it("garde valides les avis existants sans clé eau", () => {
    expect(avisSchema(criteresKeys("VARIETE")).safeParse({ notes: { rendement: 3 } }).success).toBe(true)
  })

  it("alimente moyennesParCritere, null quand aucun avis ne la renseigne", () => {
    const stats = calculerStats(
      [{ reprend: null, notes: { rendement: 4 } }, { reprend: null, notes: { eau: 5 } }] as never,
      4,
      criteresKeys("VARIETE"),
    )
    expect(stats.moyennesParCritere.eau).toBe(5)
    expect(stats.moyennesParCritere.gout).toBeNull()
  })
})
