"use client"

/**
 * Dialogue « Modifier le lot » (même composant Dialog que le dialogue de
 * variété). Enregistrement par `PATCH /api/semences/lots/[id]` ; l'erreur du
 * serveur s'affiche dans le dialogue et la saisie reste intacte.
 */

import * as React from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { formulaireDepuisLot, validerFormulaireLot, type FormulaireLot } from "@/lib/semences/edition-lot"
import { libelleNumeroLot, type LotListe } from "@/lib/semences/liste-lots"
import { ChampsLot } from "./champsLot"
import { modifierLotApi } from "./chargementLots"

interface PropsDialogueLot {
  /** Le lot à modifier ; `null` : dialogue fermé. */
  lot: LotListe | null
  fournisseurs: readonly string[]
  nomEspece: (especeId: string) => string
  onOpenChange: (ouvert: boolean) => void
  /** Appelé après un enregistrement réussi, avant la fermeture. */
  onEnregistre: () => void | Promise<void>
}

interface PropsCorps extends Omit<PropsDialogueLot, "lot"> {
  lot: LotListe
}

function CorpsDialogueLot({ lot, fournisseurs, nomEspece, onOpenChange, onEnregistre }: PropsCorps) {
  const [formulaire, setFormulaire] = React.useState<FormulaireLot>(() => formulaireDepuisLot(lot))
  const [erreur, setErreur] = React.useState<string | null>(null)
  const [envoiEnCours, setEnvoiEnCours] = React.useState(false)

  const enregistrer = async (e: React.FormEvent) => {
    e.preventDefault()
    if (envoiEnCours) return
    setErreur(null)
    const lu = validerFormulaireLot(formulaire)
    if (!lu.ok) {
      setErreur(lu.erreur)
      return
    }
    setEnvoiEnCours(true)
    try {
      const resultat = await modifierLotApi(lot.id, lu.corps)
      if (!resultat.ok) {
        setErreur(resultat.error)
        return
      }
      await onEnregistre()
      onOpenChange(false)
    } finally {
      setEnvoiEnCours(false)
    }
  }

  const numero = lot.numeroLot?.trim() ? `, lot ${libelleNumeroLot(lot.numeroLot)}` : ""
  return (
    <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
      <DialogHeader>
        <DialogTitle>Modifier le lot</DialogTitle>
        <DialogDescription>
          {lot.variete.nom ?? lot.variete.id} ({nomEspece(lot.variete.especeId)}){numero}
        </DialogDescription>
      </DialogHeader>
      <form onSubmit={enregistrer} className="space-y-4">
        <ChampsLot
          lot={lot}
          formulaire={formulaire}
          fournisseurs={fournisseurs}
          onChange={(patch) => {
            setFormulaire((courant) => ({ ...courant, ...patch }))
            setErreur(null)
          }}
        />
        {erreur && (
          <div role="alert" className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
            {erreur}
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={envoiEnCours}>
            Annuler
          </Button>
          <Button type="submit" disabled={envoiEnCours}>
            {envoiEnCours ? "Enregistrement..." : "Enregistrer"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

export function DialogueLot({ lot, ...reste }: PropsDialogueLot) {
  return (
    <Dialog open={lot !== null} onOpenChange={(ouvert) => reste.onOpenChange(ouvert)}>
      {/* `key` : la saisie repart du lot ouvert, jamais de celui d'avant. */}
      {lot && <CorpsDialogueLot key={lot.id} lot={lot} {...reste} />}
    </Dialog>
  )
}
