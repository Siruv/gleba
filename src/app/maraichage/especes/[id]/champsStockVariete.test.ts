import { createElement } from "react"
import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { avecStockNbGrainesRelu, ChampsStockVariete, type ValeursStockVariete } from "./champsStockVariete"

const vide: ValeursStockVariete = { nbGrainesG: "", prixGraine: "", unitePrixGraine: "", stockGraines: "", stockNbGraines: "", stockPlants: "" }

function rendre(valeurs: Partial<ValeursStockVariete> = {}, catalogueVerrouille = false, lots: { nbLots?: number; nbMouvements?: number; varieteId?: string | null; nomVariete?: string } = {}, especeNom?: string) {
  return renderToStaticMarkup(
    createElement(ChampsStockVariete, { valeurs: { ...vide, ...valeurs }, onChange: () => {}, catalogueVerrouille, especeNom, ...lots }),
  )
}

describe("section « Graines et plants » du dialogue de variété", () => {
  const html = rendre()

  it("titre de section et deux blocs, la variété avant le stock", () => {
    expect(html).toContain(">Graines et plants<")
    expect(html).toContain(">Caractéristiques de la variété<")
    expect(html).toContain(">Mon stock<")
    expect(html).not.toContain(">La variété<")
    expect(html.indexOf(">Caractéristiques de la variété<")).toBeLessThan(html.indexOf(">Mon stock<"))
  })
  it("sous-titres lisibles : text-xs font-medium, sans couleur atténuée, avec marge", () => {
    expect(html).toContain('<p class="text-xs font-medium">Caractéristiques de la variété</p>')
    expect(html).toContain('<p class="text-xs font-medium">Mon stock</p>')
  })
  it("aide sous le bloc variété : usage de graines/gramme et du prix, sans unité", () => {
    const aide = "Graines/gramme : sert aux calculs de quantité de semences. Prix : valeur de référence des graines, utilisée pour valoriser le stock au poids et estimer le coût des semences."
    expect(html).toContain(aide)
    expect(html.indexOf(aide)).toBeGreaterThan(html.indexOf(">Prix des graines<"))
    expect(html.indexOf(aide)).toBeLessThan(html.indexOf(">Mon stock<"))
    expect(aide).not.toMatch(/€|\/kg|\/1000|par kilo|vente/)
  })
  it("bloc variété : graines/gramme et prix inchangés", () => {
    expect(html).toContain(">Graines/gramme<")
    expect(html).toContain(">Prix des graines<")
  })
  it("prix : devise de l'exploitation, unité et avertissement", () => {
    const h = renderToStaticMarkup(
      createElement(ChampsStockVariete, { valeurs: { ...vide, prixGraine: "3" }, onChange: () => {}, devise: "XPF" }),
    )
    expect(h).toContain(">Prix des graines (F)<")
    expect(h).toContain(">Unité du prix<")
    expect(h).toContain("Sans unité, le prix est lu au kilo")
  })
  it("bloc stock : Nombre de graines avant Poids (g) puis Plants, sur une grille alignée en bas", () => {
    const i1 = html.indexOf(">Nombre de graines<")
    const i2 = html.indexOf(">Poids (g)<")
    const i3 = html.indexOf(">Plants<")
    expect(i1).toBeGreaterThan(-1)
    expect(i1).toBeLessThan(i2)
    expect(i2).toBeLessThan(i3)
    expect(html).toContain('class="grid grid-cols-3 items-end gap-4"')
    expect(html).toContain('title="Mon stock de graines, en grammes"')
    expect(html.match(/<input/g)).toHaveLength(5)
  })
  it("aide d'une ligne sous le bloc stock", () => {
    expect(html).toContain("Renseignez le nombre de graines, le poids, ou les deux. Ils sont indépendants : rien n&#x27;est converti automatiquement.")
  })
  it("repère en grammes : valeur exacte pour 35 graines à 325 graines/g", () => {
    expect(rendre({ nbGrainesG: "325", stockNbGraines: "35" })).toContain(
      "Repère : environ 0,11 g (35 graines à 325 graines/g), non enregistré.",
    )
  })
  it("repère : décimales françaises, milliers et singulier", () => {
    expect(rendre({ nbGrainesG: "2,5", stockNbGraines: "1000" })).toContain(
      "Repère : environ 400 g (1\u202f000 graines à 2,5 graines/g), non enregistré.",
    )
    expect(rendre({ nbGrainesG: "2", stockNbGraines: "1" })).toContain("environ 0,5 g (1 graine à 2 graines/g)")
  })
  it("repère : sans graines/g sur la variété, valeur indicative de l'espèce, signalée", () => {
    expect(rendre({ stockNbGraines: "500" }, false, {}, "Radis")).toContain(
      "Repère : environ 5 g (500 graines à 100 graines/g, valeur indicative de l&#x27;espèce), non enregistré.",
    )
  })
  it.each([
    ["graines/g vide", { nbGrainesG: "", stockNbGraines: "35" }],
    ["nombre de graines vide", { nbGrainesG: "325", stockNbGraines: "" }],
    ["graines/g à zéro", { nbGrainesG: "0", stockNbGraines: "35" }],
    ["nombre de graines à zéro", { nbGrainesG: "325", stockNbGraines: "0" }],
  ])("pas de repère : %s", (_cas, valeurs) => {
    expect(rendre(valeurs)).not.toContain("Repère")
  })
  it("chaque champ a un nom accessible, avec des identifiants uniques entre deux instances", () => {
    const deux = renderToStaticMarkup(
      createElement(
        "div",
        null,
        ...[1, 2].map((cle) => createElement(ChampsStockVariete, { key: cle, valeurs: vide, onChange: () => {} })),
      ),
    )
    const ids = [...deux.matchAll(/<input[^>]* id="([^"]+)"/g)].map((m) => m[1])
    const cibles = [...deux.matchAll(/<label[^>]* for="([^"]+)"/g)].map((m) => m[1])
    expect(ids).toHaveLength(10)
    expect(new Set(ids).size).toBe(10)
    expect(cibles.filter((c) => c !== "variete-unite-prix")).toEqual(ids)
  })
  it("catalogue verrouillé : champs de la variété désactivés et message conservé, stock non désactivé", () => {
    const h = rendre({}, true)
    expect(h).toContain("Variété du catalogue : ses caractéristiques ne sont modifiables que par son auteur. Seuls vos stocks sont enregistrés ici.")
    expect(h).toMatch(/<fieldset disabled=""[^>]*>/)
    expect(html).not.toContain("Variété du catalogue")
    expect(html).not.toContain('disabled=""')
    expect(h.match(/disabled=""/g)).toHaveLength(1)
  })
  describe("lots de semences", () => {
    const aideSansLot = "Vous suivez des sachets ? Ajoutez un lot : fournisseur, numéro de lot et date limite sont gardés."
    const texte = (h: string) => h.replace(/<[^>]+>/g, "")

    it("variété AVEC lots : nombre de graines en lecture seule, total des lots et lien « Voir les lots »", () => {
      const h = rendre({ stockNbGraines: "1200" }, false, { nbLots: 3, varieteId: "v1" })
      expect(h).toContain("Total de vos 3 lots")
      expect(h).toContain('href="/maraichage/stocks?vue=lots&amp;variete=v1"')
      expect(h).toMatch(/<input[^>]*readonly=""[^>]*value="1200"|<input[^>]*value="1200"[^>]*readonly=""/)
      expect(h.match(/readonly=""/g)).toHaveLength(1)
      expect(texte(h)).not.toContain("Vous suivez des sachets")
    })
    it("variété AVEC lots : « Voir l'historique » à côté de « Voir les lots »", () => {
      const h = rendre({ stockNbGraines: "1200" }, false, { nbLots: 3, varieteId: "v1", nomVariete: "Marmande" })
      expect(h).toContain("Voir l&#x27;historique</button>")
      expect(rendre({}, false, { nbLots: 0, varieteId: "v1", nomVariete: "Marmande" })).not.toContain("historique")
    })
    it("variété AVEC lots : poids et plants restent saisissables, l'alignement de la grille est inchangé", () => {
      const h = rendre({ stockNbGraines: "1200" }, false, { nbLots: 2, varieteId: "v1" })
      expect(h).toContain('class="grid grid-cols-3 items-end gap-4"')
      expect(h.match(/<input/g)).toHaveLength(5)
      expect(h.indexOf("Total de vos 2 lots")).toBeGreaterThan(h.indexOf(">Plants<"))
      expect(h).not.toContain('disabled=""')
    })
    it("variété SANS lot : le champ reste tel quel, avec l'aide discrète et le lien vers la page d'ajout", () => {
      const h = rendre({}, false, { nbLots: 0, varieteId: "v1" })
      expect(h).not.toContain("readonly")
      expect(texte(h)).toContain(aideSansLot)
      expect(h).toContain('href="/maraichage/stocks/lots/nouveau?variete=v1"')
      expect(h).toContain("Renseignez le nombre de graines, le poids, ou les deux.")
      expect(h).not.toContain("Total de vos")
    })
    it("variété SANS lot mais AVEC historique : « Aucun lot en stock. » et le lien, nombre de graines toujours saisissable", () => {
      const h = rendre({ stockNbGraines: "0" }, false, { nbLots: 0, nbMouvements: 3, varieteId: "v1", nomVariete: "Marmande" })
      expect(texte(h)).toContain("Aucun lot en stock. Voir l&#x27;historique")
      expect(h).toContain("Voir l&#x27;historique</button>")
      expect(h).not.toContain("Total de v")
      expect(h).not.toContain("readonly")
      expect(texte(h)).toContain("Renseignez le nombre de graines, le poids, ou les deux.")
    })
    it("variété sans lot et sans mouvement : ni mention ni lien d'historique", () => {
      const h = rendre({}, false, { nbLots: 0, nbMouvements: 0, varieteId: "v1", nomVariete: "Marmande" })
      expect(h).not.toContain("Aucun lot en stock.")
      expect(h).not.toContain("historique")
    })
    it("nouvelle variété (pas encore d'identifiant) ou usage sans lots : rien en plus", () => {
      expect(texte(rendre({}, false, { nbLots: 0, varieteId: null }))).not.toContain("Vous suivez des sachets")
      expect(texte(rendre())).not.toContain("Vous suivez des sachets")
      expect(rendre()).not.toContain("Total de vos")
    })
    it("catalogue verrouillé : le total des lots et l'aide restent affichés, le stock reste hors du verrou", () => {
      const h = rendre({}, true, { nbLots: 0, varieteId: "v1" })
      expect(texte(h)).toContain(aideSansLot)
      expect(h.match(/disabled=""/g)).toHaveLength(1)
    })
  })
})

describe("nombre de graines relu après un changement des lots (dialogue d'historique)", () => {
  // Le formulaire est une COPIE de la variété prise à l'ouverture : relire la liste ne la touche pas.
  const ouvert: ValeursStockVariete = { ...vide, nbGrainesG: "325", stockNbGraines: "70", stockGraines: "12", stockPlants: "5" }

  it("remplace le nombre de graines par la valeur relue (annulation d'un mouvement : 70 devient 100)", () => {
    expect(avecStockNbGrainesRelu(ouvert, { userStockNbGraines: 100 }).stockNbGraines).toBe("100")
  })
  it("ne touche à aucun autre champ, saisies en cours comprises", () => {
    expect(avecStockNbGrainesRelu({ ...ouvert, stockPlants: "9" }, { userStockNbGraines: 100 })).toEqual({
      nbGrainesG: "325",
      prixGraine: "",
      stockGraines: "12",
      stockNbGraines: "100",
      stockPlants: "9",
      unitePrixGraine: "",
    })
  })
  it("une valeur relue à zéro s'affiche 0, une valeur absente vide le champ", () => {
    expect(avecStockNbGrainesRelu(ouvert, { userStockNbGraines: 0 }).stockNbGraines).toBe("0")
    expect(avecStockNbGrainesRelu(ouvert, { userStockNbGraines: null }).stockNbGraines).toBe("")
  })
  it("variété introuvable à la relecture : formulaire inchangé", () => {
    expect(avecStockNbGrainesRelu(ouvert, undefined)).toBe(ouvert)
  })
})

describe("graines à date dépassée sous le nombre de graines", () => {
  const html = (grainesDepassees?: number) =>
    renderToStaticMarkup(createElement(ChampsStockVariete, {
      valeurs: { ...vide, stockNbGraines: "100" }, onChange: () => {}, catalogueVerrouille: false, nbLots: 2, varieteId: "v1", grainesDepassees,
    }))
  it("mention quand il y en a, rien sinon", () => {
    expect(html(30)).toContain("dont 30 à date dépassée")
    expect(html(0)).not.toContain("à date dépassée")
    expect(html()).not.toContain("à date dépassée")
  })
})
