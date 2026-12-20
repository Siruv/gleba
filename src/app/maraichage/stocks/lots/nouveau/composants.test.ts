import { createElement } from "react"
import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { nouvelleLigne, type EnteteSaisie, type LigneSaisie, type VarieteChoix } from "@/lib/semences/saisie-lots"
import { BandeauOptionsLots, AIDE_LOTS } from "./bandeauOptionsLots"
import { EnteteAjoutLots } from "./enteteAjoutLots"
import { GrilleLots } from "./grilleLots"
import { LigneLot } from "./ligneLot"

const rien = () => {}
const marmande: VarieteChoix = { id: "v1", nom: "Marmande", especeId: "Tomate", especeNom: "Tomate", nbGrainesG: 300 }
const coeur: VarieteChoix = { id: "v2", nom: "Cœur de bœuf", especeId: "Tomate", especeNom: "Tomate", nbGrainesG: null }
const varietes = [marmande, coeur]
const entete: EnteteSaisie = { origine: "achat", fournisseurId: "", date: "17/12/2026", reference: "" }

const ligneRemplie = (extra: Partial<LigneSaisie> = {}): LigneSaisie => ({
  ...nouvelleLigne("a"),
  especeTexte: "Tomate",
  especeId: "Tomate",
  varieteId: "v1",
  quantite: "100",
  ...extra,
})

function rendreEntete(nb: number, envoiEnCours = false) {
  return renderToStaticMarkup(createElement(EnteteAjoutLots, { nbLignesValides: nb, envoiEnCours, onCreer: rien }))
}
function rendreBandeau(patch: Partial<EnteteSaisie> = {}, fournisseurs: string[] = ["Agrosemens"]) {
  return renderToStaticMarkup(createElement(BandeauOptionsLots, { entete: { ...entete, ...patch }, fournisseurs, onChange: rien }))
}
function rendreLigne(ligne: LigneSaisie, extra: { erreurServeur?: string; validation?: { etat: "vide" | "valide" | "invalide"; erreur: string | null }; dateEntree?: string; erreurVisible?: boolean } = {}) {
  return renderToStaticMarkup(
    createElement(LigneLot, {
      ligne,
      numero: 1,
      varietes,
      especes: ["Tomate"],
      dateEntree: extra.dateEntree ?? "17/12/2026",
      validation: extra.validation ?? { etat: "valide", erreur: null },
      erreurServeur: extra.erreurServeur,
      erreurVisible: extra.erreurVisible,
      onChange: rien,
      onEspece: rien,
      onVariete: rien,
      onRetirer: rien,
    }),
  )
}

describe("en-tête de la page", () => {
  const html = rendreEntete(3)
  it("flèche de retour vers les stocks, titre, Annuler", () => {
    expect(html).toContain('href="/maraichage/stocks"')
    expect(html).toContain('aria-label="Retour aux stocks"')
    expect(html).toContain("<h1")
    expect(html).toContain(">Ajouter des lots de semences<")
    expect(html).toContain(">Annuler<")
  })
  it("un seul bouton plein « Créer N lots », Annuler en contour", () => {
    expect(html).toContain(">Créer 3 lots<")
    expect((html.match(/bg-primary text-primary-foreground/g) ?? []).length).toBe(1)
    const annuler = html.slice(html.lastIndexOf("<a", html.indexOf(">Annuler<")), html.indexOf(">Annuler<"))
    expect(annuler).toContain("border-input")
  })
  it("singulier à un lot ; désactivé à zéro lot et pendant l'envoi", () => {
    expect(rendreEntete(1)).toContain(">Créer 1 lot<")
    expect(rendreEntete(0)).toMatch(/<button[^>]*disabled=""[^>]*>Créer 0 lot</)
    expect(rendreEntete(2, true)).toMatch(/<button[^>]*disabled=""[^>]*>Créer 2 lots</)
    expect(html).not.toMatch(/<button[^>]*disabled=""[^>]*>Créer/)
  })
})

describe("bandeau d'options", () => {
  it("origine : quatre choix, Achat coché, valeurs de l'API en radio", () => {
    const html = rendreBandeau()
    for (const t of ["Achat", "Graines de ma ferme", "Échange", "Don reçu"]) expect(html).toContain(`>${t}<`)
    expect(html).toContain(">Origine<")
    expect(html).toMatch(/<input[^>]*id="origine-lots-achat"[^>]*checked=""/)
    for (const v of ["achat", "production", "echange", "don_recu"]) expect(html).toContain(`value="${v}"`)
  })
  it("fournisseur : liste de l'exploitation, optionnel", () => {
    const html = rendreBandeau()
    expect(html).toContain(">Fournisseur<")
    expect(html).toContain(">Aucun fournisseur<")
    expect(html).toContain(">Agrosemens<")
  })
  it("fournisseur masqué pour les graines de la ferme", () => {
    expect(rendreBandeau({ origine: "production" })).not.toContain(">Fournisseur<")
  })
  it("libellé de la date selon l'origine, obligatoire, au format français", () => {
    expect(rendreBandeau()).toContain(">Date d&#x27;achat<")
    expect(rendreBandeau({ origine: "production" })).toContain(">Date de récolte<")
    expect(rendreBandeau({ origine: "echange" })).toContain(">Date de réception<")
    expect(rendreBandeau({ origine: "don_recu" })).toContain(">Date de réception<")
    const html = rendreBandeau()
    expect(html).toMatch(/<input[^>]*id="date-lots"[^>]*required=""/)
    expect(html).toContain('value="17/12/2026"')
    expect(html).toContain('placeholder="JJ/MM/AAAA"')
  })
  it("date illisible : message relié au champ par aria-describedby", () => {
    const html = rendreBandeau({ date: "31/02/2026" })
    expect(html).toContain('aria-describedby="date-lots-erreur"')
    expect(html).toContain('id="date-lots-erreur"')
    expect(html).toContain("Indiquez une date valide (JJ/MM/AAAA).")
  })
  it("référence et ligne d'aide courte sous le bandeau", () => {
    const html = rendreBandeau()
    expect(html).toContain(">Référence<")
    expect(html).toContain("N° de facture ou de bon de livraison")
    expect(AIDE_LOTS).toBe(
      "Un lot, c'est un sachet ou un paquet de graines. Comptez en graines. Si vous avez pesé, choisissez g : Gleba convertit une seule fois, avec les graines par gramme de la variété.",
    )
    expect(html).toContain('<p class="text-xs text-muted-foreground">Un lot, c&#x27;est un sachet')
    expect(html.indexOf("Un lot, c&#x27;est")).toBeGreaterThan(html.indexOf("Référence"))
  })
  it("chaque champ a son label", () => {
    const html = rendreBandeau()
    for (const id of ["fournisseur-lots", "date-lots", "reference-lots"]) expect(html).toContain(`for="${id}"`)
  })
})

describe("ligne de saisie", () => {
  it("chaque champ a son label (désigné par for) et un identifiant unique", () => {
    const html = rendreLigne(ligneRemplie())
    for (const champ of ["espece", "variete", "quantite", "numero", "viabilite", "prix", "bio", "nonTraite", "enrobe"]) {
      expect(html, champ).toContain(`for="ligne-a-${champ}"`)
      expect(html, champ).toContain(`id="ligne-a-${champ}"`)
    }
    for (const t of ["Espèce", "Variété", "Quantité", "N° de lot", "Viabilité (mois)", "Prix du lot (euro)", "Bio", "Non traité", "Enrobé"]) {
      expect(html).toContain(`>${t}<`)
    }
  })
  it("ordre de tabulation logique : espèce, variété, quantité, unité, lot, viabilité, prix, cases, notes, retirer", () => {
    const html = rendreLigne(ligneRemplie())
    const ordre = ["ligne-a-espece", "ligne-a-variete", "ligne-a-quantite", "ligne-a-unite-graines", "ligne-a-numero", "ligne-a-viabilite", "ligne-a-prix", "ligne-a-bio", "ligne-a-nonTraite", "ligne-a-enrobe", "Notes", "Retirer la ligne 1"]
    const positions = ordre.map((m) => html.indexOf(`id="${m}"`) >= 0 ? html.indexOf(`id="${m}"`) : html.indexOf(m, html.indexOf("ligne-a-enrobe")))
    expect(positions.every((p) => p > 0)).toBe(true)
    expect([...positions].sort((a, b) => a - b)).toEqual(positions)
    expect(html).not.toMatch(/tabindex="[1-9]/i)
  })
  it("prix : libellé exact et aide, sans HT ni TTC", () => {
    const html = rendreLigne(ligneRemplie())
    expect(html).toContain(">Prix du lot (euro)<")
    expect(html).toContain(">tel que sur la facture<")
    expect(html).not.toMatch(/\bHT\b|\bTTC\b/)
  })
  it("unité : graines et g, g désactivé sans graines par gramme, avec sa description", () => {
    const avec = rendreLigne(ligneRemplie())
    expect(avec).toMatch(/<input[^>]*id="ligne-a-unite-g"(?![^>]*disabled)/)
    const sans = rendreLigne(ligneRemplie({ varieteId: "v2" }))
    expect(sans).toMatch(/<input[^>]*id="ligne-a-unite-g"[^>]*disabled=""/)
    expect(sans).toContain('aria-describedby="ligne-a-unite-g-info"')
    expect(sans).toContain("Renseignez les graines par gramme de la variété pour saisir en grammes.")
    expect(avec).not.toContain("Renseignez les graines par gramme")
  })
  it("g désactivé : texte d'aide visible, petit et gris, relié à la quantité par aria-describedby", () => {
    const sans = rendreLigne(ligneRemplie({ varieteId: "v2" }))
    expect(sans).toContain('<p id="ligne-a-unite-aide" class="text-xs text-muted-foreground">Renseignez les graines par gramme de la variété pour saisir en grammes.</p>')
    expect(sans).toMatch(/id="ligne-a-quantite"[^>]*aria-describedby="ligne-a-unite-aide"/)
    const avec = rendreLigne(ligneRemplie())
    expect(avec).not.toContain("ligne-a-unite-aide")
    expect(avec).not.toMatch(/id="ligne-a-quantite"[^>]*aria-describedby/)
    const sansVariete = rendreLigne(ligneRemplie({ varieteId: "" }))
    expect(sansVariete).not.toContain("ligne-a-unite-aide")
  })
  it("g désactivé et erreur : la quantité est décrite par le statut et par l'aide", () => {
    const html = rendreLigne(ligneRemplie({ varieteId: "v2" }), { erreurVisible: true, validation: { etat: "invalide", erreur: "Erreur." } })
    expect(html).toMatch(/id="ligne-a-quantite"[^>]*aria-describedby="ligne-a-statut ligne-a-unite-aide"/)
  })
  it("aperçu de conversion en gris sous le champ, seulement en grammes", () => {
    expect(rendreLigne(ligneRemplie({ unite: "g", quantite: "2" }))).toContain('<p class="text-xs text-muted-foreground">≈ 600 graines à 300 graines/g</p>')
    expect(rendreLigne(ligneRemplie())).not.toContain("≈")
  })
  it("aperçu de date limite sous la viabilité", () => {
    expect(rendreLigne(ligneRemplie({ viabiliteMois: "24" }))).toContain(">Limite : 12/2028<")
    expect(rendreLigne(ligneRemplie())).not.toContain("Limite :")
  })
  it("statut : « Non enregistré » sans erreur, message rouge relié aux champs sinon", () => {
    const ok = rendreLigne(ligneRemplie())
    expect(ok).toContain(">Non enregistré<")
    expect(ok).not.toContain("text-destructive")
    const ko = rendreLigne(ligneRemplie({ quantite: "0" }), { erreurVisible: true, validation: { etat: "invalide", erreur: "La quantité doit être supérieure à zéro." } })
    expect(ko).toMatch(/<p id="ligne-a-statut" class="[^"]*text-destructive[^"]*">La quantité doit être supérieure à zéro\.</)
    expect(ko).not.toContain(">Non enregistré<")
    expect(ko).toMatch(/id="ligne-a-quantite"[^>]*aria-describedby="ligne-a-statut"/)
  })
  const quantiteManquante = { etat: "invalide" as const, erreur: "Indiquez une quantité sous forme de nombre." }
  it("ligne vierge jamais touchée : « Non enregistré » en gris, pas d'erreur", () => {
    const html = rendreLigne(nouvelleLigne("a"), { validation: quantiteManquante })
    expect(html).toContain(">Non enregistré<")
    expect(html).not.toContain("Indiquez une quantité")
    expect(html).not.toContain("text-destructive")
    expect(html).not.toMatch(/id="ligne-a-quantite"[^>]*aria-describedby="ligne-a-statut"/)
  })
  it("ligne partielle non touchée (variété préremplie) : pas d'erreur", () => {
    const html = rendreLigne(ligneRemplie({ quantite: "" }), { validation: quantiteManquante })
    expect(html).toContain(">Non enregistré<")
    expect(html).not.toContain("text-destructive")
  })
  it("ligne partielle après saisie : l'erreur s'affiche en rouge", () => {
    const html = rendreLigne(ligneRemplie({ quantite: "" }), { validation: quantiteManquante, erreurVisible: true })
    expect(html).toContain(">Indiquez une quantité sous forme de nombre.<")
    expect(html).toContain("text-destructive")
  })
  it("ligne valide : « Non enregistré » même après saisie", () => {
    const html = rendreLigne(ligneRemplie(), { erreurVisible: true })
    expect(html).toContain(">Non enregistré<")
    expect(html).not.toContain("text-destructive")
  })
  it("l'erreur du serveur prime sur la validation locale", () => {
    const html = rendreLigne(ligneRemplie(), { erreurServeur: "Variété introuvable." })
    expect(html).toContain(">Variété introuvable.<")
    expect(html).not.toContain(">Non enregistré<")
  })
  it("retirer : bouton à libellé accessible", () => {
    expect(rendreLigne(ligneRemplie())).toContain('aria-label="Retirer la ligne 1"')
  })
  it("notes repliées : bouton fermé, aucune zone", () => {
    const html = rendreLigne(ligneRemplie())
    expect(html).toMatch(/<button[^>]*aria-expanded="false"[^>]*>.*Notes<\/button>/)
    expect(html).not.toContain("ligne-a-notes")
    expect(html).not.toContain("Produit de traitement")
  })
  it("notes dépliées : notes, et traitement seulement si « Non traité » est décoché", () => {
    const traite = rendreLigne(ligneRemplie({ notesOuvertes: true }))
    expect(traite).toMatch(/aria-expanded="true"/)
    expect(traite).toContain('for="ligne-a-notes"')
    expect(traite).toContain("Produit de traitement ou d&#x27;inoculation")
    expect(traite).toContain('for="ligne-a-traitement"')
    const nonTraite = rendreLigne(ligneRemplie({ notesOuvertes: true, nonTraite: true }))
    expect(nonTraite).toContain('for="ligne-a-notes"')
    expect(nonTraite).not.toContain("Produit de traitement")
  })
  it("variété : liste des variétés de l'espèce seulement, désactivée sans espèce", () => {
    const html = rendreLigne(ligneRemplie())
    expect(html).toContain(">Marmande<")
    expect(html).toContain(">Choisir une variété<")
    const sans = rendreLigne(ligneRemplie({ especeId: "", especeTexte: "", varieteId: "" }))
    expect(sans).toMatch(/<select[^>]*id="ligne-a-variete"[^>]*disabled=""/)
    expect(sans).not.toContain(">Marmande<")
  })
  it("mobile : carte empilée sans largeur fixe, grand écran : colonnes alignées sur l'en-tête", () => {
    const html = rendreLigne(ligneRemplie())
    expect(html).toContain("grid-cols-1")
    expect(html).toContain("xl:grid-cols-[")
    expect(html).toContain("min-w-0")
    expect(html).not.toMatch(/\bw-\[\d+px\]|min-w-\[\d+px\]/)
    expect(html).toContain(">Ligne 1<")
  })
})

describe("grille", () => {
  const rendreGrille = (lignes: LigneSaisie[], touchees: ReadonlySet<string> = new Set(), tentative = false) =>
    renderToStaticMarkup(
      createElement(GrilleLots, {
        lignes,
        varietes,
        dateEntree: "17/12/2026",
        erreursServeur: {},
        lignesTouchees: touchees,
        tentative,
        onChange: rien,
        onEspece: rien,
        onVariete: rien,
        onRetirer: rien,
        onAjouter: rien,
      }),
    )
  it("une ligne par paquet, en-tête de colonnes masqué aux lecteurs d'écran", () => {
    const html = rendreGrille([ligneRemplie(), ligneRemplie({ cle: "b" })])
    expect((html.match(/<li /g) ?? []).length).toBe(2)
    expect(html).toContain('aria-hidden="true" class="hidden')
    for (const t of ["Espèce", "Variété", "Quantité", "N° de lot", "Viabilité (mois)", "Prix du lot (euro)", "Bio", "Non traité", "Enrobé", "Notes", "Statut"]) {
      expect(html).toContain(`<span>${t}</span>`)
    }
  })
  it("le pied propose « + Ajouter une ligne » en contour, après les lignes", () => {
    const html = rendreGrille([nouvelleLigne("a")])
    expect(html).toContain(">+ Ajouter une ligne<")
    expect(html.indexOf("+ Ajouter une ligne")).toBeGreaterThan(html.lastIndexOf("</li>"))
    expect(html).toMatch(/<button[^>]*border-input[^>]*>\+ Ajouter une ligne</)
  })
  it("erreur de ligne : seulement après saisie dans la ligne ou après une tentative de création", () => {
    const partielle = ligneRemplie({ quantite: "" })
    expect(rendreGrille([partielle])).not.toContain("text-destructive")
    expect(rendreGrille([partielle], new Set(["a"]))).toContain("Indiquez une quantité sous forme de nombre.")
    expect(rendreGrille([partielle], new Set(), true)).toContain("Indiquez une quantité sous forme de nombre.")
    expect(rendreGrille([nouvelleLigne("a")], new Set(), true)).toContain(">Non enregistré<")
  })
  it("l'aide Bio / Non traité / Enrobé est visible une fois sous la grille", () => {
    const html = rendreGrille([ligneRemplie(), ligneRemplie({ cle: "b" })])
    expect((html.match(/Bio : semences issues d&#x27;un circuit bio ou paysan/g) ?? []).length).toBe(1)
    expect(html).toContain("Enrobé : graines enrobées (argile, pelliculage) pour faciliter le semis.")
  })
  it("une ligne vide au départ affiche « Non enregistré », pas d'erreur", () => {
    const html = rendreGrille([nouvelleLigne("a")])
    expect(html).toContain(">Non enregistré<")
    expect(html).not.toContain("text-destructive")
  })
})
