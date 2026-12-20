import { createElement } from "react"
import { describe, expect, it } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"
import { derniersMouvementsParLot, type FiltreHistorique, type MouvementHistorique } from "@/lib/semences/historique"
import { ContenuHistorique } from "./historiqueLot"
import { TableauLots } from "./tableauLots"
import type { LotListe } from "@/lib/semences/liste-lots"

const rien = () => {}

function mouvement(patch: Partial<MouvementHistorique> = {}): MouvementHistorique {
  return {
    id: "m1",
    lotId: "l1",
    lotNumero: null,
    varieteId: "v1",
    date: "2026-03-10T00:00:00.000Z",
    type: "perte",
    variation: -10,
    resteApres: 90,
    cause: null,
    motif: null,
    notes: null,
    createdAt: "2026-03-10T08:00:00.000Z",
    lot: { id: "l1", numeroLot: "MR-22", reference: null, variete: { id: "v1", nom: "Marmande" } },
    ...patch,
  }
}

// Du plus récent au plus ancien, comme le rend le serveur.
const liste = [
  mouvement({ id: "m3", type: "ajustement", variation: 35, resteApres: 125, motif: "Recomptage", createdAt: "2026-03-12T08:00:00.000Z", date: "2026-03-12T00:00:00.000Z" }),
  mouvement({ id: "m2", type: "don", variation: -10, resteApres: 90, motif: "Voisin", notes: "Sachet entamé", createdAt: "2026-03-11T08:00:00.000Z", date: "2026-03-11T00:00:00.000Z" }),
  mouvement({ id: "m1", type: "ajustement", variation: 0, resteApres: 100, createdAt: "2026-03-10T08:00:00.000Z" }),
]

function rendu(patch: Record<string, unknown> = {}) {
  const mouvements = (patch.mouvements as MouvementHistorique[] | undefined) ?? liste
  return renderToStaticMarkup(
    createElement(ContenuHistorique, {
      mouvements,
      filtre: "tous" as FiltreHistorique,
      cause: "",
      avecLot: false,
      derniers: derniersMouvementsParLot(mouvements),
      aConfirmer: null,
      envoiEnCours: false,
      erreur: null,
      succes: null,
      onFiltre: rien,
      onCause: rien,
      onDemander: rien,
      onRefuser: rien,
      onConfirmer: rien,
      ...patch,
    }),
  )
}

describe("historique : aide du filtre Ajustements", () => {
  const AIDE = "Un ajustement corrige le stock après un recomptage, une perte ou une erreur de saisie."
  it("visible seulement quand le filtre Ajustements est actif", () => {
    expect(rendu({ filtre: "ajustement" })).toContain(AIDE)
    expect(rendu({ filtre: "tous" })).not.toContain(AIDE)
    expect(rendu({ filtre: "don" })).not.toContain(AIDE)
  })
})

describe("historique : état vide", () => {
  it("lot sans mouvement : texte visible, pas de puces", () => {
    const h = rendu({ mouvements: [] })
    expect(h).toContain("Aucun mouvement pour ce lot.")
    expect(h).not.toContain("Tous")
    expect(h).not.toContain("Annuler ce mouvement")
  })
  it("variété sans mouvement", () => {
    expect(rendu({ mouvements: [], avecLot: true })).toContain("Aucun mouvement pour cette variété.")
  })
})

describe("historique : liste", () => {
  it("date, type, variation signée, reste, motif et notes sur une ligne", () => {
    const h = rendu()
    expect(h).toContain("12/03/2026")
    expect(h).toContain(">Ajustement<")
    expect(h).toContain(">Don<")
    expect(h).toContain("Reste : 90")
    expect(h).toContain("Voisin · Sachet entamé")
    expect(h).toContain("Recomptage")
  })
  it("+ en vert, − en rouge, zéro en gris : le signe est dans le texte", () => {
    const h = rendu()
    expect(h).toMatch(/text-green-[^"]*"[^>]*>\+35 graines</)
    expect(h).toMatch(/text-red-[^"]*"[^>]*>−10 graines</)
    expect(h).toMatch(/text-muted-foreground[^"]*"[^>]*>0 graine</)
  })
  it("l'ordre reçu est gardé (le plus récent d'abord)", () => {
    const h = rendu()
    expect(h.indexOf("12/03/2026")).toBeLessThan(h.indexOf("11/03/2026"))
    expect(h.indexOf("11/03/2026")).toBeLessThan(h.indexOf("10/03/2026"))
  })
  it("mode lot : pas de colonne Lot", () => {
    expect(rendu()).not.toContain("Lot : #MR-22")
  })
  it("mode variété : le lot est nommé sur chaque ligne", () => {
    const h = rendu({ avecLot: true })
    expect(h.match(/Lot : #MR-22/g)).toHaveLength(3)
  })
  it("mode variété : une ligne de lot sans numéro affiche « Lot sans numéro », jamais « Lot : - »", () => {
    const sansNumero = liste.map((m) => ({ ...m, lot: { ...m.lot, numeroLot: null } }))
    const h = rendu({ avecLot: true, mouvements: sansNumero })
    expect(h.match(/Lot sans numéro/g)).toHaveLength(3)
    expect(h).not.toContain("Lot : -")
  })
})

describe("historique : filtre", () => {
  it("sept puces, la courante est pressée, défilement horizontal sur mobile, passage à la ligne dès sm, cibles de 44 px", () => {
    const h = rendu({ filtre: "don" })
    for (const l of ["Tous", "Entrées", "Pertes", "Dons", "Ventes", "Échanges", "Ajustements"]) expect(h).toContain(`>${l}<`)
    expect(h.match(/aria-pressed="true"/g)).toHaveLength(1)
    expect(h).toMatch(/aria-pressed="true"[^>]*>Dons</)
    expect(h).toContain("overflow-x-auto")
    expect(h).toContain("sm:flex-wrap")
    expect(h).toContain("sm:overflow-visible")
    expect(h).toContain("whitespace-nowrap")
    expect(h).toContain("h-11")
  })
  it("filtre actif : seules les lignes du type", () => {
    const h = rendu({ filtre: "don" })
    expect(h).toContain("Voisin")
    expect(h).not.toContain("Recomptage")
  })
  it("filtre sans résultat : texte dédié, les puces restent", () => {
    const h = rendu({ filtre: "vente" })
    expect(h).toContain("Aucun mouvement de ce type.")
    expect(h).toContain(">Tous<")
  })
})

describe("historique : cause", () => {
  const causes = [
    mouvement({ id: "c1", type: "perte", cause: "moisissure_humidite", motif: "Sachet humide", createdAt: "2026-03-12T08:00:00.000Z" }),
    mouvement({ id: "c2", type: "ajustement", variation: 5, cause: "recomptage", createdAt: "2026-03-11T08:00:00.000Z" }),
    mouvement({ id: "c3", type: "don", motif: "Voisin", createdAt: "2026-03-10T08:00:00.000Z" }),
  ]
  it("la ligne montre la cause en libellé avant la précision", () => {
    const h = rendu({ mouvements: causes })
    expect(h).toContain("Moisissure ou humidité · Sachet humide")
    expect(h).toContain("Recomptage")
  })
  it("liste déroulante « Toutes les causes » visible pour Tous, Pertes et Ajustements, pas pour les autres types", () => {
    for (const filtre of ["tous", "perte", "ajustement"]) {
      const h = rendu({ mouvements: causes, filtre })
      expect(h).toContain('aria-label="Filtrer par cause"')
      expect(h).toContain(">Toutes les causes</option>")
    }
    for (const filtre of ["entree", "don", "vente", "echange"]) {
      expect(rendu({ mouvements: causes, filtre })).not.toContain("Toutes les causes")
    }
  })
  it("cible de 44 px sur mobile, texte visible plutôt qu'une infobulle", () => {
    const h = rendu({ mouvements: causes })
    expect(h).toMatch(/<select[^>]*aria-label="Filtrer par cause"[^>]*class="[^"]*h-11|<select[^>]*class="[^"]*h-11[^"]*"[^>]*aria-label="Filtrer par cause"/)
    expect(h).not.toContain("title=")
  })
  it("pour Pertes : la liste adaptée, sans Recomptage", () => {
    const h = rendu({ mouvements: causes, filtre: "perte" })
    expect(h).toContain(">Moisissure ou humidité</option>")
    expect(h).not.toContain(">Recomptage</option>")
  })
  it("cause choisie : seules ses lignes, texte dédié si aucune", () => {
    const h = rendu({ mouvements: causes, cause: "recomptage" })
    expect(h).toContain("Recomptage")
    expect(h).not.toContain("Sachet humide")
    expect(rendu({ mouvements: causes, cause: "ravageur" })).toContain("Aucun mouvement pour cette cause.")
  })
})

describe("historique : mouvement détaché", () => {
  const detaches = [
    mouvement({ id: "d1", lotId: null, lot: null, lotNumero: "MR-22", createdAt: "2026-03-12T08:00:00.000Z" }),
    mouvement({ id: "d2", lotId: null, lot: null, lotNumero: null, createdAt: "2026-03-11T08:00:00.000Z" }),
  ]
  it("mode variété : « Lot supprimé #n° » à la place de « Lot : … », « Lot supprimé » sans numéro", () => {
    const h = rendu({ mouvements: detaches, avecLot: true })
    expect(h).toContain("Lot supprimé #MR-22")
    expect(h).toContain(">Lot supprimé<")
    expect(h).not.toContain("Lot : ")
    expect(h).not.toContain("Lot sans numéro")
  })
  it("aucun bouton d'annulation sur un mouvement détaché", () => {
    expect(rendu({ mouvements: detaches, avecLot: true })).not.toContain("Annuler ce mouvement")
  })
})

describe("historique : annulation", () => {
  it("le bouton n'existe que sur le dernier mouvement du lot", () => {
    const h = rendu()
    expect(h.match(/Annuler ce mouvement/g)).toHaveLength(1)
    expect(h.indexOf("Annuler ce mouvement")).toBeLessThan(h.indexOf("11/03/2026"))
  })
  it("filtré, le dernier du lot reste le seul annulable (pas celui du filtre)", () => {
    expect(rendu({ filtre: "don" })).not.toContain("Annuler ce mouvement")
  })
  it("mode variété : un bouton par lot", () => {
    const deux = [
      mouvement({ id: "a", lotId: "l1", createdAt: "2026-03-12T08:00:00.000Z" }),
      mouvement({ id: "b", lotId: "l2", createdAt: "2026-03-11T08:00:00.000Z", lot: { id: "l2", numeroLot: null, reference: null, variete: { id: "v1", nom: "Marmande" } } }),
    ]
    expect(rendu({ mouvements: deux, avecLot: true }).match(/Annuler ce mouvement/g)).toHaveLength(2)
  })
  it("confirmation : texte visible, un seul bouton plein, le bouton d'annulation s'efface", () => {
    const h = rendu({ aConfirmer: "m3" })
    expect(h).toContain("Le mouvement sera annulé et les 35 graines seront retirées du lot.")
    expect(h).toContain("Confirmer l&#x27;annulation")
    expect(h).toContain("Garder le mouvement")
    expect(h).not.toContain("Annuler ce mouvement")
    expect(h.match(/<button[^>]*class="[^"]*\bbg-(?:primary|destructive)(?![\w/-])/g) ?? []).toHaveLength(1)
  })
  it("succès en texte ; erreur du serveur telle quelle", () => {
    expect(rendu({ succes: "Mouvement annulé. Reste du lot : 100 graines." })).toMatch(/role="status"[^>]*>Mouvement annulé\. Reste du lot : 100 graines\./)
    expect(rendu({ erreur: "Le lot vient d'être modifié : rechargez et recommencez." })).toContain('role="alert"')
  })
  it("aucune erreur avant action", () => {
    expect(rendu()).not.toContain('role="alert"')
    expect(rendu()).not.toContain('role="status"')
  })
})

describe("menu des lots", () => {
  it("l'entrée Historique est dans le menu rendu du tableau", () => {
    const lot: LotListe = {
      id: "l1", varieteId: "v1", origine: "achat", fournisseurId: null, numeroLot: "MR-22", reference: null,
      dateEntree: "2026-03-10T00:00:00.000Z", quantiteInitiale: 100, quantiteRestante: 100, nbMouvements: 0, prixTotal: null,
      viabiliteMois: null, dateLimite: null, bio: false, nonTraite: false, enrobe: false, traitement: null, notes: null,
      createdAt: "2026-03-10T08:00:00.000Z", variete: { id: "v1", nom: "Marmande", especeId: "Tomate", nbGrainesG: null },
    }
    const h = renderToStaticMarkup(
      createElement(TableauLots, { lots: [lot], nomEspece: () => "Tomate", onModifier: rien, onAjuster: rien, onSortir: rien, onHistorique: rien, onSupprimer: rien }),
    )
    expect(h).toContain("Actions du lot Marmande #MR-22")
  })
})
