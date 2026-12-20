import { createElement } from "react"
import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { EquivalentGrammes } from "./equivalentGrammes"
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
