import { createElement } from "react"
import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { AIDE_GRAINES_PAR_GRAMME, AideGrainesParGramme, EquivalentGrammes } from "./equivalentGrammes"
import { resteEnGrammes } from "@/lib/semences/liste-lots"

const rendre = (graines: number | null, nbGrainesG: number | null) =>
  renderToStaticMarkup(createElement(EquivalentGrammes, { graines, nbGrainesG }))

describe("équivalent en grammes de la vue Variétés", () => {
  it("même calcul et même formatage que la vue Lots", () => {
    expect(rendre(1200, 300)).toContain(`>${resteEnGrammes(1200, 300)}<`)
    expect(rendre(1200, 300)).toContain(">≈ 4 g<")
    expect(rendre(30, 300)).toContain(">≈ 0,1 g<")
  })
  it("sans graines par gramme ou sans graines : rien", () => {
    expect(rendre(1200, null)).toBe("")
    expect(rendre(1200, 0)).toBe("")
    expect(rendre(null, 300)).toBe("")
    expect(rendre(0, 300)).toBe("")
  })
})

describe("aide « Graines/g » de la vue Variétés", () => {
  it("texte visible", () => {
    expect(AIDE_GRAINES_PAR_GRAMME).toBe(
      "Nombre moyen de graines par gramme. La valeur de l'espèce est une moyenne indicative, vous pouvez la corriger pour votre variété. Elle sert à convertir les grammes saisis en graines.",
    )
    expect(renderToStaticMarkup(createElement(AideGrainesParGramme))).toContain("Nombre moyen de graines par gramme.")
  })
})
