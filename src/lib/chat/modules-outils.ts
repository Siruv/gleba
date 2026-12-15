/**
 * Restriction de modules d'un membre : application aux outils de l'assistant.
 *
 * Une adhésion peut fermer des modules (`MembreExploitation.modules`).
 * `requireAuthApi` applique cette restriction à chaque route d'après le chemin
 * de la REQUÊTE COURANTE ; or l'assistant tourne sous `/api/chat` (surface
 * transversale, donc toujours ouverte) et lit en direct dans la base. Sans
 * filtre ici, un membre limité au maraîchage obtiendrait par l'assistant des
 * données ou des écritures d'un module fermé (cf. `modules-chemins.ts`).
 *
 * Chaque outil est rattaché au chemin d'API qu'il remplace ; le module vient de
 * la table unique d'upstream (`moduleDuChemin`), jamais d'une copie.
 */

import { cheminOuvert, MESSAGE_MODULE_REFUSE } from "@/lib/exploitation/modules-chemins"
import type { ModuleId } from "@/lib/modules"

/** Chemin d'API que l'outil remplace (lecture directe ou route d'upstream appelée). */
const CHEMIN_PAR_OUTIL: Readonly<Record<string, string>> = {
  get_meteo_parcelles: "/api/parcelles",
  get_cultures: "/api/cultures",
  get_planches: "/api/planches",
  get_recoltes: "/api/recoltes",
  get_especes: "/api/especes",
  get_stocks: "/api/stocks",
  get_planification: "/api/planification",
  get_dashboard_stats: "/api/dashboard",
  create_intervention: "/api/interventions",
  create_culture: "/api/cultures",
  update_culture: "/api/cultures",
  delete_culture: "/api/cultures",
  create_planche: "/api/planches",
  delete_planche: "/api/planches",
  create_objet_jardin: "/api/objets-jardin",
  delete_objet_jardin: "/api/objets-jardin",
  create_variete_perso: "/api/varietes",
  delete_variete_perso: "/api/varietes",
  set_stock_variete: "/api/stocks",
}

/**
 * Refus à renvoyer au modèle si le module de l'outil est fermé au membre,
 * `null` sinon. `modules` nul ou absent = aucune restriction.
 */
export function refusModuleOutil(
  nomOutil: string,
  modules: readonly ModuleId[] | null | undefined,
): { erreur: string } | null {
  const chemin = CHEMIN_PAR_OUTIL[nomOutil]
  if (!chemin || cheminOuvert(modules, chemin)) return null
  return { erreur: MESSAGE_MODULE_REFUSE }
}
