import { describe, expect, it } from "vitest"
import { createElement } from "react"
import { renderToStaticMarkup } from "react-dom/server"

import { Star } from "@phosphor-icons/react/ssr"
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

  it("garde l'étoile pleine ambre, sans classe fill-*", () => {
    const html = rendre({ value: 3 })
    expect(html).toContain("text-amber-400")
    expect(html).not.toContain("fill-amber-400")
  })

  it("n'utilise aucune classe fill-* (le contour Phosphor vient du weight)", () => {
    for (const html of [rendre({ value: 2, onChange: () => {} }), rendre({ value: 2.5 }), rendre({ value: null, onChange: () => {} })]) {
      expect(html).not.toContain("fill-transparent")
      expect(html).not.toMatch(/class="[^"]*\bfill-/)
    }
  })

  it("étoile vide en weight regular (contour), étoile pleine en weight fill", () => {
    const chemin = (weight: "regular" | "fill") =>
      renderToStaticMarkup(createElement(Star, { weight })).match(/<path d="([^"]+)"/)![1]
    const contour = chemin("regular")
    const plein = chemin("fill")
    expect(contour).not.toBe(plein)

    const vides = rendre({ value: null, onChange: () => {} }).match(/<path d="[^"]+"/g) ?? []
    expect(vides).toHaveLength(5)
    for (const p of vides) expect(p).toBe(`<path d="${contour}"`)

    const mixte = rendre({ value: 2, onChange: () => {} }).match(/<path d="[^"]+"/g) ?? []
    expect(mixte.filter((p) => p === `<path d="${plein}"`)).toHaveLength(2)
    expect(mixte.filter((p) => p === `<path d="${contour}"`)).toHaveLength(3)

    const lecture = rendre({ value: 3 }).match(/<path d="[^"]+"/g) ?? []
    expect(lecture.filter((p) => p === `<path d="${contour}"`)).toHaveLength(5)
    expect(lecture.filter((p) => p === `<path d="${plein}"`)).toHaveLength(5)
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
