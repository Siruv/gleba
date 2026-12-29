import { createElement } from "react"
import { describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

const chemin = vi.hoisted(() => ({ courant: "/" }))
vi.mock("next/navigation", () => ({ usePathname: () => chemin.courant }))

import { Breadcrumb } from "./breadcrumb"

const liens = (pathname: string) => {
  chemin.courant = pathname
  const html = renderToStaticMarkup(createElement(Breadcrumb))
  return [...html.matchAll(/href="([^"]*)"/g)].map((m) => m[1].replaceAll("&amp;", "&"))
}

describe("fil d'Ariane : segments sans page propre", () => {
  it("« Lots » de l'ajout de semences mène à la vue Lots de la page Stocks", () => {
    expect(liens("/maraichage/stocks/lots/nouveau")).toEqual([
      "/",
      "/maraichage",
      "/maraichage/stocks",
      "/maraichage/stocks?vue=lots",
    ])
  })
  it("« Lots » de l'élevage mène au sous-onglet de la page Élevage", () => {
    expect(liens("/elevage/lots/12")).toEqual(["/", "/elevage", "/elevage?tab=animaux&sub=lots"])
  })
})
