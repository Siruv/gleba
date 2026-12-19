import { describe, expect, it } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { LigneCritere } from "./LigneCritere"
import { StarRating } from "./StarRating"

describe("LigneCritere", () => {
  const html = renderToStaticMarkup(
    createElement(LigneCritere, { label: "Sobriété en eau", aide: "5 étoiles : se contente de peu d’arrosage", value: null, onChange: () => {} }),
  )

  it("range le libellé et les étoiles dans une grille à deux colonnes de libellé fixe", () => {
    expect(html).toMatch(/^<div class="[^"]*\bgrid\b[^"]*grid-cols-\[7\.5rem_auto\]/)
  })

  it("garde l'aide dans la colonne du libellé, avant les étoiles", () => {
    expect(html.indexOf("Sobriété en eau")).toBeLessThan(html.indexOf("se contente de peu"))
    expect(html.indexOf("se contente de peu")).toBeLessThan(html.indexOf("<button"))
  })

  it("garde les cinq boutons en shrink-0 et le texte de note sur une ligne", () => {
    expect(html.match(/<button[^>]*\bshrink-0\b[^>]*h-7 w-7|<button[^>]*h-7 w-7[^>]*\bshrink-0\b/g)).toHaveLength(5)
    expect(html).toContain("whitespace-nowrap")
  })
})

describe("StarRating (saisie), mise en page", () => {
  it("texte de note insécable et boutons qui ne rétrécissent pas", () => {
    const h = renderToStaticMarkup(createElement(StarRating, { value: null, onChange: () => {} }))
    expect(h).toMatch(/<span class="[^"]*whitespace-nowrap[^"]*">Pas de note/)
    for (const b of h.match(/<button[^>]*>/g) ?? []) expect(b).toContain("shrink-0")
  })
})
