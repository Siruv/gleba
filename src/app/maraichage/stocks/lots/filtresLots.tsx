"use client"

/**
 * Filtres de la vue « Lots » : recherche, fournisseur, espèce, interrupteur des lots
 * épuisés (masqués par défaut). Quand l'écran
 * est ouvert depuis un lien « Voir les lots » (`?variete=`), une puce rappelle
 * la variété filtrée et permet de la retirer.
 */

import { useId } from "react"
import { Search, X } from "lucide-react"
import { Input } from "@/components/ui/input"
import { SelectNatif } from "@/components/ui/select-natif"
import { Switch } from "@/components/ui/switch"
import type { FiltresListeLots } from "@/lib/semences/liste-lots"

interface PropsFiltresLots {
  filtres: FiltresListeLots
  fournisseurs: readonly string[]
  especes: ReadonlyArray<{ id: string; nom: string }>
  /** Nom de la variété filtrée par l'URL, ou `null` sans ce filtre. */
  varieteNom: string | null
  /** Vrai : les lots épuisés (reste à zéro) sont affichés. */
  epuises: boolean
  onChange: (patch: Partial<FiltresListeLots>) => void
  onEpuisesChange: (epuises: boolean) => void
  onRetirerVariete: () => void
}

export function FiltresLots({ filtres, fournisseurs, especes, varieteNom, epuises, onChange, onEpuisesChange, onRetirerVariete }: PropsFiltresLots) {
  const idEpuises = useId()
  return (
    <div className="mb-4 flex flex-wrap items-center gap-3">
      <div className="relative w-full max-w-sm">
        <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" aria-hidden="true" />
        <Input
          type="search"
          aria-label="Rechercher dans les lots"
          placeholder="Rechercher dans les lots..."
          value={filtres.recherche}
          onChange={(e) => onChange({ recherche: e.target.value })}
          className="pl-9"
        />
      </div>
      <div className="w-full sm:w-52">
        <SelectNatif
          aria-label="Filtrer par fournisseur"
          value={filtres.fournisseurId}
          onChange={(e) => onChange({ fournisseurId: e.target.value })}
        >
          <option value="">Tous les fournisseurs</option>
          {fournisseurs.map((nom) => (
            <option key={nom} value={nom}>
              {nom}
            </option>
          ))}
        </SelectNatif>
      </div>
      <div className="w-full sm:w-52">
        <SelectNatif
          aria-label="Filtrer par espèce"
          value={filtres.especeId}
          onChange={(e) => onChange({ especeId: e.target.value })}
        >
          <option value="">Toutes les espèces</option>
          {especes.map((espece) => (
            <option key={espece.id} value={espece.id}>
              {espece.nom}
            </option>
          ))}
        </SelectNatif>
      </div>
      <label htmlFor={idEpuises} className="flex min-h-11 cursor-pointer items-center gap-2 text-sm sm:min-h-9">
        <Switch id={idEpuises} checked={epuises} onCheckedChange={onEpuisesChange} />
        Afficher les lots épuisés
      </label>
      {varieteNom && (
        <span className="inline-flex items-center gap-1 rounded-md border bg-card py-1 pl-2.5 pr-1 text-sm">
          Variété : {varieteNom}
          <button
            type="button"
            aria-label="Retirer le filtre sur la variété"
            onClick={onRetirerVariete}
            className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <X className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </span>
      )}
    </div>
  )
}
