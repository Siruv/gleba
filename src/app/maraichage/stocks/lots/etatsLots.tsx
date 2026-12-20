"use client"

/**
 * États de la vue « Lots » : chargement, vide (premier sachet à ajouter),
 * tous les lots épuisés, compteur des lots masqués, erreur avec nouvel essai. « Ajouter des lots » reste en contour : le seul
 * bouton plein de l'écran est celui de la page.
 */

import Link from "next/link"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { texteLotsEpuisesMasques } from "@/lib/semences/liste-lots"

export const LIEN_AJOUT_LOTS = "/maraichage/stocks/lots/nouveau"

export function EtatChargementLots() {
  return (
    <div aria-busy="true" className="space-y-3">
      <span className="sr-only">Chargement des lots…</span>
      <Skeleton className="h-10 w-full" />
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-full" />
      <Skeleton className="h-16 w-full" />
    </div>
  )
}

export function EtatVideLots() {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <p className="text-sm text-muted-foreground">Aucun lot pour l&apos;instant. Ajoutez le premier sachet reçu.</p>
      <Button size="sm" variant="outline" asChild>
        <Link href={LIEN_AJOUT_LOTS}>
          <Plus className="h-4 w-4 mr-2" aria-hidden="true" />
          Ajouter des lots
        </Link>
      </Button>
    </div>
  )
}

/** Tous les lots sont épuisés et l'interrupteur est éteint : le texte renvoie à l'interrupteur. */
export function EtatTousEpuises() {
  return (
    <p className="py-8 text-center text-sm text-muted-foreground">
      Tous vos lots sont épuisés. Activez « Afficher les lots épuisés » pour les voir.
    </p>
  )
}

/** « 2 lots épuisés masqués. », sous le tableau ; rien quand aucun lot n'est masqué. */
export function NoteLotsEpuisesMasques({ nombre }: { nombre: number }) {
  const texte = texteLotsEpuisesMasques(nombre)
  return texte ? <p className="mt-3 text-sm text-muted-foreground">{texte}</p> : null
}

export function EtatErreurLots({ message, onReessayer }: { message: string; onReessayer: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
      <p>{message}</p>
      <Button type="button" size="sm" variant="outline" onClick={onReessayer}>
        Réessayer
      </Button>
    </div>
  )
}
