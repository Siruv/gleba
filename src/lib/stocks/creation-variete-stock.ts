/**
 * Création d'une variété PRIVÉE depuis la page Stocks, avec son stock.
 *
 * Deux appels, comme `create_variete_perso` : `POST /api/varietes` (le contrat
 * de la route fait porter le nom saisi dans `id` ; jamais de `partageCommunaute`,
 * la variété reste privée) puis `PATCH /api/stocks` (type `variete`) pour les
 * quantités. Logique pure : l'appel réseau est injecté.
 */
import { normalizeVarieteName } from '@/lib/normalize'

export interface SaisieNouvelleVariete {
  nom: string
  especeId: string
  fournisseurId?: string | null
  nbGrainesG?: number | null
  stockNbGraines?: number | null
  stockGraines?: number | null
}

export interface VarieteExistante {
  id: string
  varieteNom?: string
  especeId: string
}

export type ResultatCreationVariete =
  | { ok: true; varieteId: string }
  | { ok: false; error: string; /** La variété existe côté serveur (seul le stock a échoué). */ varieteCreee: boolean }

type AppelApi = (url: string, init: { method: string; headers: Record<string, string>; body: string }) => Promise<Response>

/** Variété de la même espèce portant déjà ce nom (casse, accents et ponctuation ignorés). */
export function trouverDoublonVariete(
  existantes: VarieteExistante[],
  nom: string,
  especeId: string,
): VarieteExistante | undefined {
  const cle = normalizeVarieteName(nom)
  return existantes.find((v) => v.especeId === especeId && normalizeVarieteName(v.varieteNom ?? v.id) === cle)
}

async function messageErreur(res: Response, defaut: string): Promise<string> {
  const corps = await res.json().catch(() => null)
  return typeof corps?.error === 'string' ? corps.error : defaut
}

export async function creerVarieteAvecStock(
  saisie: SaisieNouvelleVariete,
  existantes: VarieteExistante[],
  appelerApi: AppelApi,
): Promise<ResultatCreationVariete> {
  const nom = saisie.nom.trim()
  if (!nom) return { ok: false, error: 'Le nom de la variété est requis.', varieteCreee: false }
  if (!saisie.especeId) return { ok: false, error: "L'espèce est requise.", varieteCreee: false }

  const doublon = trouverDoublonVariete(existantes, nom, saisie.especeId)
  if (doublon) {
    return {
      ok: false,
      error: `Une variété « ${doublon.varieteNom ?? doublon.id} » existe déjà pour cette espèce.`,
      varieteCreee: false,
    }
  }

  const entetes = { 'Content-Type': 'application/json' }
  const resCreation = await appelerApi('/api/varietes', {
    method: 'POST',
    headers: entetes,
    body: JSON.stringify({
      id: nom,
      especeId: saisie.especeId,
      ...(saisie.fournisseurId ? { fournisseurId: saisie.fournisseurId } : {}),
      ...(saisie.nbGrainesG != null ? { nbGrainesG: saisie.nbGrainesG } : {}),
    }),
  })
  if (!resCreation.ok) {
    return { ok: false, error: await messageErreur(resCreation, 'Impossible de créer la variété.'), varieteCreee: false }
  }
  const creee = await resCreation.json().catch(() => null)
  const varieteId = typeof creee?.id === 'string' ? creee.id : ''
  if (!varieteId) return { ok: false, error: 'Réponse inattendue du serveur.', varieteCreee: true }

  const stock = {
    ...(saisie.stockGraines != null ? { stockGraines: saisie.stockGraines } : {}),
    ...(saisie.stockNbGraines != null ? { stockNbGraines: saisie.stockNbGraines } : {}),
  }
  if (Object.keys(stock).length > 0) {
    const resStock = await appelerApi('/api/stocks', {
      method: 'PATCH',
      headers: entetes,
      body: JSON.stringify({ type: 'variete', id: varieteId, ...stock }),
    })
    if (!resStock.ok) {
      const detail = await messageErreur(resStock, 'Stock non enregistré.')
      return { ok: false, error: `La variété a été créée, mais son stock n'a pas été enregistré : ${detail}`, varieteCreee: true }
    }
  }
  return { ok: true, varieteId }
}
