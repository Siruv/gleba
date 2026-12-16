"use client"

/**
 * En-tête de la page « Ajouter des lots » : retour, titre, Annuler et UN SEUL
 * bouton plein (« Créer N lots »). Le contenu se place dans `PageToolbar`.
 */

import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { Button } from "@/components/ui/button"
import { libelleBoutonCreer } from "@/lib/semences/saisie-lots"

export const LIEN_STOCKS = "/maraichage/stocks"

interface PropsEnteteAjoutLots {
  nbLignesValides: number
  envoiEnCours: boolean
  onCreer: () => void
}

export function EnteteAjoutLots({ nbLignesValides, envoiEnCours, onCreer }: PropsEnteteAjoutLots) {
  return (
    <>
      <div className="flex min-w-0 items-center gap-2">
        <Button variant="ghost" size="icon" asChild>
          <Link href={LIEN_STOCKS} aria-label="Retour aux stocks">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          </Link>
        </Button>
        <h1 className="text-xl font-bold">Ajouter des lots de semences</h1>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="outline" size="sm" asChild>
          <Link href={LIEN_STOCKS}>Annuler</Link>
        </Button>
        <Button size="sm" onClick={onCreer} disabled={nbLignesValides === 0 || envoiEnCours}>
          {libelleBoutonCreer(nbLignesValides)}
        </Button>
      </div>
    </>
  )
}
