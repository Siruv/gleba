import { createElement } from "react"
import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import type { LotListe } from "@/lib/semences/liste-lots"
import type { SaisieAjustement } from "@/lib/semences/mouvement-lot"
import { ChampsAjusterLot } from "./champsAjusterLot"

const rien = () => {}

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
  motif: "recomptage",
  precision: "",
  ...patch,
})
const ajuster = (patch: Partial<SaisieAjustement> = {}, lotAffiche = lot()) =>
  renderToStaticMarkup(createElement(ChampsAjusterLot, { lot: lotAffiche, saisie: saisieAjustement(patch), onChange: rien }))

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
  it("motif : liste des cinq motifs et zone de texte facultative", () => {
    const h = ajuster()
    expect(h).toContain(">Motif</label>")
    for (const m of ["Recomptage", "Perte ou moisissure", "Germination ratée", "Erreur de saisie", "Autre"]) expect(h).toContain(`>${m}</option>`)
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
