/**
 * Cellule « Mon stock graines » du tableau des variétés de la fiche espèce :
 * le nombre de graines sur une ligne (jamais coupé en deux), puis l'équivalent
 * en g sur une seconde. Sans poids pesé (stock en g vide ou à 0), c'est
 * l'estimation de la vue Variétés (`resteEnGrammes`) qui s'affiche, jamais « 0 g ».
 */

import { mentionDateDepassee } from "@/lib/semences/disponible"
import { resteEnGrammes } from "@/lib/semences/liste-lots"

interface PropsCelluleStockGraines {
  poidsG: number | null
  nbGraines: number | null
  nbGrainesG: number | null
  grainesDepassees?: number
}

export function CelluleStockGraines({ poidsG, nbGraines, nbGrainesG, grainesDepassees }: PropsCelluleStockGraines) {
  const pese = (poidsG ?? 0) > 0
  const graines = nbGraines == null ? null : `${nbGraines.toLocaleString("fr-FR")} ${nbGraines > 1 ? "graines" : "graine"}`
  const poids = poidsG == null ? null : `${poidsG.toLocaleString("fr-FR", { maximumFractionDigits: 3 })} g`
  // Avec des graines comptées et sans poids pesé : l'estimation, ou rien si elle n'est pas calculable.
  const equivalent = pese || graines === null ? poids : resteEnGrammes(nbGraines ?? 0, nbGrainesG)
  if (!graines && !equivalent) return <>-</>
  return (
    <>
      {graines && <p className="whitespace-nowrap">{graines}</p>}
      {!!grainesDepassees && <p className="whitespace-nowrap text-xs text-muted-foreground">{mentionDateDepassee(grainesDepassees)}</p>}
      {equivalent && <p className="whitespace-nowrap text-xs text-muted-foreground">{equivalent}</p>}
    </>
  )
}
