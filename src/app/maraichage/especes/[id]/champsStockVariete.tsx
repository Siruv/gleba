"use client"

/**
 * Section « Graines et plants » du dialogue de variété : caractéristiques de la
 * variété (graines/gramme, prix), puis stock personnel (nombre de graines,
 * poids, plants). Aucune conversion n'est enregistrée entre ces champs ; le
 * repère en grammes est calculé à l'affichage et n'est jamais envoyé à l'API.
 * `items-end` aligne les zones de saisie même si un libellé passe sur deux
 * lignes sur écran étroit.
 *
 * Une variété avec lots a son nombre de graines en lecture seule (c'est la
 * somme de ses lots) : le champ garde sa place et sa hauteur, la mention
 * « Total de vos N lots », le lien vers les lots et celui vers leur historique passent sous la grille.
 * Sans lot, une aide propose d'en ajouter un ; si l'historique de la variété est conservé (lots supprimés),
 * « Aucun lot en stock. » et le lien « Voir l'historique » s'y ajoutent.
 */

import { useId } from "react"
import { ChampNombre } from "@/components/ui/champ-decimal"
import { Label } from "@/components/ui/label"
import { AideAjoutLot, MentionTotalLots } from "@/components/stocks/MentionsLots"
import { historiqueAccessible } from "@/lib/semences/liens-lots"
import { grainesParGrammeRetenues } from "@/lib/semences/calcul"
import { stockSemencesEffectifG } from "@/lib/semences/stock-effectif"

export interface ValeursStockVariete {
  nbGrainesG: string
  prixGraine: string
  stockGraines: string
  stockNbGraines: string
  stockPlants: string
}

/**
 * Le formulaire du dialogue est une copie de la variété prise à son ouverture :
 * relire la liste (après l'annulation d'un mouvement, par exemple) ne le met pas
 * à jour. Cette fonction reporte le nombre de graines RELU, et lui seul : les
 * autres champs, saisies en cours comprises, ne bougent pas. Variété introuvable :
 * le formulaire est rendu tel quel.
 */
export function avecStockNbGrainesRelu<T extends Pick<ValeursStockVariete, "stockNbGraines">>(
  valeurs: T,
  relue: { userStockNbGraines: number | null } | undefined,
): T {
  if (!relue) return valeurs
  return { ...valeurs, stockNbGraines: relue.userStockNbGraines?.toString() ?? "" }
}

interface PropsChampsStockVariete {
  valeurs: ValeursStockVariete
  onChange: (champ: keyof ValeursStockVariete, valeur: string) => void
  catalogueVerrouille?: boolean
  /** Nombre de lots de la variété pour le compte (`nbLots` de l'API) ; absent : aucun. */
  nbLots?: number
  /** Mouvements de la variété (`nbMouvements` de l'API) : sans lot, l'historique reste accessible s'il y en a ; absent : aucun. */
  nbMouvements?: number
  /** Variété ouverte ; `null` pour une variété pas encore créée (pas de lien vers ses lots). */
  varieteId?: string | null
  /** Nom de la variété ouverte, pour le titre de son historique. */
  nomVariete?: string
  /** Appelé après l'annulation d'un mouvement depuis l'historique. */
  onHistoriqueChange?: () => void
  especeNom?: string
}

/** « Repère : environ 0,11 g (35 graines à 325 graines/g), non enregistré. » ou null. */
function reperePoids(nbGrainesG: string, nbGraines: string, especeNom?: string): string | null {
  const stockNbGraines = parseFloat(nbGraines.replace(",", "."))
  const saisie = parseFloat(nbGrainesG.replace(",", "."))
  const nbGrainesVariete = Number.isNaN(saisie) ? null : saisie
  const grainesParGramme = grainesParGrammeRetenues(nbGrainesVariete, especeNom)
  const { grammes, source } = stockSemencesEffectifG({ stockNbGraines, nbGrainesG: grainesParGramme })
  if (source !== "estime" || grainesParGramme === null) return null
  const g = grammes.toLocaleString("fr-FR", { maximumFractionDigits: 2 })
  const n = stockNbGraines.toLocaleString("fr-FR")
  const gg = grainesParGramme.toLocaleString("fr-FR", { maximumFractionDigits: 2 })
  const origine = nbGrainesVariete === null ? ", valeur indicative de l'espèce" : ""
  return `Repère : environ ${g} g (${n} graine${stockNbGraines > 1 ? "s" : ""} à ${gg} graines/g${origine}), non enregistré.`
}

export function ChampsStockVariete({ valeurs, onChange, catalogueVerrouille = false, nbLots = 0, nbMouvements = 0, varieteId = null, nomVariete, onHistoriqueChange, especeNom }: PropsChampsStockVariete) {
  const avecLots = nbLots > 0
  const id = useId()
  const repere = reperePoids(valeurs.nbGrainesG, valeurs.stockNbGraines, especeNom)
  return (
    <fieldset className="space-y-4">
      <legend className="text-sm font-medium">Graines et plants</legend>

      <div className="space-y-2">
        <p className="text-xs font-medium">Caractéristiques de la variété</p>
        <fieldset disabled={catalogueVerrouille} className="grid grid-cols-2 items-end gap-4">
          <div>
            <Label htmlFor={`${id}-nbGrainesG`}>Graines/gramme</Label>
            <ChampNombre
              id={`${id}-nbGrainesG`}
              step="0.1"
              min="0"
              value={valeurs.nbGrainesG}
              onChange={(e) => onChange("nbGrainesG", e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor={`${id}-prixGraine`}>Prix graines (euro)</Label>
            <ChampNombre
              id={`${id}-prixGraine`}
              step="0.01"
              min="0"
              value={valeurs.prixGraine}
              onChange={(e) => onChange("prixGraine", e.target.value)}
            />
          </div>
        </fieldset>
        <p className="text-xs text-muted-foreground">
          Graines/gramme : sert aux calculs de quantité de semences. Prix : valeur de référence des graines, utilisée pour valoriser le stock au poids et estimer le coût des semences.
        </p>
        {catalogueVerrouille && (
          <p className="text-xs text-muted-foreground">
            Variété du catalogue : ses caractéristiques ne sont modifiables que par son auteur. Seuls vos stocks sont enregistrés ici.
          </p>
        )}
      </div>

      <div className="space-y-2">
        <p className="text-xs font-medium">Mon stock</p>
        <div className="grid grid-cols-3 items-end gap-4">
          <div>
            <Label htmlFor={`${id}-stockNbGraines`} title="Mon stock de graines, en nombre de graines">Nombre de graines</Label>
            <ChampNombre entier
              id={`${id}-stockNbGraines`}
              min="0"
              value={valeurs.stockNbGraines}
              onChange={(e) => onChange("stockNbGraines", e.target.value)}
              readOnly={avecLots}
              className={avecLots ? "bg-muted/50" : undefined}
            />
          </div>
          <div>
            <Label htmlFor={`${id}-stockGraines`} title="Mon stock de graines, en grammes">Poids (g)</Label>
            <ChampNombre
              id={`${id}-stockGraines`}
              step="0.1"
              min="0"
              value={valeurs.stockGraines}
              onChange={(e) => onChange("stockGraines", e.target.value)}
            />
          </div>
          <div>
            <Label htmlFor={`${id}-stockPlants`} title="Mes plants, en nombre de plants">Plants</Label>
            <ChampNombre entier
              id={`${id}-stockPlants`}
              min="0"
              value={valeurs.stockPlants}
              onChange={(e) => onChange("stockPlants", e.target.value)}
            />
          </div>
        </div>
        {avecLots && varieteId ? (
          <MentionTotalLots varieteId={varieteId} nomVariete={nomVariete ?? varieteId} nbLots={nbLots} onHistoriqueChange={onHistoriqueChange} />
        ) : (
          <>
            <p className="text-xs text-muted-foreground">
              Renseignez le nombre de graines, le poids, ou les deux. Ils sont indépendants : rien n&apos;est converti automatiquement.
            </p>
            {varieteId && historiqueAccessible(nbLots, nbMouvements) && (
              <MentionTotalLots varieteId={varieteId} nomVariete={nomVariete ?? varieteId} nbLots={0} onHistoriqueChange={onHistoriqueChange} />
            )}
            {varieteId && <AideAjoutLot varieteId={varieteId} />}
          </>
        )}
        {repere && <p className="text-xs text-muted-foreground">{repere}</p>}
      </div>
    </fieldset>
  )
}
