/**
 * Échanges du dialogue « Historique » avec l'API : lecture des mouvements d'un
 * lot ou d'une variété (un seul GET) et annulation d'un mouvement (un seul
 * DELETE). Le `fetch` est injectable pour les tests ; aucun import de Prisma.
 */

import { lienMouvements, type MouvementHistorique } from "@/lib/semences/historique"

export const ERREUR_CHARGEMENT_HISTORIQUE = "Impossible de charger l'historique. Réessayez."
export const ERREUR_ANNULATION = "Impossible d'annuler le mouvement. Réessayez."

type Fetch = typeof fetch

export type ResultatAnnulation = { ok: true; resteLot: number | null } | { ok: false; error: string }

export async function chargerMouvements(
  cible: { lotId: string } | { varieteId: string },
  appel: Fetch = fetch,
): Promise<MouvementHistorique[]> {
  let reponse: Response
  try {
    reponse = await appel(lienMouvements(cible))
  } catch {
    throw new Error(ERREUR_CHARGEMENT_HISTORIQUE)
  }
  const json = await reponse.json().catch(() => null)
  if (!reponse.ok || !Array.isArray(json?.data)) throw new Error(ERREUR_CHARGEMENT_HISTORIQUE)
  return json.data
}

/** L'échec rend le message du serveur tel quel (409 : pas le dernier du lot), ou un message général hors réponse. */
export async function annulerMouvementApi(id: string, appel: Fetch = fetch): Promise<ResultatAnnulation> {
  let reponse: Response
  try {
    reponse = await appel(`/api/semences/mouvements/${encodeURIComponent(id)}`, { method: "DELETE" })
  } catch {
    return { ok: false, error: ERREUR_ANNULATION }
  }
  const json = await reponse.json().catch(() => null)
  if (!reponse.ok) return { ok: false, error: typeof json?.error === "string" ? json.error : ERREUR_ANNULATION }
  const reste = json?.data?.lot?.quantiteRestante
  return { ok: true, resteLot: typeof reste === "number" ? reste : null }
}
