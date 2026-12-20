"use client"

/**
 * Mentions sous un nombre de graines : « Total de vos N lots » avec le lien
 * « Voir les lots » et le bouton « Voir l'historique » (dialogue des mouvements
 * de tous les lots de la variété) quand la variété a des lots, « Aucun lot en stock. » et le seul
 * bouton d'historique quand ses lots ont disparu mais pas ses mouvements, aide « Ajoutez un lot » quand
 * elle n'en a pas. Partagées par la page Stocks et le dialogue de variété.
 */

import * as React from "react"
import Link from "next/link"
import { DialogueHistorique } from "@/app/maraichage/stocks/lots/historiqueLot"
import { lienAjouterLot, lienVoirLots, libelleTotalLots, LIBELLE_AUCUN_LOT } from "@/lib/semences/liens-lots"

interface PropsMentionTotalLots {
  varieteId: string
  nomVariete: string
  nbLots: number
  /** Appelé après l'annulation d'un mouvement : les totaux affichés sont à relire. */
  onHistoriqueChange?: () => void
}

export function MentionTotalLots({ varieteId, nomVariete, nbLots, onHistoriqueChange }: PropsMentionTotalLots) {
  const [historiqueOuvert, setHistoriqueOuvert] = React.useState(false)
  return (
    <p className="text-xs text-muted-foreground">
      {nbLots > 0 ? (
        <>
          {libelleTotalLots(nbLots)}.{" "}
          <Link href={lienVoirLots(varieteId)} className="underline underline-offset-2 hover:text-foreground">
            Voir les lots
          </Link>
          {" · "}
        </>
      ) : (
        <>{LIBELLE_AUCUN_LOT}{" "}</>
      )}
      <button
        type="button"
        className="inline-flex min-h-11 items-center underline underline-offset-2 hover:text-foreground sm:min-h-0"
        onClick={() => setHistoriqueOuvert(true)}
      >
        Voir l&apos;historique
      </button>
      <DialogueHistorique
        cible={historiqueOuvert ? { genre: "variete", varieteId, nomVariete } : null}
        onOpenChange={setHistoriqueOuvert}
        onChange={onHistoriqueChange}
      />
    </p>
  )
}

export function AideAjoutLot({ varieteId }: { varieteId: string }) {
  return (
    <p className="text-xs text-muted-foreground">
      Vous suivez des sachets ?{" "}
      <Link href={lienAjouterLot(varieteId)} className="underline underline-offset-2 hover:text-foreground">
        Ajoutez un lot
      </Link>{" "}
      : fournisseur, numéro de lot et date limite sont gardés.
    </p>
  )
}
