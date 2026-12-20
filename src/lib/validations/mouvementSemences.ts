import { z } from "zod"
import { jourSchema, texteOptionnel } from "./lotSemences"
import { estCauseValide, MESSAGE_CAUSE_REQUISE, verifierCause } from "@/lib/semences/causes"
import { LIMITE_MOUVEMENTS_MAX, TYPES_SORTIE } from "@/lib/semences/mouvements"

/**
 * Mouvements de stock de semences (journal, brique B). Les types de sortie
 * viennent du service ; `semis` s'y ajoutera à la brique C. La cause (code de
 * `causes.ts`) est obligatoire pour une perte et un ajustement, refusée pour
 * les autres types : jamais ignorée en silence.
 */
const MESSAGE_TYPE = "Choisissez le type de mouvement : perte, don, vente, échange ou ajustement."

const lotSchema = z.string("Choisissez un lot.").trim().min(1, "Choisissez un lot.")

const communs = {
  lotId: lotSchema,
  date: jourSchema.optional(),
  motif: texteOptionnel(500, "Le motif"),
  notes: texteOptionnel(5000, "Les notes"),
  // Clé d'idempotence : rejouer la même clé ne décompte rien de plus.
  cle: texteOptionnel(100, "La clé"),
  // Contrôlée par type après l'union (obligatoire, ou refusée) : ici seulement un texte.
  cause: z.string().trim().max(50, MESSAGE_CAUSE_REQUISE).nullish(),
}

const sortieSchema = z.object({
  type: z.enum(TYPES_SORTIE, MESSAGE_TYPE),
  quantite: z
    .number("Indiquez une quantité sous forme de nombre.")
    .int("La quantité doit être un nombre entier de graines.")
    .positive("La quantité doit être supérieure à zéro.")
    .max(1_000_000_000, "La quantité est trop élevée."),
  ...communs,
})

const ajustementSchema = z.object({
  type: z.literal("ajustement", MESSAGE_TYPE),
  nouvelleQuantite: z
    .number("Indiquez la nouvelle quantité sous forme de nombre.")
    .int("La nouvelle quantité doit être un nombre entier de graines.")
    .min(0, "La nouvelle quantité ne peut pas être négative.")
    .max(1_000_000_000, "La quantité est trop élevée."),
  ...communs,
})

/** Corps de POST : une sortie (`quantite`) ou un recomptage (`nouvelleQuantite`). */
export const creerMouvementSchema = z
  .discriminatedUnion("type", [sortieSchema, ajustementSchema], MESSAGE_TYPE)
  .superRefine((mouvement, ctx) => {
    const message = verifierCause(mouvement.type, mouvement.cause)
    if (message) ctx.addIssue({ code: "custom", message, path: ["cause"] })
  })

/** Filtres de la liste (paramètres d'URL). */
export const filtresMouvementsSchema = z
  .object({
    varieteId: z.string().trim().min(1).optional(),
    lotId: z.string().trim().min(1).optional(),
    type: z.string().trim().min(1).max(30, MESSAGE_TYPE).optional(),
    cause: z.string().trim().refine(estCauseValide, MESSAGE_CAUSE_REQUISE).optional(),
    du: jourSchema.optional(),
    au: jourSchema.optional(),
    limite: z
      .string()
      .regex(/^\d+$/, "La limite doit être un nombre entier.")
      .transform(Number)
      .pipe(z.number().int().min(1, "La limite doit être d'au moins 1.").max(LIMITE_MOUVEMENTS_MAX, `La limite ne peut pas dépasser ${LIMITE_MOUVEMENTS_MAX}.`))
      .optional(),
  })
  .refine((f) => !f.du || !f.au || f.du <= f.au, { message: "La date de début doit précéder la date de fin.", path: ["du"] })

export type CreerMouvementSaisie = z.infer<typeof creerMouvementSchema>
export type FiltresMouvementsSaisie = z.infer<typeof filtresMouvementsSchema>

/** Première erreur d'une saisie, lisible par l'utilisateur. */
export function premiereErreurMouvement(erreur: z.ZodError): string {
  return erreur.issues[0]?.message ?? "La saisie n'est pas valide."
}
