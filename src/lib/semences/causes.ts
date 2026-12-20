/**
 * Causes structurées des ajustements et des pertes de semences (journal, brique B3),
 * pour les statistiques (pertes par cause et par variété). Module pur, partagé par
 * le serveur et les écrans : le code est fixe et stocké (`mouvements_semences.cause`),
 * le libellé français ne sert qu'à l'affichage.
 *
 * Seuls `ajustement` et `perte` portent une cause. Le texte libre reste dans `motif`.
 */

export const CAUSES_MOUVEMENT = [
  { code: 'recomptage', libelle: 'Recomptage' },
  { code: 'moisissure_humidite', libelle: 'Moisissure ou humidité' },
  { code: 'germination_ratee', libelle: 'Germination ratée' },
  { code: 'ravageur', libelle: 'Ravageur (souris, insectes)' },
  { code: 'perime', libelle: 'Périmé (viabilité dépassée)' },
  { code: 'seme_hors_gleba', libelle: 'Semé sans passer par Gleba' },
  { code: 'erreur_saisie', libelle: 'Erreur de saisie' },
  { code: 'autre', libelle: 'Autre' },
] as const

export type CodeCause = (typeof CAUSES_MOUVEMENT)[number]['code']

export const CODES_CAUSE = CAUSES_MOUVEMENT.map((c) => c.code) as [CodeCause, ...CodeCause[]]

/** Causes proposées pour une perte : ni recomptage ni erreur de saisie, qui sont des corrections de stock. */
export const CAUSES_PERTE = CAUSES_MOUVEMENT.filter((c) => c.code !== 'recomptage' && c.code !== 'erreur_saisie')

export const TYPES_AVEC_CAUSE: readonly string[] = ['ajustement', 'perte']

export const MESSAGE_CAUSE_REQUISE =
  'Choisissez la cause : recomptage, moisissure, germination ratée, ravageur, périmé, semé sans passer par Gleba, erreur de saisie ou autre.'
export const MESSAGE_CAUSE_INTERDITE =
  "Une cause ne s'applique qu'aux pertes et aux ajustements : retirez-la pour un don, une vente ou un échange."

export function estCauseValide(valeur: unknown): valeur is CodeCause {
  return typeof valeur === 'string' && (CODES_CAUSE as readonly string[]).includes(valeur)
}

/** Libellé français d'un code ; un code inconnu est rendu tel quel, `null` reste `null`. */
export function libelleCause(code: string | null | undefined): string | null {
  if (!code) return null
  return CAUSES_MOUVEMENT.find((c) => c.code === code)?.libelle ?? code
}

/** Message d'erreur si la cause ne convient pas au type (obligatoire pour ajustement et perte, interdite sinon), sinon `null`. */
export function verifierCause(type: string, cause: string | null | undefined): string | null {
  if (TYPES_AVEC_CAUSE.includes(type)) return estCauseValide(cause) ? null : MESSAGE_CAUSE_REQUISE
  return cause ? MESSAGE_CAUSE_INTERDITE : null
}
