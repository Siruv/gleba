"use client"

/**
 * Grille de saisie : en-tête de colonnes (grand écran seulement, masqué aux
 * lecteurs d'écran : chaque champ porte son propre libellé), une ligne par
 * paquet, puis « + Ajouter une ligne ».
 */

import { Button } from "@/components/ui/button"
import { AIDE_OPTIONS_TRAITEMENT } from "@/lib/semences/options-traitement"
import {
  validerLigne,
  type LigneSaisie,
  type VarieteChoix,
  optionsEspeces,
} from "@/lib/semences/saisie-lots"
import { GRILLE_COLONNES, LigneLot } from "./ligneLot"

export const COLONNES_GRILLE = [
  "Espèce",
  "Variété",
  "Quantité",
  "N° de lot",
  "Viabilité (mois)",
  "Prix du lot (euro)",
  "Bio",
  "Non traité",
  "Enrobé",
  "Notes",
  "Statut",
] as const

interface PropsGrilleLots {
  lignes: readonly LigneSaisie[]
  varietes: readonly VarieteChoix[]
  dateEntree: string
  /** Erreurs du serveur, par clé de ligne. */
  erreursServeur: Readonly<Record<string, string>>
  /** Clés des lignes où l'utilisateur a saisi quelque chose. */
  lignesTouchees: ReadonlySet<string>
  /** Une création a été tentée : les erreurs de toutes les lignes s'affichent. */
  tentative: boolean
  onChange: (cle: string, patch: Partial<LigneSaisie>) => void
  onEspece: (cle: string, texte: string) => void
  onVariete: (cle: string, varieteId: string) => void
  onRetirer: (cle: string) => void
  onAjouter: () => void
}

export function GrilleLots({
  lignes,
  varietes,
  dateEntree,
  erreursServeur,
  lignesTouchees,
  tentative,
  onChange,
  onEspece,
  onVariete,
  onRetirer,
  onAjouter,
}: PropsGrilleLots) {
  const especes = optionsEspeces(varietes)
  return (
    <section aria-label="Paquets de graines" className="space-y-3">
      <div
        aria-hidden="true"
        className={`hidden gap-x-3 border-b px-3 pb-2 text-xs font-medium text-muted-foreground xl:grid ${GRILLE_COLONNES}`}
      >
        {COLONNES_GRILLE.map((titre) => (
          <span key={titre}>{titre}</span>
        ))}
        <span />
      </div>
      <ul className="space-y-3 xl:space-y-0">
        {lignes.map((ligne, i) => (
          <LigneLot
            key={ligne.cle}
            ligne={ligne}
            numero={i + 1}
            varietes={varietes}
            especes={especes}
            dateEntree={dateEntree}
            validation={validerLigne(ligne, varietes)}
            erreurServeur={erreursServeur[ligne.cle]}
            erreurVisible={tentative || lignesTouchees.has(ligne.cle)}
            onChange={(patch) => onChange(ligne.cle, patch)}
            onEspece={(texte) => onEspece(ligne.cle, texte)}
            onVariete={(varieteId) => onVariete(ligne.cle, varieteId)}
            onRetirer={() => onRetirer(ligne.cle)}
          />
        ))}
      </ul>
      <p className="text-xs text-muted-foreground">{AIDE_OPTIONS_TRAITEMENT}</p>
      <Button type="button" variant="outline" size="sm" onClick={onAjouter}>
        + Ajouter une ligne
      </Button>
    </section>
  )
}
