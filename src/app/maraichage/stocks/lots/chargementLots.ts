/**
 * Échanges de la vue « Lots » avec l'API : liste, modification, suppression, mouvements de stock.
 * Le `fetch` est injectable pour les tests ; aucun import de Prisma ni du
 * service : la vue reste côté client.
 */

import type { CorpsModificationLot } from "@/lib/semences/edition-lot"
import type { LotListe } from "@/lib/semences/liste-lots"
import type { CorpsAjustement, CorpsSortie } from "@/lib/semences/mouvement-lot"

export const ERREUR_CHARGEMENT_LOTS = "Impossible de charger les lots. Rechargez la page."
export const ERREUR_MODIFICATION = "Impossible d'enregistrer le lot. Vos saisies sont conservées : réessayez."
export const ERREUR_MOUVEMENT = "Impossible d'enregistrer le mouvement. Vos saisies sont conservées : réessayez."
export const ERREUR_SUPPRESSION = "Impossible de supprimer le lot. Réessayez."

export const MESSAGE_CONFIRMATION_SUPPRESSION =
  "Supprimer ce lot ? Le nombre de graines de la variété sera recalculé. Cette action est définitive."

type Fetch = typeof fetch

export type ResultatModification = { ok: true } | { ok: false; error: string }
export type ResultatSuppression =
  | { ok: true; message: string | null; stockNbGraines: number | null; mouvementsEfface: number }
  | { ok: false; error: string }

export type CorpsMouvement = CorpsAjustement | CorpsSortie
export type ResultatMouvement =
  | { ok: true; resteLot: number | null; stockNbGraines: number | null }
  | { ok: false; error: string }

const lienLot = (id: string) => `/api/semences/lots/${encodeURIComponent(id)}`

/**
 * Les lots du compte (le serveur les rend du plus récent au plus ancien), sans
 * les lots épuisés sauf `epuises` ; `epuisesMasques` en donne le nombre.
 */
export async function chargerLots(
  { epuises = false }: { epuises?: boolean } = {},
  appel: Fetch = fetch,
): Promise<{ lots: LotListe[]; epuisesMasques: number }> {
  let reponse: Response
  try {
    reponse = await appel(epuises ? "/api/semences/lots?epuises=1" : "/api/semences/lots")
  } catch {
    throw new Error(ERREUR_CHARGEMENT_LOTS)
  }
  const json = await reponse.json().catch(() => null)
  if (!reponse.ok || !Array.isArray(json?.data)) throw new Error(ERREUR_CHARGEMENT_LOTS)
  return { lots: json.data, epuisesMasques: typeof json.epuisesMasques === "number" ? json.epuisesMasques : 0 }
}

/** Un seul PATCH. L'échec rend le message du serveur, ou un message général hors réponse. */
export async function modifierLotApi(id: string, corps: CorpsModificationLot, appel: Fetch = fetch): Promise<ResultatModification> {
  let reponse: Response
  try {
    reponse = await appel(lienLot(id), {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corps),
    })
  } catch {
    return { ok: false, error: ERREUR_MODIFICATION }
  }
  const json = await reponse.json().catch(() => null)
  if (!reponse.ok) return { ok: false, error: typeof json?.error === "string" ? json.error : ERREUR_MODIFICATION }
  return { ok: true }
}

/**
 * Un seul DELETE (`avecHistorique` : `?avecHistorique=1`). Rend le message du
 * service (« Plus aucun lot… »), le nouveau nombre de graines et le nombre de
 * mouvements effacés.
 */
export async function supprimerLotApi(
  id: string,
  { avecHistorique = false }: { avecHistorique?: boolean } = {},
  appel: Fetch = fetch,
): Promise<ResultatSuppression> {
  let reponse: Response
  try {
    reponse = await appel(`${lienLot(id)}${avecHistorique ? "?avecHistorique=1" : ""}`, { method: "DELETE" })
  } catch {
    return { ok: false, error: ERREUR_SUPPRESSION }
  }
  const json = await reponse.json().catch(() => null)
  if (!reponse.ok) return { ok: false, error: typeof json?.error === "string" ? json.error : ERREUR_SUPPRESSION }
  const stock = json?.data?.stock
  return {
    ok: true,
    message: typeof stock?.message === "string" ? stock.message : null,
    stockNbGraines: typeof stock?.stockNbGraines === "number" ? stock.stockNbGraines : null,
    mouvementsEfface: typeof json?.data?.mouvementsEfface === "number" ? json.data.mouvementsEfface : 0,
  }
}

/**
 * Un seul POST. La `cle` du corps rend le renvoi sans danger : le serveur rend le
 * mouvement d'origine (200) au lieu d'en écrire un second. L'échec rend le
 * message du serveur tel quel, ou un message général hors réponse.
 */
export async function enregistrerMouvementApi(corps: CorpsMouvement, appel: Fetch = fetch): Promise<ResultatMouvement> {
  let reponse: Response
  try {
    reponse = await appel("/api/semences/mouvements", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corps),
    })
  } catch {
    return { ok: false, error: ERREUR_MOUVEMENT }
  }
  const json = await reponse.json().catch(() => null)
  if (!reponse.ok) return { ok: false, error: typeof json?.error === "string" ? json.error : ERREUR_MOUVEMENT }
  const donnees = json?.data
  return {
    ok: true,
    resteLot: typeof donnees?.lot?.quantiteRestante === "number" ? donnees.lot.quantiteRestante : null,
    stockNbGraines: typeof donnees?.stock?.stockNbGraines === "number" ? donnees.stock.stockNbGraines : null,
  }
}
