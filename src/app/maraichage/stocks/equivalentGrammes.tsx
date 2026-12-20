/**
 * Vue « Variétés » de l'onglet des semences : équivalent en grammes sous le
 * nombre de graines (même calcul et même formatage que la vue Lots).
 */

import { resteEnGrammes } from "@/lib/semences/liste-lots"

interface PropsEquivalentGrammes {
  graines: number | null
  nbGrainesG: number | null
}

export function EquivalentGrammes({ graines, nbGrainesG }: PropsEquivalentGrammes) {
  const equivalent = resteEnGrammes(graines ?? 0, nbGrainesG)
  if (!equivalent) return null
  return <p className="px-2 text-xs text-muted-foreground">{equivalent}</p>
}
