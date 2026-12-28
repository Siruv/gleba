import { createElement } from "react"
import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { CelluleStockGraines } from "./celluleStockGraines"

const rendre = (poidsG: number | null, nbGraines: number | null, nbGrainesG: number | null) =>
  renderToStaticMarkup(createElement(CelluleStockGraines, { poidsG, nbGraines, nbGrainesG }))

describe("cellule « Mon stock graines » de la fiche espèce", () => {
  it("aucun poids pesé : l'estimation à la place de « 0 g », sur deux lignes", () => {
    const h = rendre(0, 30, 300)
    expect(h).toContain("30 graines")
    expect(h).toContain("≈ 0,1 g")
    expect(h).not.toContain("0 g<")
    expect(h.match(/<p /g)).toHaveLength(2)
  })
  it("stock en g vide : même estimation", () => {
    expect(rendre(null, 27, 300)).toContain("≈ 0,09 g")
  })
  it("poids pesé : son poids, pas l'estimation", () => {
    const h = rendre(0.12, 30, 300)
    expect(h).toContain("0,12 g")
    expect(h).not.toContain("≈")
  })
  it("« 30 graines » ne se coupe jamais en deux", () => {
    expect(rendre(null, 30, 300)).toMatch(/<p class="[^"]*whitespace-nowrap[^"]*">30 graines<\/p>/)
  })
  it("graines sans graines/g connus et sans poids : une seule ligne, pas de « 0 g » trompeur", () => {
    const h = rendre(null, 30, null)
    expect(h).toContain("30 graines")
    expect(h).not.toContain("≈")
    expect(h).not.toContain(" g<")
    expect(h.match(/<p /g)).toHaveLength(1)
  })
  it("poids seul, ou poids à zéro seul : comme avant", () => {
    expect(rendre(0.12, null, 300)).toContain("0,12 g")
    expect(rendre(0, null, null)).toContain("0 g")
  })
  it("rien de renseigné : un tiret", () => {
    expect(rendre(null, null, 300)).toContain("-")
  })
  it("un seul grain : singulier", () => {
    expect(rendre(null, 1, 300)).toContain("1 graine<")
  })
})

describe("graines à date dépassée", () => {
  const html = (grainesDepassees?: number) =>
    renderToStaticMarkup(createElement(CelluleStockGraines, { poidsG: null, nbGraines: 100, nbGrainesG: null, grainesDepassees }))
  it("le total reste, avec la mention", () => {
    expect(html(30)).toContain("100 graines")
    expect(html(30)).toContain("dont 30 à date dépassée")
    expect(html(0)).not.toContain("dépassée")
    expect(html()).not.toContain("dépassée")
  })
})
