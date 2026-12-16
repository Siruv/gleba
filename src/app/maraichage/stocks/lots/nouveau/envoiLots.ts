/**
 * Échanges de la page « Ajouter des lots » avec l'API : chargement des
 * variétés et des fournisseurs, envoi unique de la saisie. Le `fetch` est
 * injectable pour les tests ; aucun import de Prisma ni du service : la page
 * reste côté client.
 */

import type { CorpsLots, ResultatCreation, VarieteChoix } from "@/lib/semences/saisie-lots"

export const ERREUR_CHARGEMENT = "Impossible de charger les variétés. Rechargez la page."
export const ERREUR_ENVOI = "Impossible d'enregistrer les lots. Vos saisies sont conservées : réessayez."

type Fetch = typeof fetch

export interface DonneesAjoutLots {
  varietes: VarieteChoix[]
  fournisseurs: string[]
}

export type ResultatEnvoi = ({ ok: true } & ResultatCreation) | { ok: false; error: string }

/** Variétés visibles du compte (route des stocks) et fournisseurs actifs (optionnels). */
export async function chargerDonneesAjoutLots(appel: Fetch = fetch): Promise<DonneesAjoutLots> {
  const [stocks, fournisseurs] = await Promise.all([
    appel("/api/stocks"),
    appel("/api/comptabilite/fournisseurs?actif=true").catch(() => null),
  ])
  if (!stocks.ok) throw new Error(ERREUR_CHARGEMENT)
  const corps = await stocks.json()
  const parId = new Map<string, VarieteChoix>()
  for (const v of Array.isArray(corps?.graines) ? corps.graines : []) {
    if (typeof v?.id !== "string" || typeof v?.especeId !== "string") continue
    parId.set(v.id, {
      id: v.id,
      nom: typeof v.varieteNom === "string" ? v.varieteNom : v.id,
      especeId: v.especeId,
      especeNom: typeof v.especeNom === "string" ? v.especeNom : v.especeId,
      nbGrainesG: typeof v.nbGrainesG === "number" ? v.nbGrainesG : null,
    })
  }
  let noms: string[] = []
  if (fournisseurs?.ok) {
    const liste = await fournisseurs.json().catch(() => null)
    const lignes: unknown = liste?.data ?? liste
    if (Array.isArray(lignes)) noms = lignes.flatMap((f) => (typeof f?.id === "string" ? [f.id] : []))
  }
  return { varietes: [...parId.values()], fournisseurs: noms.sort((a, b) => a.localeCompare(b, "fr")) }
}

/** Un seul POST. L'échec rend le message du serveur, ou un message général hors réponse. */
export async function envoyerLots(corps: CorpsLots, appel: Fetch = fetch): Promise<ResultatEnvoi> {
  let reponse: Response
  try {
    reponse = await appel("/api/semences/lots", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(corps),
    })
  } catch {
    return { ok: false, error: ERREUR_ENVOI }
  }
  const json = await reponse.json().catch(() => null)
  if (!reponse.ok) {
    return { ok: false, error: typeof json?.error === "string" ? json.error : ERREUR_ENVOI }
  }
  const data = json?.data
  if (!Array.isArray(data?.lots)) return { ok: false, error: ERREUR_ENVOI }
  return {
    ok: true,
    nbLots: data.lots.length,
    nbReprises: Array.isArray(data.reprises) ? data.reprises.length : 0,
    stocks: Array.isArray(data.stocks) ? data.stocks : [],
  }
}
