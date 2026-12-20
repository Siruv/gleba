import { createElement } from "react"
import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import type { LotListe } from "@/lib/semences/liste-lots"
import type { SaisieAjustement, SaisieSortie } from "@/lib/semences/mouvement-lot"
import { ChampsAjusterLot } from "./champsAjusterLot"
import { ChampsSortieLot } from "./champsSortieLot"
import { TableauLots } from "./tableauLots"

const rien = () => {}
const aujourdhui = new Date(2026, 11, 20)

function lot(patch: Partial<LotListe> = {}): LotListe {
  return {
    id: "l1",
    varieteId: "v1",
    origine: "achat",
    fournisseurId: "Biaugerme",
    numeroLot: "MR-22",
    reference: null,
    dateEntree: "2026-03-10T00:00:00.000Z",
    quantiteInitiale: 1500,
    quantiteRestante: 100,
    nbMouvements: 0,
    prixTotal: null,
    viabiliteMois: 24,
    dateLimite: "2028-03-10T00:00:00.000Z",
    bio: false,
    nonTraite: false,
    enrobe: false,
    traitement: null,
    notes: null,
    createdAt: "2026-03-10T08:00:00.000Z",
    variete: { id: "v1", nom: "Marmande", especeId: "Tomate", nbGrainesG: 300 },
    ...patch,
  }
}

const saisieAjustement = (patch: Partial<SaisieAjustement> = {}): SaisieAjustement => ({
  nouvelleQuantite: "",
  date: "20/12/2026",
  cause: "recomptage",
  precision: "",
  ...patch,
})
const ajuster = (patch: Partial<SaisieAjustement> = {}, lotAffiche = lot()) =>
  renderToStaticMarkup(createElement(ChampsAjusterLot, { lot: lotAffiche, saisie: saisieAjustement(patch), onChange: rien }))

describe("aide visible des dialogues de mouvement", () => {
  it("Ajuster le stock : quand l'utiliser, renvoi vers Sortir des graines", () => {
    expect(ajuster()).toContain(
      "À utiliser quand le stock réel ne correspond plus à ce que Gleba affiche : recomptage, perte, moisissure, germination ratée, erreur de saisie. Pour un don, une vente ou un échange, utilisez Sortir des graines.",
    )
  })
  it("Sortir des graines : quand l'utiliser, renvoi vers Ajuster le stock", () => {
    expect(sortir()).toContain(
      "Pour un don, une vente, un échange ou une perte dont vous connaissez la quantité. Pour corriger un stock après un recomptage, utilisez Ajuster le stock.",
    )
  })
})

describe("champs « Ajuster le stock »", () => {
  it("avant saisie : reste actuel, champ, aide et date du jour, aucun écart ni erreur", () => {
    const h = ajuster()
    expect(h).toContain("Reste actuel : <strong>100 graines</strong>")
    expect(h).toContain(">Nouvelle quantité</label>")
    expect(h).toContain("graines</span>")
    expect(h).toContain("Comptez les graines qui restent vraiment dans le sachet.")
    expect(h).toContain('value="20/12/2026"')
    expect(h).not.toContain("Écart")
    expect(h).not.toContain("Aucun écart")
    expect(h).not.toContain("Rien à ajuster.")
    expect(h).not.toContain('role="alert"')
  })
  it("écart négatif en rouge, avec le moins typographique", () => {
    const h = ajuster({ nouvelleQuantite: "88" })
    expect(h).toMatch(/text-red-[^"]*"[^>]*>Écart : −12 graines</)
  })
  it("écart positif en vert", () => {
    const h = ajuster({ nouvelleQuantite: "105" })
    expect(h).toMatch(/text-green-[^"]*"[^>]*>Écart : \+5 graines</)
  })
  it("zéro : « Aucun écart » en gris et « Rien à ajuster. » visible", () => {
    const h = ajuster({ nouvelleQuantite: "100" })
    expect(h).toMatch(/text-muted-foreground[^"]*"[^>]*>Aucun écart</)
    expect(h).toContain("Rien à ajuster.")
  })
  it("équivalent en g sous la nouvelle quantité, même règle que la vue Lots", () => {
    expect(ajuster({ nouvelleQuantite: "33" })).toContain("≈ 0,11 g")
    const sans = ajuster({ nouvelleQuantite: "33" }, lot({ variete: { id: "v1", nom: "Marmande", especeId: "Tomate", nbGrainesG: null } }))
    expect(sans).not.toContain("≈")
    expect(ajuster()).not.toContain("≈")
  })
  it("cause : liste des huit causes, Recomptage par défaut, précision en zone de texte facultative", () => {
    const h = ajuster()
    expect(h).toContain(">Cause</label>")
    expect(h).not.toContain(">Motif</label>")
    for (const c of ["Recomptage", "Moisissure ou humidité", "Germination ratée", "Ravageur (souris, insectes)", "Périmé (viabilité dépassée)", "Semé sans passer par Gleba", "Erreur de saisie", "Autre"]) {
      expect(h).toContain(`>${c}</option>`)
    }
    expect(h).toMatch(/<option value="recomptage" selected="">Recomptage<\/option>/)
    expect(h).toContain("Précision (facultatif)")
    expect(h).toContain("<textarea")
  })
  it("champs saisissables à 44 px sur mobile, quantité au clavier numérique", () => {
    const h = ajuster()
    expect(h).toContain('inputMode="numeric"')
    expect(h).toContain("h-11")
  })
  it("date : libellé et format", () => {
    const h = ajuster()
    expect(h).toContain(">Date</label>")
    expect(h).toContain('placeholder="JJ/MM/AAAA"')
  })
})

const saisieSortie = (patch: Partial<SaisieSortie> = {}): SaisieSortie => ({
  type: "perte",
  quantite: "",
  date: "20/12/2026",
  cause: "moisissure_humidite",
  motif: "",
  ...patch,
})
const sortir = (patch: Partial<SaisieSortie> = {}, lotAffiche = lot()) =>
  renderToStaticMarkup(createElement(ChampsSortieLot, { lot: lotAffiche, saisie: saisieSortie(patch), onChange: rien }))

describe("champs « Sortir des graines »", () => {
  it("quatre boutons radio visibles, Perte coché par défaut", () => {
    const h = sortir()
    expect(h.match(/type="radio"/g)).toHaveLength(4)
    for (const t of ["Perte", "Don", "Vente", "Échange"]) expect(h).toContain(`>${t}</span>`)
    expect(h).toMatch(/id="sortie-type-perte"[^>]*checked=""|checked=""[^>]*id="sortie-type-perte"/)
  })
  it("quantité avec le reste du lot en texte visible", () => {
    const h = sortir()
    expect(h).toContain(">Quantité</label>")
    expect(h).toContain("Il reste 100 graines dans ce lot.")
  })
  it("un seul reste : singulier", () => {
    expect(sortir({}, lot({ quantiteRestante: 1 }))).toContain("Il reste 1 graine dans ce lot.")
  })
  it("quantité trop grande : texte visible, pas seulement une infobulle", () => {
    const h = sortir({ quantite: "101" })
    expect(h).toContain("La quantité dépasse ce qui reste dans le lot.")
    expect(h).toContain('role="alert"')
  })
  it("aucune erreur avant saisie ni pour une quantité valide", () => {
    expect(sortir()).not.toContain("dépasse")
    expect(sortir({ quantite: "100" })).not.toContain("dépasse")
    expect(sortir()).not.toContain('role="alert"')
  })
  it("perte : cause (Moisissure ou humidité par défaut, sans Recomptage ni Erreur de saisie), ligne libre en précision", () => {
    const h = sortir()
    expect(h).toContain(">Cause</label>")
    expect(h).toMatch(/<option value="moisissure_humidite" selected="">Moisissure ou humidité<\/option>/)
    for (const c of ["Germination ratée", "Ravageur (souris, insectes)", "Périmé (viabilité dépassée)", "Semé sans passer par Gleba", "Autre"]) {
      expect(h).toContain(`>${c}</option>`)
    }
    expect(h).not.toContain(">Recomptage</option>")
    expect(h).not.toContain(">Erreur de saisie</option>")
    expect(h).toContain("Précision (facultatif)")
    expect(h).not.toContain("À qui, pourquoi ?")
    expect(h).toContain("h-11")
  })
  it("don, vente, échange : pas de cause, la ligne « À qui, pourquoi ? » reste telle quelle", () => {
    for (const type of ["don", "vente", "echange"] as const) {
      const h = sortir({ type })
      expect(h).not.toContain(">Cause</label>")
      expect(h).not.toContain("<select")
      expect(h).toContain("À qui, pourquoi ? (facultatif)")
    }
  })
  it("date et ligne « À qui, pourquoi ? » facultative", () => {
    const h = sortir({ type: "don" })
    expect(h).toContain(">Date</label>")
    expect(h).toContain("À qui, pourquoi ? (facultatif)")
    expect(h).toContain('value="20/12/2026"')
  })
})

describe("menu « Actions du lot »", () => {
  const rendre = (lots: LotListe[]) =>
    renderToStaticMarkup(
      createElement(TableauLots, {
        lots,
        nomEspece: (id: string) => id,
        aujourdhui,
        onModifier: rien,
        onSupprimer: rien,
        onAjuster: rien,
        onSortir: rien,
        onHistorique: rien,
      }),
    )
  it("le déclencheur garde son nom et une cible de 44 px sur mobile", () => {
    const h = rendre([lot()])
    expect(h).toContain('aria-label="Actions du lot Marmande #MR-22"')
    expect(h).toMatch(/h-11 w-11/)
  })
})
