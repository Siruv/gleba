"use client"

/**
 * Champs du dialogue « Sortir des graines » : type en boutons radio visibles
 * (perte, don, vente, échange), quantité bornée par le reste du lot, date et une
 * ligne « À qui, pourquoi ? ». Une perte demande en plus sa cause (liste sans
 * recomptage ni erreur de saisie) et la ligne devient une précision. Le reste du lot est écrit en clair sous la
 * quantité ; au-delà, le texte d'alerte dit pourquoi le bouton reste grisé.
 */

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SelectNatif } from "@/components/ui/select-natif"
import { CAUSES_PERTE, type CodeCause } from "@/lib/semences/causes"
import { formaterReste, type LotListe } from "@/lib/semences/liste-lots"
import { etatSortie, TYPES_SORTIE_LOT, type SaisieSortie, type TypeSortieLot } from "@/lib/semences/mouvement-lot"
import { ChampDateMouvement } from "./champDateMouvement"
import { ChoixSegmente } from "./nouveau/choixSegmente"

export const MESSAGE_QUANTITE_TROP_GRANDE = "La quantité dépasse ce qui reste dans le lot."

interface PropsChampsSortieLot {
  lot: LotListe
  saisie: SaisieSortie
  onChange: (patch: Partial<SaisieSortie>) => void
}

export const AIDE_SORTIR_LOT =
  "Pour un don, une vente, un échange ou une perte dont vous connaissez la quantité. Pour corriger un stock après un recomptage, utilisez Ajuster le stock."

export function ChampsSortieLot({ lot, saisie, onChange }: PropsChampsSortieLot) {
  const reste = formaterReste(lot.quantiteRestante)
  const etat = etatSortie(lot.quantiteRestante, saisie.quantite)
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{AIDE_SORTIR_LOT}</p>
      <ChoixSegmente<TypeSortieLot>
        id="sortie-type"
        legende="Type de sortie"
        options={TYPES_SORTIE_LOT.map((t) => ({ valeur: t.valeur, libelle: t.libelle }))}
        valeur={saisie.type}
        onChange={(type) => onChange({ type })}
      />

      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="sortie-quantite">Quantité</Label>
        <div className="flex items-center gap-2">
          <Input
            id="sortie-quantite"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={9}
            className="h-11 sm:h-9"
            value={saisie.quantite}
            onChange={(e) => onChange({ quantite: e.target.value.replace(/\D/g, "").slice(0, 9) })}
            aria-describedby="sortie-quantite-aide"
          />
          <span className="text-sm text-muted-foreground">graines</span>
        </div>
        <p id="sortie-quantite-aide" className="text-xs text-muted-foreground">
          {`Il reste ${reste.nombre} ${reste.unite} dans ce lot.`}
        </p>
        {etat === "trop" && (
          <p role="alert" className="text-sm text-destructive">
            {MESSAGE_QUANTITE_TROP_GRANDE}
          </p>
        )}
      </div>

      <ChampDateMouvement id="sortie-date" value={saisie.date} onChange={(date) => onChange({ date })} />

      {saisie.type === "perte" && (
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="sortie-cause">Cause</Label>
          <SelectNatif
            id="sortie-cause"
            className="h-11 sm:h-9"
            value={saisie.cause}
            onChange={(e) => onChange({ cause: e.target.value as CodeCause })}
          >
            {CAUSES_PERTE.map((cause) => (
              <option key={cause.code} value={cause.code}>
                {cause.libelle}
              </option>
            ))}
          </SelectNatif>
        </div>
      )}

      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="sortie-motif">{saisie.type === "perte" ? "Précision (facultatif)" : "À qui, pourquoi ? (facultatif)"}</Label>
        <Input
          id="sortie-motif"
          type="text"
          autoComplete="off"
          maxLength={500}
          className="h-11 sm:h-9"
          value={saisie.motif}
          onChange={(e) => onChange({ motif: e.target.value })}
        />
      </div>
    </div>
  )
}
