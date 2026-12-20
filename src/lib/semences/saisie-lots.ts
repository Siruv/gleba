/**
 * Saisie groupée de lots de semences (page « Ajouter des lots ») : état d'une
 * ligne, validation, aperçus, corps de la requête, lecture des erreurs du
 * serveur. Fonctions pures, sans navigateur ni base : la page ne fait que les
 * relier à l'écran.
 *
 * Les règles et les messages viennent du schéma serveur (`ligneLotSchema`) et
 * de `normaliserLigneLot` : la ligne est contrôlée avec les MÊMES règles que
 * l'API, rien n'est recopié ici.
 */
import { lireNombreSaisi } from '@/lib/saisie/nombre'
import { ligneLotSchema } from '@/lib/validations/lotSemences'
import {
  calculerDateLimite,
  convertirPoidsEnGraines,
  normaliserLigneLot,
  type OrigineLot,
  type UniteSaisieLot,
} from './lots'

export type OrigineSaisie = 'achat' | 'production' | 'echange' | 'don_recu'

export const ORIGINES_SAISIE: ReadonlyArray<{ valeur: OrigineSaisie; libelle: string }> = [
  { valeur: 'achat', libelle: 'Achat' },
  { valeur: 'production', libelle: 'Graines de ma ferme' },
  { valeur: 'echange', libelle: 'Échange' },
  { valeur: 'don_recu', libelle: 'Don reçu' },
]

export const MESSAGE_DATE_INVALIDE = 'Indiquez une date valide (JJ/MM/AAAA).'
export const MESSAGE_REPRISE = 'Le nombre de graines déjà saisi a été repris dans un lot.'

/** Au-delà, la confirmation résume au lieu de détailler le stock de chaque variété. */
const MAX_STOCKS_DETAILLES = 3

export interface VarieteChoix {
  id: string
  nom: string
  especeId: string
  especeNom: string
  nbGrainesG: number | null
}

/** Une ligne de saisie : tout est en texte, comme dans les champs. */
export interface LigneSaisie {
  /** Identifiant stable de la ligne à l'écran, jamais envoyé. */
  cle: string
  especeTexte: string
  especeId: string
  varieteId: string
  quantite: string
  unite: UniteSaisieLot
  numeroLot: string
  viabiliteMois: string
  prixTotal: string
  bio: boolean
  nonTraite: boolean
  enrobe: boolean
  /** Non traité a été changé à la main : Bio ne la touche plus. */
  nonTraiteModifie?: boolean
  traitement: string
  notes: string
  notesOuvertes: boolean
}

export interface EnteteSaisie {
  origine: OrigineSaisie
  fournisseurId: string
  /** Date telle que saisie, JJ/MM/AAAA. */
  date: string
  reference: string
}

export type EtatLigne = 'vide' | 'valide' | 'invalide'

export interface ValidationLigne {
  etat: EtatLigne
  erreur: string | null
}

export interface CorpsLigne {
  varieteId: string
  quantite: number
  unite: UniteSaisieLot
  numeroLot: string | null
  viabiliteMois: number | null
  prixTotal: number | null
  bio: boolean
  nonTraite: boolean
  enrobe: boolean
  traitement: string | null
  notes: string | null
}

export interface CorpsLots {
  origine: OrigineSaisie
  fournisseurId: string | null
  dateEntree: string
  reference: string | null
  lignes: CorpsLigne[]
}

export function nouvelleLigne(cle: string): LigneSaisie {
  return {
    cle,
    especeTexte: '',
    especeId: '',
    varieteId: '',
    quantite: '',
    unite: 'graines',
    numeroLot: '',
    viabiliteMois: '',
    prixTotal: '',
    bio: false,
    nonTraite: false,
    enrobe: false,
    traitement: '',
    notes: '',
    notesOuvertes: false,
  }
}

/** Ligne pré-remplie avec une variété (paramètre d'URL `?variete=`). */
export function lignePourVariete(cle: string, variete: VarieteChoix): LigneSaisie {
  return { ...nouvelleLigne(cle), especeTexte: variete.especeNom, especeId: variete.especeId, varieteId: variete.id }
}

export function libelleDateEntree(origine: OrigineSaisie): string {
  if (origine === 'production') return 'Date de récolte'
  if (origine === 'achat') return "Date d'achat"
  return 'Date de réception'
}

/** Des graines de la ferme n'ont pas de fournisseur. */
export function fournisseurVisible(origine: OrigineSaisie | OrigineLot): boolean {
  return origine !== 'production'
}

export function libelleBoutonCreer(nbLignesValides: number): string {
  return `Créer ${nbLignesValides} lot${nbLignesValides > 1 ? 's' : ''}`
}

const deux = (n: number) => String(n).padStart(2, '0')

/** Aujourd'hui, jour local de l'utilisateur, en JJ/MM/AAAA. */
export function dateDuJourFrancaise(maintenant: Date = new Date()): string {
  return `${deux(maintenant.getDate())}/${deux(maintenant.getMonth() + 1)}/${maintenant.getFullYear()}`
}

/** « 17/12/2026 » (ou avec . ou -) en « 2026-12-17 » ; `null` si illisible ou impossible. */
export function lireDateFrancaise(texte: string): string | null {
  const m = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/.exec(texte.trim())
  if (!m) return null
  const [jour, mois, annee] = [Number(m[1]), Number(m[2]), Number(m[3])]
  if (annee < 1000) return null
  const date = new Date(Date.UTC(annee, mois - 1, jour))
  if (date.getUTCFullYear() !== annee || date.getUTCMonth() !== mois - 1 || date.getUTCDate() !== jour) return null
  return `${annee}-${deux(mois)}-${deux(jour)}`
}

/** « 2026-12-17 » en « 17/12/2026 ». */
export function formaterDateFrancaise(iso: string): string {
  const [annee, mois, jour] = iso.split('-')
  return `${jour}/${mois}/${annee}`
}

/** Erreur de l'en-tête (la date est obligatoire), ou `null`. */
export function erreurEntete(entete: EnteteSaisie): string | null {
  return lireDateFrancaise(entete.date) ? null : MESSAGE_DATE_INVALIDE
}

const nonVide = (texte: string) => texte.trim() !== ''
const texteOuNull = (texte: string) => (nonVide(texte) ? texte.trim() : null)

/** Rien n'a été saisi ni coché dans la ligne. */
export function ligneVide(ligne: LigneSaisie): boolean {
  return (
    !nonVide(ligne.especeTexte) &&
    !ligne.varieteId &&
    !nonVide(ligne.quantite) &&
    !nonVide(ligne.numeroLot) &&
    !nonVide(ligne.viabiliteMois) &&
    !nonVide(ligne.prixTotal) &&
    !nonVide(ligne.traitement) &&
    !nonVide(ligne.notes) &&
    !ligne.bio &&
    !ligne.nonTraite &&
    !ligne.enrobe
  )
}

export function varietePourLigne(ligne: LigneSaisie, varietes: readonly VarieteChoix[]): VarieteChoix | undefined {
  return ligne.varieteId ? varietes.find((v) => v.id === ligne.varieteId) : undefined
}

/** Valeur lue d'un champ nombre : vide → `null`, illisible → `NaN`. */
const nombreOuNull = (texte: string) => lireNombreSaisi(texte)

/**
 * Ligne telle que l'API la reçoit, avant contrôle : un champ illisible reste
 * `NaN` pour que le schéma le refuse avec son propre message.
 */
function corpsLigneBrut(ligne: LigneSaisie) {
  return {
    varieteId: ligne.varieteId,
    quantite: nombreOuNull(ligne.quantite) ?? undefined,
    unite: ligne.unite,
    numeroLot: texteOuNull(ligne.numeroLot),
    viabiliteMois: nombreOuNull(ligne.viabiliteMois),
    prixTotal: nombreOuNull(ligne.prixTotal),
    bio: ligne.bio,
    nonTraite: ligne.nonTraite,
    enrobe: ligne.enrobe,
    // Le traitement n'a de sens que pour un lot traité.
    traitement: ligne.nonTraite ? null : texteOuNull(ligne.traitement),
    notes: texteOuNull(ligne.notes),
  }
}

/** Contrôle une ligne avec les règles et les messages du serveur. */
export function validerLigne(ligne: LigneSaisie, varietes: readonly VarieteChoix[]): ValidationLigne {
  if (ligneVide(ligne)) return { etat: 'vide', erreur: null }
  const invalide = (erreur: string): ValidationLigne => ({ etat: 'invalide', erreur })
  const variete = varietePourLigne(ligne, varietes)
  const brut = corpsLigneBrut(ligne)
  const lu = ligneLotSchema.safeParse({ ...brut, varieteId: variete ? brut.varieteId : '' })
  if (!lu.success) return invalide(lu.error.issues[0]?.message ?? 'La ligne n\'est pas valide.')
  const quantite = normaliserLigneLot(
    { quantite: lu.data.quantite, unite: lu.data.unite },
    { nbGrainesG: variete?.nbGrainesG },
  )
  return quantite.ok ? { etat: 'valide', erreur: null } : invalide(quantite.error)
}

const formaterNombre = (n: number) => n.toLocaleString('fr-FR', { maximumFractionDigits: 2 })
const pluriel = (n: number, mot: string) => `${formaterNombre(n)} ${mot}${n > 1 ? 's' : ''}`

/** « ≈ 600 graines à 300 graines/g » pour une saisie en grammes, sinon `null`. */
export function apercuConversion(ligne: LigneSaisie, variete: Pick<VarieteChoix, 'nbGrainesG'> | undefined): string | null {
  if (ligne.unite !== 'g') return null
  const poids = nombreOuNull(ligne.quantite)
  const rapport = variete?.nbGrainesG
  if (poids === null || Number.isNaN(poids) || poids <= 0) return null
  if (typeof rapport !== 'number' || !(rapport > 0)) return null
  return `≈ ${pluriel(convertirPoidsEnGraines(poids, rapport), 'graine')} à ${formaterNombre(rapport)} graines/g`
}

/** « Limite : 12/2028 » : date d'entrée plus la viabilité, ou `null` si l'une des deux manque. */
export function apercuDateLimite(dateTexte: string, viabiliteTexte: string): string | null {
  const iso = lireDateFrancaise(dateTexte)
  const mois = nombreOuNull(viabiliteTexte)
  if (!iso || mois === null || !Number.isInteger(mois) || mois < 0 || mois > 600) return null
  const limite = calculerDateLimite(new Date(`${iso}T00:00:00.000Z`), mois)
  if (!limite) return null
  return `Limite : ${deux(limite.getUTCMonth() + 1)}/${limite.getUTCFullYear()}`
}

/**
 * Corps du POST. Seules les lignes valides partent ; `cles` donne, dans l'ordre
 * d'envoi, la ligne d'écran de chacune : « Ligne N » du serveur est la Nème
 * ligne ENVOYÉE, pas la Nème de l'écran.
 */
export function construireCorps(
  entete: EnteteSaisie,
  lignes: readonly LigneSaisie[],
  varietes: readonly VarieteChoix[],
): { corps: CorpsLots; cles: string[] } {
  const envoyees = lignes.filter((l) => validerLigne(l, varietes).etat === 'valide')
  return {
    cles: envoyees.map((l) => l.cle),
    corps: {
      origine: entete.origine,
      fournisseurId: fournisseurVisible(entete.origine) ? texteOuNull(entete.fournisseurId) : null,
      dateEntree: lireDateFrancaise(entete.date) ?? '',
      reference: texteOuNull(entete.reference),
      lignes: envoyees.map((l) => corpsLigneBrut(l) as CorpsLigne),
    },
  }
}

/** « Ligne 2 : … » du serveur rattaché à la 2e ligne envoyée ; sinon erreur générale (`cle: null`). */
export function erreurServeurVersLigne(
  message: string,
  cles: readonly string[],
): { cle: string | null; message: string } {
  const m = /^Ligne (\d+) : ([\s\S]*)$/.exec(message)
  const cle = m ? cles[Number(m[1]) - 1] : undefined
  return m && cle !== undefined ? { cle, message: m[2] } : { cle: null, message }
}

export interface ResultatCreation {
  nbLots: number
  stocks: ReadonlyArray<{ varieteId: string; stockNbGraines: number | null }>
  nbReprises: number
}

/** « 3 lots créés. Stock de Marmande : 80 graines. » */
export function messageConfirmation(resultat: ResultatCreation, nomVariete: (varieteId: string) => string): string {
  const { nbLots, nbReprises } = resultat
  const stocks = resultat.stocks.filter((s) => typeof s.stockNbGraines === 'number')
  const phrases = [`${nbLots} lot${nbLots > 1 ? 's' : ''} créé${nbLots > 1 ? 's' : ''}.`]
  if (stocks.length > MAX_STOCKS_DETAILLES) {
    phrases.push(`Stock mis à jour pour ${stocks.length} variétés.`)
  } else {
    for (const s of stocks) phrases.push(`Stock de ${nomVariete(s.varieteId)} : ${pluriel(s.stockNbGraines as number, 'graine')}.`)
  }
  if (nbReprises > 0) phrases.push(MESSAGE_REPRISE)
  return phrases.join(' ')
}

/** Noms d'espèces uniques, triés en français. */
export function optionsEspeces(varietes: readonly VarieteChoix[]): string[] {
  return [...new Set(varietes.map((v) => v.especeNom))].sort((a, b) => a.localeCompare(b, 'fr'))
}

const nomNormalise = (t: string) => t.trim().toLocaleLowerCase('fr-FR')

/** Texte du champ espèce : retient l'espèce reconnue par son nom, retire une variété d'une autre espèce. */
export function changerEspece(ligne: LigneSaisie, texte: string, varietes: readonly VarieteChoix[]): LigneSaisie {
  const trouvee = varietes.find((v) => nomNormalise(v.especeNom) === nomNormalise(texte))
  const especeId = trouvee?.especeId ?? ''
  const garder = !!especeId && especeId === ligne.especeId
  return { ...ligne, especeTexte: texte, especeId, varieteId: garder ? ligne.varieteId : '' }
}

/** Choix d'une variété : sans graines par gramme, l'unité g repasse en graines. */
export function changerVariete(ligne: LigneSaisie, varieteId: string, varietes: readonly VarieteChoix[]): LigneSaisie {
  const variete = varietes.find((v) => v.id === varieteId)
  const grammesPossibles = typeof variete?.nbGrainesG === 'number' && variete.nbGrainesG > 0
  return { ...ligne, varieteId, unite: ligne.unite === 'g' && !grammesPossibles ? 'graines' : ligne.unite }
}
