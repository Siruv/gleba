import { createElement } from "react"
import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { BoutonsAjoutSemences } from "./boutonsAjoutSemences"

const rendre = (vue: "lots" | "varietes") => renderToStaticMarkup(createElement(BoutonsAjoutSemences, { vue }))
const PLEIN = "bg-primary text-primary-foreground"

/** Balise <a> qui contient le texte donné. */
const lien = (html: string, texte: string) => {
  const fin = html.indexOf(texte)
  return html.slice(html.lastIndexOf("<a", fin), fin)
}

describe("boutons d'ajout de la page Stocks", () => {
  it("vue Lots : « Ajouter des lots » plein, « Ajouter une variété » en contour", () => {
    const html = rendre("lots")
    expect(lien(html, "Ajouter des lots")).toContain(PLEIN)
    expect(lien(html, "Ajouter des lots")).toContain('href="/maraichage/stocks/lots/nouveau"')
    expect(lien(html, "Ajouter une variété")).toContain("border-input")
    expect(lien(html, "Ajouter une variété")).not.toContain(PLEIN)
    expect((html.match(/bg-primary text-primary-foreground/g) ?? []).length).toBe(1)
  })
  it("vue Variétés : « Ajouter une variété » plein, « Ajouter des lots » en contour", () => {
    const html = rendre("varietes")
    expect(lien(html, "Ajouter une variété")).toContain(PLEIN)
    expect(lien(html, "Ajouter une variété")).toContain('href="/maraichage/especes"')
    expect(lien(html, "Ajouter des lots")).toContain("border-input")
    expect(lien(html, "Ajouter des lots")).not.toContain(PLEIN)
    expect((html.match(/bg-primary text-primary-foreground/g) ?? []).length).toBe(1)
  })
})
