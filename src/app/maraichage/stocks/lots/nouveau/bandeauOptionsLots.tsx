"use client"

/**
 * Bandeau d'options communes à toutes les lignes : origine, fournisseur (sauf
 * graines de la ferme), date (libellé selon l'origine) et référence, puis une
 * ligne d'aide.
 */

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SelectNatif } from "@/components/ui/select-natif"
import {
  erreurEntete,
  fournisseurVisible,
  libelleDateEntree,
  ORIGINES_SAISIE,
  type EnteteSaisie,
} from "@/lib/semences/saisie-lots"
import { ChoixSegmente } from "./choixSegmente"

export const AIDE_LOTS =
  "Un lot, c'est un sachet ou un paquet de graines. Comptez en graines. Si vous avez pesé, choisissez g : Gleba convertit une seule fois, avec les graines par gramme de la variété."

interface PropsBandeauOptionsLots {
  entete: EnteteSaisie
  fournisseurs: readonly string[]
  onChange: (patch: Partial<EnteteSaisie>) => void
}

export function BandeauOptionsLots({ entete, fournisseurs, onChange }: PropsBandeauOptionsLots) {
  const erreurDate = erreurEntete(entete)
  return (
    <section aria-label="Options communes à toutes les lignes" className="space-y-2">
      <div className="grid gap-4 rounded-lg border bg-card p-4 md:grid-cols-2 xl:grid-cols-[auto_minmax(12rem,1fr)_minmax(9rem,12rem)_minmax(12rem,1fr)] xl:items-start">
        <ChoixSegmente
          id="origine-lots"
          legende="Origine"
          options={ORIGINES_SAISIE.map((o) => ({ valeur: o.valeur, libelle: o.libelle }))}
          valeur={entete.origine}
          onChange={(origine) => onChange({ origine })}
          className="md:col-span-2 xl:col-span-1"
        />
        {fournisseurVisible(entete.origine) && (
          <div className="min-w-0 space-y-1.5">
            <Label htmlFor="fournisseur-lots">Fournisseur</Label>
            <SelectNatif
              id="fournisseur-lots"
              value={entete.fournisseurId}
              onChange={(e) => onChange({ fournisseurId: e.target.value })}
            >
              <option value="">Aucun fournisseur</option>
              {fournisseurs.map((nom) => (
                <option key={nom} value={nom}>
                  {nom}
                </option>
              ))}
            </SelectNatif>
          </div>
        )}
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="date-lots">{libelleDateEntree(entete.origine)}</Label>
          <Input
            id="date-lots"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            required
            placeholder="JJ/MM/AAAA"
            value={entete.date}
            onChange={(e) => onChange({ date: e.target.value })}
            aria-invalid={erreurDate ? true : undefined}
            aria-describedby={erreurDate ? "date-lots-erreur" : undefined}
          />
          {erreurDate && (
            <p id="date-lots-erreur" className="text-xs text-destructive">
              {erreurDate}
            </p>
          )}
        </div>
        <div className="min-w-0 space-y-1.5">
          <Label htmlFor="reference-lots">Référence</Label>
          <Input
            id="reference-lots"
            type="text"
            maxLength={100}
            autoComplete="off"
            value={entete.reference}
            onChange={(e) => onChange({ reference: e.target.value })}
            aria-describedby="reference-lots-aide"
          />
          <p id="reference-lots-aide" className="text-xs text-muted-foreground">
            N° de facture ou de bon de livraison
          </p>
        </div>
      </div>
      <p className="text-xs text-muted-foreground">{AIDE_LOTS}</p>
    </section>
  )
}
