"use client"

/**
 * Dialogue « Ajuster le stock » d'un lot (recomptage). Enregistrement par
 * `POST /api/semences/mouvements` (type `ajustement`). La clé d'idempotence est
 * générée UNE fois à l'ouverture : un double clic, ou un renvoi après une
 * réponse perdue, ne compte pas deux fois. L'erreur du serveur s'affiche telle
 * quelle dans le dialogue, qui reste ouvert avec la saisie intacte.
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
import type { LotListe } from "@/lib/semences/liste-lots"
import {
  CAUSE_PAR_DEFAUT_AJUSTEMENT,
  corpsAjustement,
  creerCle,
  etatAjustement,
  lireDateMouvement,
  lireQuantite,
  messageAjustement,
  titreLot,
  type SaisieAjustement,
} from "@/lib/semences/mouvement-lot"
import { dateDuJourFrancaise } from "@/lib/semences/saisie-lots"
import { enregistrerMouvementApi } from "./chargementLots"
import { ChampsAjusterLot } from "./champsAjusterLot"

interface PropsDialogueAjusterLot {
  /** Le lot à ajuster ; `null` : dialogue fermé. */
  lot: LotListe | null
  onOpenChange: (ouvert: boolean) => void
  /** Appelé après un enregistrement réussi, avec le message à montrer, avant la fermeture. */
  onEnregistre: (message: string, resteLot: number) => void | Promise<void>
}

interface PropsCorps extends Omit<PropsDialogueAjusterLot, "lot"> {
  lot: LotListe
}

function CorpsDialogueAjusterLot({ lot, onOpenChange, onEnregistre }: PropsCorps) {
  const [saisie, setSaisie] = React.useState<SaisieAjustement>(() => ({
    nouvelleQuantite: "",
    date: dateDuJourFrancaise(),
    cause: CAUSE_PAR_DEFAUT_AJUSTEMENT,
    precision: "",
  }))
  // Générée à l'ouverture seulement : l'initialiseur paresseux ne rejoue jamais.
  const [cle] = React.useState(() => creerCle())
  const [erreur, setErreur] = React.useState<string | null>(null)
  const [envoiEnCours, setEnvoiEnCours] = React.useState(false)
  const verrou = React.useRef(false)

  const nomVariete = lot.variete.nom ?? lot.variete.id
  const pret = etatAjustement(lot.quantiteRestante, saisie.nouvelleQuantite) === "pret"

  const enregistrer = async (e: React.FormEvent) => {
    e.preventDefault()
    const nouvelleQuantite = lireQuantite(saisie.nouvelleQuantite)
    if (verrou.current || !pret || nouvelleQuantite === null) return
    setErreur(null)
    const date = lireDateMouvement(saisie.date)
    if (!date.ok) {
      setErreur(date.erreur)
      return
    }
    verrou.current = true
    setEnvoiEnCours(true)
    try {
      const resultat = await enregistrerMouvementApi(
        corpsAjustement({ lotId: lot.id, nouvelleQuantite, date: date.iso, cause: saisie.cause, precision: saisie.precision, cle }),
      )
      if (!resultat.ok) {
        setErreur(resultat.error)
        return
      }
      const resteLot = resultat.resteLot ?? nouvelleQuantite
      await onEnregistre(messageAjustement(nomVariete, resteLot, resultat.stockNbGraines), resteLot)
      onOpenChange(false)
    } finally {
      verrou.current = false
      setEnvoiEnCours(false)
    }
  }

  return (
    <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{titreLot("Ajuster le stock", nomVariete, lot.numeroLot)}</DialogTitle>
        <DialogDescription>Indiquez ce qu&apos;il reste vraiment : l&apos;écart est noté dans l&apos;historique du lot.</DialogDescription>
      </DialogHeader>
      <form onSubmit={enregistrer} className="space-y-4">
        <ChampsAjusterLot
          lot={lot}
          saisie={saisie}
          onChange={(patch) => {
            setSaisie((courante) => ({ ...courante, ...patch }))
            setErreur(null)
          }}
        />
        {erreur && (
          <div role="alert" className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
            {erreur}
          </div>
        )}
        <DialogFooter className="gap-2">
          <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={() => onOpenChange(false)} disabled={envoiEnCours}>
            Annuler
          </Button>
          <Button type="submit" className="h-11 sm:h-9" disabled={!pret || envoiEnCours}>
            {envoiEnCours ? "Enregistrement..." : "Enregistrer l'ajustement"}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

export function DialogueAjusterLot({ lot, ...reste }: PropsDialogueAjusterLot) {
  return (
    <Dialog open={lot !== null} onOpenChange={(ouvert) => reste.onOpenChange(ouvert)}>
      {/* `key` : saisie et clé repartent du lot ouvert, jamais de celui d'avant. */}
      {lot && <CorpsDialogueAjusterLot key={lot.id} lot={lot} {...reste} />}
    </Dialog>
  )
}
