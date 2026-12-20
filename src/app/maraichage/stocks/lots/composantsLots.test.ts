import { createElement } from "react"
import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { formulaireDepuisLot } from "@/lib/semences/edition-lot"
import type { LotListe } from "@/lib/semences/liste-lots"
import { ChampsLot, MESSAGE_QUANTITE_FIGEE } from "./champsLot"
import { EtatChargementLots, EtatErreurLots, EtatTousEpuises, EtatVideLots, NoteLotsEpuisesMasques } from "./etatsLots"
import { FiltresLots } from "./filtresLots"
import { TableauLots } from "./tableauLots"

const rien = () => {}
const aujourdhui = new Date(2026, 11, 16)

function lot(patch: Partial<LotListe> & { id: string }): LotListe {
  return {
    varieteId: "v1",
    origine: "achat",
    fournisseurId: "Biaugerme",
    numeroLot: "MR-22",
    reference: null,
    dateEntree: "2026-03-10T00:00:00.000Z",
    quantiteInitiale: 1500,
    quantiteRestante: 1200,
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
const nomEspece = (id: string) => id

function tableau(lots: LotListe[]) {
  return renderToStaticMarkup(createElement(TableauLots, { lots, nomEspece, aujourdhui, onModifier: rien, onAjuster: rien, onSortir: rien, onHistorique: rien, onSupprimer: rien }))
}

describe("tableau des lots", () => {
  const html = tableau([lot({ id: "l1", bio: true, nonTraite: true })])

  it("colonnes dans l'ordre demandé", () => {
    const entetes = ["Variété", "Fournisseur", "N° de lot", "Date d&#x27;entrée", "Reste", "Date limite", "Origine", "Bio", "Non traité"]
    const positions = entetes.map((e) => html.indexOf(`>${e}</th>`))
    expect(positions.every((p) => p > -1)).toBe(true)
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
  })
  it("variété en gras avec l'espèce en gris dessous", () => {
    expect(html).toMatch(/<p class="font-medium">Marmande<\/p><p class="text-xs text-muted-foreground">Tomate<\/p>/)
  })
  it("n° de lot précédé de #, date d'entrée JJ/MM/AAAA", () => {
    expect(html).toContain(">#MR-22<")
    expect(html).toContain(">10/03/2026<")
  })
  it("reste : nombre en gras, unité en gris, équivalent en g en sous-ligne grise", () => {
    expect(html).toContain('<span class="font-semibold">1\u202f200</span>')
    expect(html).toContain('<span class="text-muted-foreground"> graines</span>')
    expect(html).toContain('<p class="text-xs text-muted-foreground">≈ 4 g</p>')
  })
  it("sans graines par gramme : pas de sous-ligne en g", () => {
    const h = tableau([lot({ id: "l2", variete: { id: "v1", nom: "Marmande", especeId: "Tomate", nbGrainesG: null } })])
    expect(h).not.toContain("≈")
  })
  it("pastilles Bio et Non traité ; tiret quand le lot ne l'est pas", () => {
    expect(html).toContain(">Bio</div>")
    expect(html).toContain(">Non traité</div>")
    const h = tableau([lot({ id: "l3" })])
    expect(h).not.toContain(">Bio</div>")
    expect(h).not.toContain(">Non traité</div>")
  })
  it("origine en pastille, Reprise reconnaissable, tiret sans n° de lot ni fournisseur", () => {
    const h = tableau([lot({ id: "l4", origine: "reprise", numeroLot: null, fournisseurId: null, dateLimite: null, viabiliteMois: null })])
    expect(h).toContain(">Reprise</div>")
    expect(h).not.toContain(">#")
    expect(h).not.toContain(">Achat<")
  })
  it("date limite : Bientôt et Dépassée en texte ET en couleur, rien au-delà de deux mois", () => {
    const bientot = tableau([lot({ id: "a", dateLimite: "2027-01-20T00:00:00.000Z" })])
    expect(bientot).toContain("20/01/2027")
    expect(bientot).toMatch(/amber[^"]*"[^>]*>Bientôt<\/div>/)
    const depassee = tableau([lot({ id: "b", dateLimite: "2026-11-30T00:00:00.000Z" })])
    expect(depassee).toMatch(/red[^"]*"[^>]*>Dépassée<\/div>/)
    const loin = tableau([lot({ id: "c" })])
    expect(loin).toContain("10/03/2028")
    expect(loin).not.toContain("Bientôt")
    expect(loin).not.toContain("Dépassée")
  })
  it("menu « ⋯ » par ligne, nommé pour les lecteurs d'écran", () => {
    expect(html).toContain('aria-label="Actions du lot Marmande #MR-22"')
  })
  it("une ligne par lot", () => {
    const h = tableau([lot({ id: "a" }), lot({ id: "b" })])
    expect(h.match(/<tr /g)).toHaveLength(3)
  })
})

describe("lots épuisés dans le tableau", () => {
  it("badge « Épuisé » gris à côté de « Reste », qui vaut 0 graine", () => {
    const h = tableau([lot({ id: "a", quantiteRestante: 0 })])
    expect(h).toContain('<span class="font-semibold">0</span><span class="text-muted-foreground"> graine</span>')
    expect(h).toMatch(/>Épuisé<\/div>/)
    expect(h).toMatch(/<div[^>]*bg-secondary[^>]*>Épuisé<\/div>/)
  })
  it("pas de badge pour un lot qui contient des graines", () => {
    expect(tableau([lot({ id: "a", quantiteRestante: 3 })])).not.toContain("Épuisé")
  })
  it("le menu du lot ne change pas : mêmes entrées, même ordre", () => {
    const h = tableau([lot({ id: "a", quantiteRestante: 0 })])
    expect(h).toContain("Actions du lot Marmande #MR-22")
  })
})

describe("états de la vue", () => {
  it("tous les lots épuisés et masqués : texte qui renvoie à l'interrupteur", () => {
    const h = renderToStaticMarkup(createElement(EtatTousEpuises))
    expect(h).toContain("Tous vos lots sont épuisés. Activez « Afficher les lots épuisés » pour les voir.")
  })
  it("compteur des lots épuisés masqués : visible en texte, absent à zéro", () => {
    expect(renderToStaticMarkup(createElement(NoteLotsEpuisesMasques, { nombre: 2 }))).toContain("2 lots épuisés masqués.")
    expect(renderToStaticMarkup(createElement(NoteLotsEpuisesMasques, { nombre: 1 }))).toContain("1 lot épuisé masqué.")
    expect(renderToStaticMarkup(createElement(NoteLotsEpuisesMasques, { nombre: 0 }))).toBe("")
  })
  it("vide : texte et bouton « Ajouter des lots » en contour vers la page d'ajout", () => {
    const h = renderToStaticMarkup(createElement(EtatVideLots))
    expect(h).toContain("Aucun lot pour l&#x27;instant. Ajoutez le premier sachet reçu.")
    expect(h).toContain('href="/maraichage/stocks/lots/nouveau"')
    expect(h).toContain(">Ajouter des lots<")
    expect(h).toContain("border-input")
  })
  it("erreur : message en alerte et bouton Réessayer", () => {
    const h = renderToStaticMarkup(createElement(EtatErreurLots, { message: "Impossible de charger les lots. Rechargez la page.", onReessayer: rien }))
    expect(h).toContain('role="alert"')
    expect(h).toContain("Impossible de charger les lots. Rechargez la page.")
    expect(h).toContain(">Réessayer<")
  })
  it("chargement : lecteur d'écran prévenu", () => {
    const h = renderToStaticMarkup(createElement(EtatChargementLots))
    expect(h).toContain('aria-busy="true"')
    expect(h).toContain("Chargement des lots")
  })
})

describe("filtres de la vue", () => {
  const options = { fournisseurs: ["Agrosemens", "Biaugerme"], especes: [{ id: "Tomate", nom: "Tomate" }] }
  const rendre = (varieteNom: string | null, epuises = false) =>
    renderToStaticMarkup(
      createElement(FiltresLots, {
        filtres: { recherche: "", fournisseurId: "", especeId: "", varieteId: varieteNom ? "v1" : "" },
        ...options,
        varieteNom,
        epuises,
        onChange: rien,
        onEpuisesChange: rien,
        onRetirerVariete: rien,
      }),
    )
  it("interrupteur « Afficher les lots épuisés » : libellé visible, éteint par défaut, cible de 44 px sur mobile", () => {
    const h = rendre(null)
    expect(h).toContain("Afficher les lots épuisés")
    expect(h).toContain('role="switch"')
    expect(h).toContain('aria-checked="false"')
    expect(h).toContain("min-h-11")
  })
  it("interrupteur allumé quand les lots épuisés sont affichés", () => {
    expect(rendre(null, true)).toContain('aria-checked="true"')
  })
  it("recherche, fournisseur et espèce", () => {
    const h = rendre(null)
    expect(h).toContain('aria-label="Rechercher dans les lots"')
    expect(h).toContain(">Tous les fournisseurs<")
    expect(h).toContain(">Toutes les espèces<")
    expect(h).toContain(">Biaugerme<")
    expect(h).not.toContain("Variété :")
  })
  it("filtre sur une variété (lien « Voir les lots ») : puce avec bouton pour le retirer", () => {
    const h = rendre("Marmande")
    expect(h).toContain("Variété : Marmande")
    expect(h).toContain('aria-label="Retirer le filtre sur la variété"')
  })
})

describe("champs du dialogue de modification", () => {
  const existant = lot({ id: "l1", bio: true, traitement: "Thirame", notes: "Sachet entamé" })
  const rendre = (patch = {}, lotAffiche = existant) =>
    renderToStaticMarkup(
      createElement(ChampsLot, {
        lot: lotAffiche,
        formulaire: { ...formulaireDepuisLot(lotAffiche), ...patch },
        fournisseurs: ["Agrosemens", "Biaugerme"],
        onChange: rien,
      }),
    )
  it("l'aide Bio / Non traité / Enrobé est visible sous les cases", () => {
    const h = rendre()
    expect(h).toContain("Bio : semences issues d&#x27;un circuit bio ou paysan, cochez Non traité si aucun traitement n&#x27;a été fait.")
    expect(h).toContain("Enrobé : graines enrobées (argile, pelliculage) pour faciliter le semis.")
    expect(h.indexOf("Bio : semences")).toBeGreaterThan(h.indexOf('for="lot-enrobe"'))
  })
  it("tous les champs demandés, avec le libellé et l'aide de la page d'ajout pour le prix", () => {
    const h = rendre()
    for (const libelle of ["Fournisseur", "N° de lot", "Référence", "Date d&#x27;entrée", "Viabilité (mois)", "Prix du lot (euro)", "Bio", "Non traité", "Enrobé", "Notes"]) {
      expect(h, libelle).toContain(`>${libelle}</label>`)
    }
    expect(h).toContain("tel que sur la facture")
  })
  it("date limite recalculée en lecture seule", () => {
    expect(rendre()).toContain("Date limite : 10/03/2028")
    expect(rendre({ viabiliteMois: "" })).toContain("Date limite : aucune")
  })
  it("quantité en lecture seule avec son explication, sans champ de saisie", () => {
    const h = rendre()
    expect(h).toContain("1\u202f200 graines")
    expect(h).toContain("La quantité d&#x27;un lot ne se modifie pas ici.")
    expect(MESSAGE_QUANTITE_FIGEE).toBe("La quantité d'un lot ne se modifie pas ici.")
    expect(h).not.toMatch(/id="[^"]*quantite[^"]*"/)
  })
  it("traitement visible seulement si « Non traité » est décoché", () => {
    expect(rendre()).toContain("Produit de traitement ou d&#x27;inoculation")
    expect(rendre({ nonTraite: true })).not.toContain("Produit de traitement ou d&#x27;inoculation")
  })
  it("fournisseur du lot gardé dans la liste même s'il n'est plus actif ; masqué pour des graines de la ferme", () => {
    expect(rendre({ fournisseurId: "Ancien" })).toContain(">Ancien<")
    expect(rendre({}, lot({ id: "p", origine: "production", fournisseurId: null }))).not.toContain(">Fournisseur</label>")
  })
})
