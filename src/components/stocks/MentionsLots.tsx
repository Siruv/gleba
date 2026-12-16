"use client"

/**
 * Mentions sous un nombre de graines : « Total de vos N lots » avec le lien
 * « Voir les lots » quand la variété a des lots, aide « Ajoutez un lot » quand
 * elle n'en a pas. Partagées par la page Stocks et le dialogue de variété.
 */

import Link from "next/link"
import { lienAjouterLot, lienVoirLots, libelleTotalLots } from "@/lib/semences/liens-lots"

export function MentionTotalLots({ varieteId, nbLots }: { varieteId: string; nbLots: number }) {
  return (
    <p className="text-xs text-muted-foreground">
      {libelleTotalLots(nbLots)}.{" "}
      <Link href={lienVoirLots(varieteId)} className="underline underline-offset-2 hover:text-foreground">
        Voir les lots
      </Link>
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
