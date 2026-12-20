"use client"

/**
 * Une ligne de la grille « Ajouter des lots » : un paquet de graines.
 *
 * Un seul balisage pour les deux présentations. Sous 1 280 px la ligne est une
 * carte empilée (libellés visibles, deux colonnes dès `md`) ; au-delà, une
 * rangée d'un tableau aéré dont les colonnes suivent `GRILLE_COLONNES`, les
 * libellés passant dans l'en-tête de colonnes (ils restent lus par les lecteurs
 * d'écran, classe `xl:sr-only`). `min-w-0` partout : aucun défilement
 * horizontal de la page à 375 px.
 */

import { ChevronDown, ChevronRight, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { ChampDecimal } from "@/components/ui/champ-decimal"
import { Combobox } from "@/components/ui/combobox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SelectNatif } from "@/components/ui/select-natif"
import { Textarea } from "@/components/ui/textarea"
import { MESSAGE_GRAINES_G_REQUIS } from "@/lib/semences/lots"
import { changerOptionTraitement } from "@/lib/semences/options-traitement"
import {
  apercuConversion,
  apercuDateLimite,
  varietePourLigne,
  type LigneSaisie,
  type ValidationLigne,
  type VarieteChoix,
} from "@/lib/semences/saisie-lots"
import { ChoixSegmente } from "./choixSegmente"

/** Colonnes du tableau (grand écran), partagées par l'en-tête et les lignes. */
export const GRILLE_COLONNES =
  "xl:grid-cols-[minmax(8rem,1.3fr)_minmax(8rem,1.3fr)_minmax(11rem,1.4fr)_minmax(5.5rem,0.7fr)_minmax(6rem,0.8fr)_minmax(6.5rem,0.8fr)_3rem_4.5rem_3rem_5.5rem_minmax(7rem,1fr)_2.5rem]"

export const STATUT_NON_ENREGISTRE = "Non enregistré"

interface PropsLigneLot {
  ligne: LigneSaisie
  /** Rang de la ligne à l'écran, à partir de 1. */
  numero: number
  varietes: readonly VarieteChoix[]
  especes: readonly string[]
  /** Date d'entrée telle que saisie, pour l'aperçu de la date limite. */
  dateEntree: string
  validation: ValidationLigne
  /** Erreur renvoyée par le serveur pour cette ligne, prioritaire sur la validation locale. */
  erreurServeur?: string | null
  /** Vrai après une saisie dans la ligne ou une tentative de création : sinon l'erreur locale reste muette. */
  erreurVisible?: boolean
  onChange: (patch: Partial<LigneSaisie>) => void
  onEspece: (texte: string) => void
  onVariete: (varieteId: string) => void
  onRetirer: () => void
}

const libelleChamp = "xl:sr-only"

export function LigneLot({
  ligne,
  numero,
  varietes,
  especes,
  dateEntree,
  validation,
  erreurServeur,
  erreurVisible = false,
  onChange,
  onEspece,
  onVariete,
  onRetirer,
}: PropsLigneLot) {
  const id = `ligne-${ligne.cle}`
  const variete = varietePourLigne(ligne, varietes)
  const varietesEspece = varietes
    .filter((v) => ligne.especeId !== "" && v.especeId === ligne.especeId)
    .sort((a, b) => a.nom.localeCompare(b.nom, "fr"))
  const grammesPossibles = typeof variete?.nbGrainesG === "number" && variete.nbGrainesG > 0
  const erreur = erreurServeur ?? (erreurVisible ? validation.erreur : null)
  const idStatut = `${id}-statut`
  const decritPar = erreur ? idStatut : undefined
  // Sans graines par gramme, le « g » grisé s'explique aussi à l'écran (l'info-bulle ne se lit pas au toucher).
  const aideUnite = ligne.varieteId !== "" && variete !== undefined && !grammesPossibles
  const idAideUnite = `${id}-unite-aide`
  const decritQuantite = [decritPar, aideUnite ? idAideUnite : undefined].filter(Boolean).join(" ") || undefined
  const conversion = apercuConversion(ligne, variete)
  const limite = apercuDateLimite(dateEntree, ligne.viabiliteMois)
  const idNotes = `${id}-notes`

  return (
    <li
      className={`grid grid-cols-1 gap-3 rounded-lg border bg-card p-4 md:grid-cols-2 xl:items-start xl:gap-x-3 xl:rounded-none xl:border-0 xl:border-b xl:bg-transparent xl:px-3 xl:py-5 ${GRILLE_COLONNES}`}
    >
      <p className="text-xs font-medium text-muted-foreground md:col-span-2 xl:hidden">Ligne {numero}</p>

      <div className="min-w-0 space-y-1.5">
        <Label htmlFor={`${id}-espece`} className={libelleChamp}>
          Espèce
        </Label>
        <Combobox
          id={`${id}-espece`}
          value={ligne.especeTexte}
          onValueChange={onEspece}
          options={especes.map((nom) => ({ value: nom, label: nom }))}
          placeholder="Choisir une espèce"
          emptyMessage="Aucune espèce trouvée"
        />
      </div>

      <div className="min-w-0 space-y-1.5">
        <Label htmlFor={`${id}-variete`} className={libelleChamp}>
          Variété
        </Label>
        <SelectNatif
          id={`${id}-variete`}
          value={ligne.varieteId}
          disabled={ligne.especeId === ""}
          onChange={(e) => onVariete(e.target.value)}
          aria-describedby={decritPar}
        >
          <option value="">{ligne.especeId === "" ? "Choisissez d'abord une espèce" : "Choisir une variété"}</option>
          {varietesEspece.map((v) => (
            <option key={v.id} value={v.id}>
              {v.nom}
            </option>
          ))}
        </SelectNatif>
      </div>

      <div className="min-w-0 space-y-1.5">
        <Label htmlFor={`${id}-quantite`} className={libelleChamp}>
          Quantité
        </Label>
        <div className="flex items-center gap-2">
          <ChampDecimal
            id={`${id}-quantite`}
            className="min-w-0 flex-1"
            value={ligne.quantite}
            onValeur={(quantite) => onChange({ quantite })}
            aria-describedby={decritQuantite}
          />
          <ChoixSegmente
            id={`${id}-unite`}
            legende="Unité de la quantité"
            legendeMasquee
            options={[
              { valeur: "graines", libelle: "graines" },
              {
                valeur: "g",
                libelle: "g",
                desactive: !grammesPossibles,
                infoBulle: grammesPossibles ? undefined : MESSAGE_GRAINES_G_REQUIS,
              },
            ]}
            valeur={ligne.unite}
            onChange={(unite) => onChange({ unite })}
            className="shrink-0"
          />
        </div>
        {aideUnite && (
          <p id={idAideUnite} className="text-xs text-muted-foreground">
            {MESSAGE_GRAINES_G_REQUIS}
          </p>
        )}
        {conversion && <p className="text-xs text-muted-foreground">{conversion}</p>}
      </div>

      <div className="min-w-0 space-y-1.5">
        <Label htmlFor={`${id}-numero`} className={libelleChamp}>
          N° de lot
        </Label>
        <Input
          id={`${id}-numero`}
          type="text"
          maxLength={100}
          autoComplete="off"
          value={ligne.numeroLot}
          onChange={(e) => onChange({ numeroLot: e.target.value })}
        />
      </div>

      <div className="min-w-0 space-y-1.5">
        <Label htmlFor={`${id}-viabilite`} className={libelleChamp}>
          Viabilité (mois)
        </Label>
        <ChampDecimal
          id={`${id}-viabilite`}
          value={ligne.viabiliteMois}
          onValeur={(viabiliteMois) => onChange({ viabiliteMois })}
          aria-describedby={decritPar}
        />
        {limite && <p className="text-xs text-muted-foreground">{limite}</p>}
      </div>

      <div className="min-w-0 space-y-1.5">
        <Label htmlFor={`${id}-prix`} className={libelleChamp}>
          Prix du lot (euro)
        </Label>
        <ChampDecimal
          id={`${id}-prix`}
          value={ligne.prixTotal}
          onValeur={(prixTotal) => onChange({ prixTotal })}
          aria-describedby={decritPar ? `${decritPar} ${id}-prix-aide` : `${id}-prix-aide`}
        />
        <p id={`${id}-prix-aide`} className="text-xs text-muted-foreground">
          tel que sur la facture
        </p>
      </div>

      <div className="flex flex-wrap gap-x-5 gap-y-2 md:col-span-2 xl:contents">
        {(
          [
            ["bio", "Bio"],
            ["nonTraite", "Non traité"],
            ["enrobe", "Enrobé"],
          ] as const
        ).map(([champ, libelle]) => (
          <div key={champ} className="flex min-h-11 items-center gap-2 xl:h-9 xl:min-h-0 xl:justify-center">
            <Checkbox
              id={`${id}-${champ}`}
              checked={ligne[champ]}
              onCheckedChange={(coche) => onChange(changerOptionTraitement(ligne, champ, coche === true))}
            />
            <Label htmlFor={`${id}-${champ}`} className={`font-normal ${libelleChamp}`}>
              {libelle}
            </Label>
          </div>
        ))}
      </div>

      <div className="xl:flex xl:h-9 xl:items-center">
        <Button
          type="button"
          variant="ghost"
          size="sm"
          aria-expanded={ligne.notesOuvertes}
          aria-controls={ligne.notesOuvertes ? idNotes : undefined}
          onClick={() => onChange({ notesOuvertes: !ligne.notesOuvertes })}
        >
          {ligne.notesOuvertes ? <ChevronDown aria-hidden="true" /> : <ChevronRight aria-hidden="true" />}
          Notes
        </Button>
      </div>

      <div className="flex items-start justify-between gap-2 md:col-span-2 xl:contents">
        <p
          id={idStatut}
          className={`min-w-0 flex-1 break-words text-sm xl:pt-2 ${erreur ? "text-destructive" : "text-muted-foreground"}`}
        >
          {erreur ?? STATUT_NON_ENREGISTRE}
        </p>
        <Button type="button" variant="ghost" size="icon" aria-label={`Retirer la ligne ${numero}`} onClick={onRetirer}>
          <X aria-hidden="true" />
        </Button>
      </div>

      {ligne.notesOuvertes && (
        <div id={idNotes} className="grid min-w-0 gap-3 md:col-span-2 xl:col-span-full xl:grid-cols-2">
          {!ligne.nonTraite && (
            <div className="min-w-0 space-y-1.5">
              <Label htmlFor={`${id}-traitement`}>Produit de traitement ou d&apos;inoculation</Label>
              <Input
                id={`${id}-traitement`}
                type="text"
                maxLength={200}
                autoComplete="off"
                value={ligne.traitement}
                onChange={(e) => onChange({ traitement: e.target.value })}
              />
            </div>
          )}
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor={`${id}-notes`}>Notes</Label>
            <Textarea
              id={`${id}-notes`}
              maxLength={5000}
              rows={2}
              value={ligne.notes}
              onChange={(e) => onChange({ notes: e.target.value })}
            />
          </div>
        </div>
      )}
    </li>
  )
}
