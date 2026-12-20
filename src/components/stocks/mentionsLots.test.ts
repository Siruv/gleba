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

describe("aide « Ajoutez un lot »", () => {
  const h = renderToStaticMarkup(createElement(AideAjoutLot, { varieteId: "v1" }))
  it("la phrase complète, le lien sur « Ajoutez un lot »", () => {
    expect(h).toContain("Vous suivez des sachets ? ")
    expect(h).toContain('href="/maraichage/stocks/lots/nouveau?variete=v1"')
    expect(h).toContain(">Ajoutez un lot</a>")
    expect(h.replace(/<[^>]+>/g, "")).toBe("Vous suivez des sachets ? Ajoutez un lot : fournisseur, numéro de lot et date limite sont gardés.")
  })
})
