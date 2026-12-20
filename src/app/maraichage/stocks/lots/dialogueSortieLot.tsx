"use client"

/**
 * Dialogue « Sortir des graines » d'un lot (perte, don, vente, échange).
 * Enregistrement par `POST /api/semences/mouvements`, même mécanique que
 * l'ajustement : clé d'idempotence générée une fois à l'ouverture, erreur du
 * serveur affichée telle quelle sans fermer le dialogue. Le bouton se nomme
 * selon le type et reste grisé tant que la quantité est absente ou dépasse le reste.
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
  CAUSE_PAR_DEFAUT_PERTE,
  corpsSortie,
  creerCle,
  etatSortie,
  libelleBoutonSortie,
  lireDateMouvement,
  lireQuantite,
  messageSortie,
  titreLot,
  type SaisieSortie,
} from "@/lib/semences/mouvement-lot"
import { dateDuJourFrancaise } from "@/lib/semences/saisie-lots"
import { enregistrerMouvementApi } from "./chargementLots"
import { ChampsSortieLot } from "./champsSortieLot"

interface PropsDialogueSortieLot {
  /** Le lot dont on sort des graines ; `null` : dialogue fermé. */
  lot: LotListe | null
  onOpenChange: (ouvert: boolean) => void
  /** Appelé après un enregistrement réussi, avec le message à montrer, avant la fermeture. */
  onEnregistre: (message: string, resteLot: number) => void | Promise<void>
}

interface PropsCorps extends Omit<PropsDialogueSortieLot, "lot"> {
  lot: LotListe
}

function CorpsDialogueSortieLot({ lot, onOpenChange, onEnregistre }: PropsCorps) {
  const [saisie, setSaisie] = React.useState<SaisieSortie>(() => ({
    type: "perte",
    quantite: "",
    date: dateDuJourFrancaise(),
    cause: CAUSE_PAR_DEFAUT_PERTE,
    motif: "",
  }))
  // Générée à l'ouverture seulement : l'initialiseur paresseux ne rejoue jamais.
  const [cle] = React.useState(() => creerCle())
  const [erreur, setErreur] = React.useState<string | null>(null)
  const [envoiEnCours, setEnvoiEnCours] = React.useState(false)
  const verrou = React.useRef(false)

  const nomVariete = lot.variete.nom ?? lot.variete.id
  const pret = etatSortie(lot.quantiteRestante, saisie.quantite) === "pret"

  const enregistrer = async (e: React.FormEvent) => {
    e.preventDefault()
    const quantite = lireQuantite(saisie.quantite)
    if (verrou.current || !pret || quantite === null) return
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
        corpsSortie({ lotId: lot.id, type: saisie.type, quantite, date: date.iso, cause: saisie.cause, motif: saisie.motif, cle }),
      )
      if (!resultat.ok) {
        setErreur(resultat.error)
        return
      }
      const resteLot = resultat.resteLot ?? lot.quantiteRestante - quantite
      await onEnregistre(messageSortie(nomVariete, resteLot, resultat.stockNbGraines), resteLot)
      onOpenChange(false)
    } finally {
      verrou.current = false
      setEnvoiEnCours(false)
    }
  }

  return (
    <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{titreLot("Sortir des graines", nomVariete, lot.numeroLot)}</DialogTitle>
        <DialogDescription>Perte, don, vente ou échange : la sortie est notée dans l&apos;historique du lot.</DialogDescription>
      </DialogHeader>
      <form onSubmit={enregistrer} className="space-y-4">
        <ChampsSortieLot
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
            {envoiEnCours ? "Enregistrement..." : libelleBoutonSortie(saisie.type)}
          </Button>
        </DialogFooter>
      </form>
    </DialogContent>
  )
}

export function DialogueSortieLot({ lot, ...reste }: PropsDialogueSortieLot) {
  return (
    <Dialog open={lot !== null} onOpenChange={(ouvert) => reste.onOpenChange(ouvert)}>
      {/* `key` : saisie et clé repartent du lot ouvert, jamais de celui d'avant. */}
      {lot && <CorpsDialogueSortieLot key={lot.id} lot={lot} {...reste} />}
    </Dialog>
  )
}
