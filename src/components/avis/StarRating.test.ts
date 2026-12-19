import { describe, expect, it } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { StarRating } from "./StarRating"

const rendre = (props: Parameters<typeof StarRating>[0]) => renderToStaticMarkup(createElement(StarRating, props))

describe("StarRating", () => {
  it("n'utilise plus le gris trop pâle pour les étoiles vides (saisie et lecture)", () => {
    expect(rendre({ value: 2, onChange: () => {} })).not.toContain("text-slate-300")
    expect(rendre({ value: 2.5 })).not.toContain("text-slate-300")
  })

  it("donne un contour contrasté en clair et en sombre aux étoiles vides", () => {
    for (const html of [rendre({ value: 2, onChange: () => {} }), rendre({ value: 2.5 })]) {
      expect(html).toContain("text-slate-500")
      expect(html).toContain("dark:text-slate-400")
    }
  })

  it("garde l'étoile pleine ambre", () => {
    expect(rendre({ value: 3 })).toContain("fill-amber-400 text-amber-400")
  })

  it("saisie : zone tactile d'au moins 28 px par bouton", () => {
    const html = rendre({ value: null, onChange: () => {} })
    const boutons = html.match(/<button[^>]*>/g) ?? []
    expect(boutons).toHaveLength(5)
    for (const b of boutons) expect(b).toContain("h-7 w-7")
  })

  it("saisie : texte visible « Pas de note » sans valeur", () => {
    expect(rendre({ value: null, onChange: () => {} })).toContain("Pas de note")
  })

  it("saisie : texte visible « 4 sur 5 » avec une note", () => {
    expect(rendre({ value: 4, onChange: () => {} })).toContain("4 sur 5")
  })

  it("saisie : conserve aria-label et aria-pressed", () => {
    const html = rendre({ value: 1, onChange: () => {} })
    expect(html).toContain('aria-label="1 étoile"')
    expect(html).toContain('aria-label="2 étoiles"')
    expect(html).toContain('aria-pressed="true"')
    expect(html).toContain('aria-pressed="false"')
  })

  it("lecture : n'ajoute pas de texte de saisie", () => {
    const html = rendre({ value: 3 })
    expect(html).not.toContain("Pas de note")
    expect(html).not.toContain("sur 5")
  })
})
