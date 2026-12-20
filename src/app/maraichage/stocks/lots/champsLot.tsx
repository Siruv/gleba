"use client"

/**
 * Champs du dialogue « Modifier le lot ». Mêmes libellés et même aide que la
 * page « Ajouter des lots » (prix, viabilité, bio, non traité, enrobé). La
 * quantité est en lecture seule : elle se corrigera par un ajustement du stock.
 * La date limite est recalculée à l'écran, comme le fait le serveur.
 */

import { Checkbox } from "@/components/ui/checkbox"
import { ChampDecimal } from "@/components/ui/champ-decimal"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SelectNatif } from "@/components/ui/select-natif"
import { Textarea } from "@/components/ui/textarea"
import { AIDE_OPTIONS_TRAITEMENT, changerOptionTraitement } from "@/lib/semences/options-traitement"
import { dateLimiteCalculee, type FormulaireLot } from "@/lib/semences/edition-lot"
import { formaterReste, type LotListe } from "@/lib/semences/liste-lots"
import { fournisseurVisible } from "@/lib/semences/saisie-lots"

export const MESSAGE_QUANTITE_FIGEE = "La quantité d'un lot ne se modifie pas ici."

interface PropsChampsLot {
  lot: LotListe
  formulaire: FormulaireLot
  /** Fournisseurs actifs ; celui du lot est ajouté s'il n'en fait plus partie. */
  fournisseurs: readonly string[]
  onChange: (patch: Partial<FormulaireLot>) => void
}

export function ChampsLot({ lot, formulaire, fournisseurs, onChange }: PropsChampsLot) {
  const reste = formaterReste(lot.quantiteRestante)
  const limite = dateLimiteCalculee(formulaire.date, formulaire.viabiliteMois)
  const options =
    formulaire.fournisseurId && !fournisseurs.includes(formulaire.fournisseurId)
      ? [formulaire.fournisseurId, ...fournisseurs]
      : fournisseurs
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <div className="min-w-0 space-y-1">
        <p className="text-sm font-medium leading-none">Quantité</p>
        <p className="pt-1.5 text-sm">
          {reste.nombre} {reste.unite}
        </p>
        <p className="text-xs text-muted-foreground">{MESSAGE_QUANTITE_FIGEE}</p>
      </div>

      {fournisseurVisible(lot.origine) && (
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="lot-fournisseur">Fournisseur</Label>
          <SelectNatif
            id="lot-fournisseur"
            value={formulaire.fournisseurId}
            onChange={(e) => onChange({ fournisseurId: e.target.value })}
          >
            <option value="">Aucun fournisseur</option>
            {options.map((nom) => (
              <option key={nom} value={nom}>
                {nom}
              </option>
            ))}
          </SelectNatif>
        </div>
      )}

      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="lot-numero">N° de lot</Label>
        <Input
          id="lot-numero"
          type="text"
          maxLength={100}
          autoComplete="off"
          value={formulaire.numeroLot}
          onChange={(e) => onChange({ numeroLot: e.target.value })}
        />
      </div>

      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="lot-reference">Référence</Label>
        <Input
          id="lot-reference"
          type="text"
          maxLength={100}
          autoComplete="off"
          value={formulaire.reference}
          onChange={(e) => onChange({ reference: e.target.value })}
          aria-describedby="lot-reference-aide"
        />
        <p id="lot-reference-aide" className="text-xs text-muted-foreground">
          N° de facture ou de bon de livraison
        </p>
      </div>

      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="lot-date">Date d&apos;entrée</Label>
        <Input
          id="lot-date"
          type="text"
          inputMode="numeric"
          autoComplete="off"
          required
          placeholder="JJ/MM/AAAA"
          value={formulaire.date}
          onChange={(e) => onChange({ date: e.target.value })}
        />
      </div>

      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="lot-viabilite">Viabilité (mois)</Label>
        <ChampDecimal
          id="lot-viabilite"
          value={formulaire.viabiliteMois}
          onValeur={(viabiliteMois) => onChange({ viabiliteMois })}
          aria-describedby="lot-limite"
        />
        <p id="lot-limite" className="text-xs text-muted-foreground">
          Date limite : {limite ?? "aucune"}
        </p>
      </div>

      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="lot-prix">Prix du lot (euro)</Label>
        <ChampDecimal
          id="lot-prix"
          value={formulaire.prixTotal}
          onValeur={(prixTotal) => onChange({ prixTotal })}
          aria-describedby="lot-prix-aide"
        />
        <p id="lot-prix-aide" className="text-xs text-muted-foreground">
          tel que sur la facture
        </p>
      </div>

      <div className="min-w-0 space-y-2 sm:col-span-2">
        <div className="flex flex-wrap gap-x-5 gap-y-2">
          {(
            [
              ["bio", "Bio"],
              ["nonTraite", "Non traité"],
              ["enrobe", "Enrobé"],
            ] as const
          ).map(([champ, libelle]) => (
            <div key={champ} className="flex min-h-11 items-center gap-2 sm:min-h-0">
              <Checkbox
                id={`lot-${champ}`}
                checked={formulaire[champ]}
                onCheckedChange={(coche) => onChange(changerOptionTraitement(formulaire, champ, coche === true))}
              />
              <Label htmlFor={`lot-${champ}`} className="font-normal">
                {libelle}
              </Label>
            </div>
          ))}
        </div>
        <p className="text-xs text-muted-foreground">{AIDE_OPTIONS_TRAITEMENT}</p>
      </div>

      {!formulaire.nonTraite && (
        <div className="min-w-0 space-y-1.5 sm:col-span-2">
          <Label htmlFor="lot-traitement">Produit de traitement ou d&apos;inoculation</Label>
          <Input
            id="lot-traitement"
            type="text"
            maxLength={200}
            autoComplete="off"
            value={formulaire.traitement}
            onChange={(e) => onChange({ traitement: e.target.value })}
          />
        </div>
      )}

      <div className="min-w-0 space-y-1.5 sm:col-span-2">
        <Label htmlFor="lot-notes">Notes</Label>
        <Textarea
          id="lot-notes"
          maxLength={5000}
          rows={3}
          value={formulaire.notes}
          onChange={(e) => onChange({ notes: e.target.value })}
        />
      </div>
    </div>
  )
}
