"use server"

import { requireAuth } from "@/lib/auth-utils"
import { getActeurId } from "@/lib/exploitation/garde-session"
import { cheminOuvert } from "@/lib/exploitation/modules-chemins"
import { briefingEstVide, getDailyBriefingData } from "@/lib/chat/daily-briefing"
import { hasAlreadyShownBriefingToday, markBriefingAsShown } from "@/lib/chat/daily-opening"

/**
 * Briefing du jour de la personne connectée. Aucun paramètre : une action
 * serveur est un point d'entrée HTTP, l'identité vient donc de la session.
 * Les données sont celles de l'exploitation (tenant) ; le marqueur « déjà
 * affiché » est propre à la personne (acteur).
 */
export async function fetchDailyBriefing() {
  const session = await requireAuth()
  const acteurId = getActeurId(session)
  // Tâches du jour = module maraîchage (`/api/taches`) : fermé à ce membre, pas de briefing.
  if (!cheminOuvert(session.user.modulesExploitation, "/api/taches")) return null
  if (await hasAlreadyShownBriefingToday(acteurId)) return null

  const data = await getDailyBriefingData(session.user.id)
  // Briefing vide : le popup ne s'affichera pas, on ne consomme donc pas
  // l'affichage du jour (des tâches ajoutées plus tard doivent pouvoir sortir).
  if (briefingEstVide(data)) return null
  await markBriefingAsShown(acteurId)
  return data
}
