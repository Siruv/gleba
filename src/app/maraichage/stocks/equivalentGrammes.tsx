/**
 * Vue « Variétés » de l'onglet des semences : équivalent en grammes sous le
 * nombre de graines (même calcul et même formatage que la vue Lots) et aide
 * visible de la colonne « Graines/g ».
 */

import { resteEnGrammes } from "@/lib/semences/liste-lots"

export const AIDE_GRAINES_PAR_GRAMME =
  "Nombre moyen de graines par gramme. La valeur de l'espèce est une moyenne indicative, vous pouvez la corriger pour votre variété. Elle sert à convertir les grammes saisis en graines."

interface PropsEquivalentGrammes {
  graines: number | null
  nbGrainesG: number | null
}

export function EquivalentGrammes({ graines, nbGrainesG }: PropsEquivalentGrammes) {
  const equivalent = resteEnGrammes(graines ?? 0, nbGrainesG)
  if (!equivalent) return null
  return <p className="px-2 text-xs text-muted-foreground">{equivalent}</p>
}

export function AideGrainesParGramme() {
  return <p className="text-xs text-muted-foreground">{AIDE_GRAINES_PAR_GRAMME}</p>
}
