"use client"

/**
 * Champs du dialogue « Ajuster le stock » (recomptage, comme Heirloom) : reste
 * actuel, nouvelle quantité, écart calculé, date, cause et précision. Rien n'est signalé
 * avant la première saisie ; à zéro d'écart, le texte « Rien à ajuster. » dit
 * pourquoi le bouton reste grisé.
 */

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SelectNatif } from "@/components/ui/select-natif"
import { Textarea } from "@/components/ui/textarea"
import { CAUSES_MOUVEMENT, type CodeCause } from "@/lib/semences/causes"
import { formaterReste, resteEnGrammes, type LotListe } from "@/lib/semences/liste-lots"
import {
  calculerEcart,
  etatAjustement,
  lectureEcart,
  lireQuantite,
  TEXTE_RIEN_A_AJUSTER,
  type SaisieAjustement,
  type TonEcart,
} from "@/lib/semences/mouvement-lot"
import { ChampDateMouvement } from "./champDateMouvement"

export const AIDE_NOUVELLE_QUANTITE = "Comptez les graines qui restent vraiment dans le sachet."

const COULEURS_ECART: Record<TonEcart, string> = {
  negatif: "text-red-700",
  positif: "text-green-700",
  nul: "text-muted-foreground",
}

interface PropsChampsAjusterLot {
  lot: LotListe
  saisie: SaisieAjustement
  onChange: (patch: Partial<SaisieAjustement>) => void
}

export const AIDE_AJUSTER_LOT =
  "À utiliser quand le stock réel ne correspond plus à ce que Gleba affiche : recomptage, perte, moisissure, germination ratée, erreur de saisie. Pour un don, une vente ou un échange, utilisez Sortir des graines."

export function ChampsAjusterLot({ lot, saisie, onChange }: PropsChampsAjusterLot) {
  const reste = formaterReste(lot.quantiteRestante)
  const quantite = lireQuantite(saisie.nouvelleQuantite)
  const grammes = quantite === null ? null : resteEnGrammes(quantite, lot.variete.nbGrainesG)
  const ecart = lectureEcart(calculerEcart(lot.quantiteRestante, saisie.nouvelleQuantite))
  const etat = etatAjustement(lot.quantiteRestante, saisie.nouvelleQuantite)
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">{AIDE_AJUSTER_LOT}</p>
      <p className="text-sm">
        {`Reste actuel : `}
        <strong>{`${reste.nombre} ${reste.unite}`}</strong>
      </p>

      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="ajuster-quantite">Nouvelle quantité</Label>
        <div className="flex items-center gap-2">
          <Input
            id="ajuster-quantite"
            type="text"
            inputMode="numeric"
            autoComplete="off"
            maxLength={9}
            className="h-11 sm:h-9"
            value={saisie.nouvelleQuantite}
            onChange={(e) => onChange({ nouvelleQuantite: e.target.value.replace(/\D/g, "").slice(0, 9) })}
            aria-describedby="ajuster-quantite-aide"
          />
          <span className="text-sm text-muted-foreground">graines</span>
        </div>
        {grammes && <p className="text-xs text-muted-foreground">{grammes}</p>}
        <p id="ajuster-quantite-aide" className="text-xs text-muted-foreground">
          {AIDE_NOUVELLE_QUANTITE}
        </p>
      </div>

      <div aria-live="polite" className="space-y-1">
        {ecart && <p className={`text-sm font-medium ${COULEURS_ECART[ecart.ton]}`}>{ecart.texte}</p>}
        {etat === "aucun_ecart" && <p className="text-sm text-muted-foreground">{TEXTE_RIEN_A_AJUSTER}</p>}
      </div>

      <ChampDateMouvement id="ajuster-date" value={saisie.date} onChange={(date) => onChange({ date })} />

      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="ajuster-cause">Cause</Label>
        <SelectNatif
          id="ajuster-cause"
          className="h-11 sm:h-9"
          value={saisie.cause}
          onChange={(e) => onChange({ cause: e.target.value as CodeCause })}
        >
          {CAUSES_MOUVEMENT.map((cause) => (
            <option key={cause.code} value={cause.code}>
              {cause.libelle}
            </option>
          ))}
        </SelectNatif>
      </div>

      <div className="min-w-0 space-y-1.5">
        <Label htmlFor="ajuster-precision">Précision (facultatif)</Label>
        <Textarea
          id="ajuster-precision"
          maxLength={500}
          rows={2}
          value={saisie.precision}
          onChange={(e) => onChange({ precision: e.target.value })}
        />
      </div>
    </div>
  )
}
