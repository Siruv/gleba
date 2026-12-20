import { z } from "zod"
import { normaliserDateApi } from "./date-api"

/**
 * Lots de semences (journal, brique A). Origines saisissables : `reprise` est
 * réservée à la migration qui reprend les stocks existants.
 */
export const ORIGINES_LOT_SAISISSABLES = ["achat", "production", "echange", "don_recu"] as const

const MESSAGE_DATE = "Indiquez une date valide (AAAA-MM-JJ)."

/** Jour reçu d'un client (`2026-12-17`) ou date ISO, contrôlé strictement. */
export const jourSchema = z
  .string(MESSAGE_DATE)
  .refine((valeur) => {
    const date = normaliserDateApi(valeur)
    return date.ok && date.value instanceof Date
  }, MESSAGE_DATE)
  .transform((valeur) => {
    const date = normaliserDateApi(valeur)
    return (date.ok ? date.value : null) as Date
  })

export const texteOptionnel = (max: number, libelle: string) =>
  z
    .string(`${libelle} : saisissez du texte.`)
    .trim()
    .max(max, `${libelle} : ${max} caractères au plus.`)
    .nullable()
    .optional()

const viabiliteSchema = z
  .number("La viabilité s'exprime en mois, nombre entier.")
  .int("La viabilité s'exprime en mois, nombre entier.")
  .min(0, "La viabilité ne peut pas être négative.")
  .max(600, "La viabilité ne peut pas dépasser 600 mois.")
  .nullable()
  .optional()

const prixTotalSchema = z
  .number("Le prix doit être un nombre.")
  .min(0, "Le prix ne peut pas être négatif.")
  .max(10_000_000, "Le prix est trop élevé.")
  .nullable()
  .optional()

export const ligneLotSchema = z.object({
  varieteId: z.string("Choisissez une variété.").trim().min(1, "Choisissez une variété."),
  quantite: z
    .number("Indiquez une quantité sous forme de nombre.")
    .positive("La quantité doit être supérieure à zéro.")
    .max(1_000_000_000, "La quantité est trop élevée."),
  unite: z.enum(["graines", "g"], "Choisissez une unité : graines ou grammes.").default("graines"),
  numeroLot: texteOptionnel(100, "Le numéro de lot"),
  viabiliteMois: viabiliteSchema,
  bio: z.boolean("Bio : oui ou non.").default(false),
  nonTraite: z.boolean("Non traité : oui ou non.").default(false),
  enrobe: z.boolean("Enrobé : oui ou non.").default(false),
  traitement: texteOptionnel(200, "Le traitement"),
  notes: texteOptionnel(5000, "Les notes"),
  prixTotal: prixTotalSchema,
})

/** Création groupée : un en-tête commun (fournisseur, date, référence) et une ligne par paquet. */
export const creerLotsSchema = z.object({
  origine: z.enum(
    ORIGINES_LOT_SAISISSABLES,
    "Choisissez l'origine des semences : achat, production, échange ou don reçu.",
  ),
  fournisseurId: texteOptionnel(200, "Le fournisseur"),
  dateEntree: jourSchema,
  reference: texteOptionnel(100, "La référence"),
  lignes: z
    .array(ligneLotSchema, "Ajoutez au moins une ligne.")
    .min(1, "Ajoutez au moins une ligne.")
    .max(100, "Une saisie ne peut pas dépasser 100 lignes."),
})

const MESSAGE_QUANTITE_FIGEE =
  "La quantité d'un lot ne se modifie pas ici : elle se corrige par un ajustement du stock."

const refuserSiPresent = z.never(MESSAGE_QUANTITE_FIGEE).optional()

/** Modification d'un lot : métadonnées seulement, jamais la quantité. */
export const modifierLotSchema = z.object({
  fournisseurId: texteOptionnel(200, "Le fournisseur"),
  numeroLot: texteOptionnel(100, "Le numéro de lot"),
  reference: texteOptionnel(100, "La référence"),
  dateEntree: jourSchema.optional(),
  viabiliteMois: viabiliteSchema,
  bio: z.boolean("Bio : oui ou non.").optional(),
  nonTraite: z.boolean("Non traité : oui ou non.").optional(),
  enrobe: z.boolean("Enrobé : oui ou non.").optional(),
  traitement: texteOptionnel(200, "Le traitement"),
  notes: texteOptionnel(5000, "Les notes"),
  prixTotal: prixTotalSchema,
  quantite: refuserSiPresent,
  quantiteInitiale: refuserSiPresent,
  quantiteRestante: refuserSiPresent,
})

/** Paramètre d'URL booléen : « 1 » vrai, « 0 » faux, tout autre texte refusé. */
const indicateur = (nom: string) =>
  z.enum(["0", "1"], { message: `Le paramètre ${nom} doit valoir 0 ou 1.` }).transform((v) => v === "1").optional()

/** Filtres de la liste (paramètres d'URL). */
export const filtresLotsSchema = z.object({
  varieteId: z.string().trim().min(1).optional(),
  fournisseurId: z.string().trim().min(1).optional(),
  especeId: z.string().trim().min(1).optional(),
  recherche: z.string().trim().max(100, "La recherche est limitée à 100 caractères.").optional(),
  epuises: indicateur("epuises"),
})

/** Paramètres de `DELETE /api/semences/lots/[id]`. */
export const suppressionLotSchema = z.object({
  avecHistorique: indicateur("avecHistorique"),
})

export type LigneLotSaisieApi = z.infer<typeof ligneLotSchema>
export type CreerLotsSaisie = z.infer<typeof creerLotsSchema>
export type ModifierLotSaisie = z.infer<typeof modifierLotSchema>
export type FiltresLotsSaisie = z.infer<typeof filtresLotsSchema>

/** Première erreur d'une saisie, lisible par l'utilisateur (« Ligne 2 : … » pour une ligne). */
export function premiereErreurLot(erreur: z.ZodError): string {
  const premiere = erreur.issues[0]
  if (!premiere) return "La saisie n'est pas valide."
  const [racine, indice] = premiere.path
  if (racine === "lignes" && typeof indice === "number") return `Ligne ${indice + 1} : ${premiere.message}`
  return premiere.message
}
