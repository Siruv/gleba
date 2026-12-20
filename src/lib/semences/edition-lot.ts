/**
 * Modification d'un lot (dialogue de la vue « Lots ») : formulaire en texte,
 * date limite recalculée, corps du PATCH. Fonctions pures, sans navigateur ni
 * base. Le corps est contrôlé avec le schéma du serveur (`modifierLotSchema`) :
 * mêmes règles, mêmes messages. La quantité n'en fait jamais partie.
 */
import { lireNombreSaisi, versChampNombre } from '@/lib/saisie/nombre'
import { modifierLotSchema, premiereErreurLot } from '@/lib/validations/lotSemences'
import { formaterDateLot, type LotListe } from './liste-lots'
import { calculerDateLimite } from './lots'
import { formaterDateFrancaise, lireDateFrancaise, MESSAGE_DATE_INVALIDE } from './saisie-lots'

/** Les champs du dialogue, tous en texte comme dans les champs de saisie. */
export interface FormulaireLot {
  fournisseurId: string
  numeroLot: string
  reference: string
  /** Date d'entrée telle que saisie, JJ/MM/AAAA. */
  date: string
  viabiliteMois: string
  prixTotal: string
  bio: boolean
  nonTraite: boolean
  enrobe: boolean
  /** Non traité a été changé à la main : Bio ne la touche plus. */
  nonTraiteModifie?: boolean
  traitement: string
  notes: string
}

/** Corps du `PATCH /api/semences/lots/[id]`. */
export interface CorpsModificationLot {
  fournisseurId: string | null
  numeroLot: string | null
  reference: string | null
  dateEntree: string
  viabiliteMois: number | null
  prixTotal: number | null
  bio: boolean
  nonTraite: boolean
  enrobe: boolean
  traitement: string | null
  notes: string | null
}

export type ResultatFormulaireLot = { ok: true; corps: CorpsModificationLot } | { ok: false; erreur: string }

const texteOuNull = (texte: string) => (texte.trim() !== '' ? texte.trim() : null)

export function formulaireDepuisLot(lot: LotListe): FormulaireLot {
  return {
    fournisseurId: lot.fournisseurId ?? '',
    numeroLot: lot.numeroLot ?? '',
    reference: lot.reference ?? '',
    date: formaterDateLot(lot.dateEntree),
    viabiliteMois: versChampNombre(lot.viabiliteMois),
    prixTotal: versChampNombre(lot.prixTotal),
    bio: lot.bio,
    nonTraite: lot.nonTraite,
    enrobe: lot.enrobe,
    traitement: lot.traitement ?? '',
    notes: lot.notes ?? '',
  }
}

/**
 * Date limite recalculée (JJ/MM/AAAA) : date d'entrée plus viabilité, comme le
 * serveur. `null` si la viabilité est vide ou illisible, ou la date invalide.
 */
export function dateLimiteCalculee(date: string, viabiliteMois: string): string | null {
  const iso = lireDateFrancaise(date)
  const mois = lireNombreSaisi(viabiliteMois)
  if (!iso || mois === null || !Number.isInteger(mois) || mois < 0 || mois > 600) return null
  const limite = calculerDateLimite(new Date(`${iso}T00:00:00.000Z`), mois)
  return limite ? formaterDateFrancaise(limite.toISOString().slice(0, 10)) : null
}

/** Contrôle le formulaire et rend le corps du PATCH, ou la première erreur à afficher. */
export function validerFormulaireLot(formulaire: FormulaireLot): ResultatFormulaireLot {
  const dateEntree = lireDateFrancaise(formulaire.date)
  if (!dateEntree) return { ok: false, erreur: MESSAGE_DATE_INVALIDE }
  // Un champ illisible reste NaN pour que le schéma le refuse avec son message.
  const corps: CorpsModificationLot = {
    fournisseurId: texteOuNull(formulaire.fournisseurId),
    numeroLot: texteOuNull(formulaire.numeroLot),
    reference: texteOuNull(formulaire.reference),
    dateEntree,
    viabiliteMois: lireNombreSaisi(formulaire.viabiliteMois),
    prixTotal: lireNombreSaisi(formulaire.prixTotal),
    bio: formulaire.bio,
    nonTraite: formulaire.nonTraite,
    enrobe: formulaire.enrobe,
    // Le traitement n'a de sens que pour un lot traité.
    traitement: formulaire.nonTraite ? null : texteOuNull(formulaire.traitement),
    notes: texteOuNull(formulaire.notes),
  }
  const lu = modifierLotSchema.safeParse(corps)
  return lu.success ? { ok: true, corps } : { ok: false, erreur: premiereErreurLot(lu.error) }
}
