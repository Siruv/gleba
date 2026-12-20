import { createElement } from "react"
import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { AideAjoutLot, MentionTotalLots } from "./MentionsLots"

describe("mention « Total de vos N lots »", () => {
  const h = renderToStaticMarkup(createElement(MentionTotalLots, { varieteId: "v1", nomVariete: "Marmande", nbLots: 3 }))
  it("le total et le lien vers la vue Lots filtrée", () => {
    expect(h).toContain("Total de vos 3 lots")
    expect(h).toContain('href="/maraichage/stocks?vue=lots&amp;variete=v1"')
    expect(h).toContain(">Voir les lots</a>")
  })
  it("« Voir l'historique » : un bouton discret, à côté du lien, cible de 44 px sur mobile", () => {
    expect(h).toMatch(/<button type="button"[^>]*class="[^"]*min-h-11[^"]*"[^>]*>Voir l&#x27;historique<\/button>/)
    expect(h.indexOf("Voir les lots")).toBeLessThan(h.indexOf("Voir l&#x27;historique"))
    expect(h).not.toContain("Historique : Marmande")
  })
  it("texte discret", () => {
    expect(h).toContain("text-xs text-muted-foreground")
  })
})

describe("mention d'une variété sans lot mais avec historique", () => {
  const h = renderToStaticMarkup(createElement(MentionTotalLots, { varieteId: "v1", nomVariete: "Marmande", nbLots: 0 }))
  it("« Aucun lot en stock. » suivi du bouton « Voir l'historique », sans total ni lien vers les lots", () => {
    expect(h.replace(/<[^>]+>/g, "")).toBe("Aucun lot en stock. Voir l&#x27;historique")
    expect(h).toContain("Voir l&#x27;historique</button>")
    expect(h).not.toContain("Total de")
    expect(h).not.toContain("Voir les lots")
  })
})

describe("aide « Ajoutez un lot »", () => {
  const h = renderToStaticMarkup(createElement(AideAjoutLot, { varieteId: "v1" }))
  it("la phrase complète, le lien sur « Ajoutez un lot »", () => {
    expect(h).toContain("Vous suivez des sachets ? ")
    expect(h).toContain('href="/maraichage/stocks/lots/nouveau?variete=v1"')
    expect(h).toContain(">Ajoutez un lot</a>")
    expect(h.replace(/<[^>]+>/g, "")).toBe("Vous suivez des sachets ? Ajoutez un lot : fournisseur, numéro de lot et date limite sont gardés.")
  })
})
