import { chargerTachesDuJour } from "@/lib/notifications/queries";
import { recupererAlertesMeteoJour } from "@/lib/notifications/queries";
import { detecterAlertesUrgentes } from "@/lib/notifications/queries";
import type { BriefingPayload } from "@/lib/chat/briefing-affichage";

// Réexport : les appelants serveur et leurs tests gardent cet emplacement.
export * from "@/lib/chat/briefing-affichage";

/**
 * Assemble les données pour le briefing quotidien de l'utilisateur.
 */
export async function getDailyBriefingData(userId: string): Promise<BriefingPayload> {
  const [taches, alertesMeteo, alertesUrgentes] = await Promise.all([
    chargerTachesDuJour(userId),
    recupererAlertesMeteoJour(userId),
    detecterAlertesUrgentes(userId),
  ]);

  return {
    taches,
    alertesMeteo,
    alertesUrgentes,
  };
}
