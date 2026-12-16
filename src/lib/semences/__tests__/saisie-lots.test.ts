/**
 * Saisie groupée de lots de semences : fonctions pures de la page « Ajouter des lots ».
 */
import { describe, expect, it } from 'vitest'
import { ligneLotSchema } from '@/lib/validations/lotSemences'
import { MESSAGE_GRAINES_G_REQUIS } from '../lots'
import {
  apercuConversion,
  apercuDateLimite,
  changerEspece,
  changerVariete,
  construireCorps,
  dateDuJourFrancaise,
  erreurEntete,
  erreurServeurVersLigne,
  formaterDateFrancaise,
  fournisseurVisible,
  libelleBoutonCreer,
  libelleDateEntree,
  lireDateFrancaise,
  lignePourVariete,
  messageConfirmation,
  nouvelleLigne,
  optionsEspeces,
  validerLigne,
  type EnteteSaisie,
  type LigneSaisie,
  type VarieteChoix,
} from '../saisie-lots'

const marmande: VarieteChoix = { id: 'v-marmande', nom: 'Marmande', especeId: 'Tomate', especeNom: 'Tomate', nbGrainesG: 300 }
const sansPoids: VarieteChoix = { id: 'v-coeur', nom: 'Cœur de bœuf', especeId: 'Tomate', especeNom: 'Tomate', nbGrainesG: null }
const perso: VarieteChoix = { id: 'cuid1', nom: 'Ma carotte', especeId: 'cuid-esp', especeNom: 'Carotte', nbGrainesG: 800 }
const varietes = [marmande, sansPoids, perso]

const ligne = (extra: Partial<LigneSaisie> = {}): LigneSaisie => ({
  ...nouvelleLigne('l1'),
  especeTexte: 'Tomate',
  especeId: 'Tomate',
  varieteId: marmande.id,
  quantite: '100',
  ...extra,
})

const entete: EnteteSaisie = { origine: 'achat', fournisseurId: 'Agrosemens', date: '17/12/2026', reference: ' F-12 ' }

describe('libellés et visibilité selon l\'origine', () => {
  it('le libellé de la date suit l\'origine', () => {
    expect(libelleDateEntree('achat')).toBe("Date d'achat")
    expect(libelleDateEntree('production')).toBe('Date de récolte')
    expect(libelleDateEntree('echange')).toBe('Date de réception')
    expect(libelleDateEntree('don_recu')).toBe('Date de réception')
  })
  it('le fournisseur est masqué pour les graines de la ferme seulement', () => {
    expect(fournisseurVisible('production')).toBe(false)
    for (const o of ['achat', 'echange', 'don_recu'] as const) expect(fournisseurVisible(o)).toBe(true)
  })
  it('bouton de création : singulier à 0 et à 1', () => {
    expect(libelleBoutonCreer(0)).toBe('Créer 0 lot')
    expect(libelleBoutonCreer(1)).toBe('Créer 1 lot')
    expect(libelleBoutonCreer(3)).toBe('Créer 3 lots')
  })
})

describe('dates au format français', () => {
  it('lit JJ/MM/AAAA en AAAA-MM-JJ, séparateurs / . - et jours sur un chiffre', () => {
    expect(lireDateFrancaise('17/12/2026')).toBe('2026-12-17')
    expect(lireDateFrancaise('3.1.2026')).toBe('2026-01-03')
    expect(lireDateFrancaise(' 03-01-2026 ')).toBe('2026-01-03')
  })
  it('refuse une date impossible ou incomplète', () => {
    for (const t of ['', '31/02/2026', '17/13/2026', '2026-12-17', '17/12/26', 'hier', '00/01/2026']) {
      expect(lireDateFrancaise(t), t).toBeNull()
    }
  })
  it('formate AAAA-MM-JJ en JJ/MM/AAAA', () => {
    expect(formaterDateFrancaise('2026-01-03')).toBe('03/01/2026')
  })
  it('date du jour : jour local, pas jour UTC', () => {
    expect(dateDuJourFrancaise(new Date(2026, 11, 17, 23, 59))).toBe('17/12/2026')
    expect(dateDuJourFrancaise(new Date(2026, 0, 3, 0, 1))).toBe('03/01/2026')
  })
  it('erreur d\'en-tête : date illisible', () => {
    expect(erreurEntete(entete)).toBeNull()
    expect(erreurEntete({ ...entete, date: '31/02/2026' })).toBe('Indiquez une date valide (JJ/MM/AAAA).')
  })
})

describe('validation d\'une ligne', () => {
  it('une ligne entièrement vide est « vide », pas en erreur', () => {
    expect(validerLigne(nouvelleLigne('x'), varietes)).toEqual({ etat: 'vide', erreur: null })
  })
  it('une ligne correcte est valide', () => {
    expect(validerLigne(ligne(), varietes)).toEqual({ etat: 'valide', erreur: null })
  })
  it('variété non choisie : le message du schéma serveur', () => {
    const r = validerLigne(ligne({ varieteId: '' }), varietes)
    expect(r).toEqual({ etat: 'invalide', erreur: 'Choisissez une variété.' })
  })
  it('variété inconnue de la liste : même message', () => {
    expect(validerLigne(ligne({ varieteId: 'fantome' }), varietes).erreur).toBe('Choisissez une variété.')
  })
  it('quantité absente, illisible, nulle, décimale en graines', () => {
    expect(validerLigne(ligne({ quantite: '' }), varietes).erreur).toBe('Indiquez une quantité sous forme de nombre.')
    expect(validerLigne(ligne({ quantite: 'abc' }), varietes).erreur).toBe('Indiquez une quantité sous forme de nombre.')
    expect(validerLigne(ligne({ quantite: '0' }), varietes).erreur).toBe('La quantité doit être supérieure à zéro.')
    expect(validerLigne(ligne({ quantite: '-4' }), varietes).erreur).toBe('La quantité doit être supérieure à zéro.')
    expect(validerLigne(ligne({ quantite: '2,5' }), varietes).erreur).toBe('Le nombre de graines doit être un entier supérieur à zéro.')
  })
  it('unité g : refusée sans graines par gramme, acceptée avec, décimales permises', () => {
    expect(validerLigne(ligne({ varieteId: sansPoids.id, unite: 'g', quantite: '2' }), varietes).erreur).toBe(MESSAGE_GRAINES_G_REQUIS)
    expect(validerLigne(ligne({ unite: 'g', quantite: '0,5' }), varietes).etat).toBe('valide')
  })
  it('viabilité : entier de 0 à 600', () => {
    expect(validerLigne(ligne({ viabiliteMois: '0' }), varietes).etat).toBe('valide')
    expect(validerLigne(ligne({ viabiliteMois: '600' }), varietes).etat).toBe('valide')
    expect(validerLigne(ligne({ viabiliteMois: '601' }), varietes).erreur).toBe('La viabilité ne peut pas dépasser 600 mois.')
    expect(validerLigne(ligne({ viabiliteMois: '-1' }), varietes).erreur).toBe('La viabilité ne peut pas être négative.')
    expect(validerLigne(ligne({ viabiliteMois: '2,5' }), varietes).erreur).toBe("La viabilité s'exprime en mois, nombre entier.")
  })
  it('prix : zéro accepté, négatif ou illisible refusé', () => {
    expect(validerLigne(ligne({ prixTotal: '0' }), varietes).etat).toBe('valide')
    expect(validerLigne(ligne({ prixTotal: '12,50' }), varietes).etat).toBe('valide')
    expect(validerLigne(ligne({ prixTotal: '-1' }), varietes).erreur).toBe('Le prix ne peut pas être négatif.')
    expect(validerLigne(ligne({ prixTotal: 'cher' }), varietes).erreur).toBe('Le prix doit être un nombre.')
  })
  it('les messages sont ceux du schéma serveur, pas une copie', () => {
    const issue = ligneLotSchema.safeParse({ varieteId: 'v', quantite: 0 })
    expect(issue.success).toBe(false)
    expect(validerLigne(ligne({ quantite: '0' }), varietes).erreur).toBe(issue.error?.issues[0].message)
  })
})

describe('aperçus', () => {
  it('conversion : seulement en grammes, avec les graines par gramme', () => {
    expect(apercuConversion(ligne({ unite: 'g', quantite: '2' }), marmande)).toBe('≈ 600 graines à 300 graines/g')
    expect(apercuConversion(ligne({ unite: 'graines' }), marmande)).toBeNull()
    expect(apercuConversion(ligne({ unite: 'g', quantite: '' }), marmande)).toBeNull()
    expect(apercuConversion(ligne({ unite: 'g', quantite: '2' }), sansPoids)).toBeNull()
    expect(apercuConversion(ligne({ unite: 'g', quantite: '2' }), undefined)).toBeNull()
  })
  it('conversion : singulier à une graine, décimales du rapport en français', () => {
    expect(apercuConversion(ligne({ unite: 'g', quantite: '0,01' }), { ...marmande, nbGrainesG: 100 })).toBe('≈ 1 graine à 100 graines/g')
    expect(apercuConversion(ligne({ unite: 'g', quantite: '1' }), { ...marmande, nbGrainesG: 12.5 })).toBe('≈ 13 graines à 12,5 graines/g')
  })
  it('date limite : mois/année, fin de mois conservée', () => {
    expect(apercuDateLimite('17/12/2026', '24')).toBe('Limite : 12/2028')
    expect(apercuDateLimite('31/01/2026', '1')).toBe('Limite : 02/2026')
    expect(apercuDateLimite('17/12/2026', '0')).toBe('Limite : 12/2026')
  })
  it('date limite : rien sans viabilité valide ni date valide', () => {
    expect(apercuDateLimite('17/12/2026', '')).toBeNull()
    expect(apercuDateLimite('17/12/2026', 'x')).toBeNull()
    expect(apercuDateLimite('17/12/2026', '2,5')).toBeNull()
    expect(apercuDateLimite('17/12/2026', '601')).toBeNull()
    expect(apercuDateLimite('31/02/2026', '12')).toBeNull()
  })
})

describe('corps de la requête', () => {
  it('en-tête commun et une ligne par paquet valide, avec les clés des lignes envoyées', () => {
    const a = ligne({ cle: 'a', quantite: '2', unite: 'g', numeroLot: ' L-7 ', viabiliteMois: '24', prixTotal: '12,5', bio: true, enrobe: true })
    const vide = nouvelleLigne('v')
    const b = ligne({ cle: 'b', varieteId: perso.id, especeId: 'cuid-esp', quantite: '40', notes: ' à trier ' })
    const { corps, cles } = construireCorps(entete, [a, vide, b], varietes)
    expect(cles).toEqual(['a', 'b'])
    expect(corps).toEqual({
      origine: 'achat',
      fournisseurId: 'Agrosemens',
      dateEntree: '2026-12-17',
      reference: 'F-12',
      lignes: [
        { varieteId: marmande.id, quantite: 2, unite: 'g', numeroLot: 'L-7', viabiliteMois: 24, prixTotal: 12.5, bio: true, nonTraite: false, enrobe: true, traitement: null, notes: null },
        { varieteId: perso.id, quantite: 40, unite: 'graines', numeroLot: null, viabiliteMois: null, prixTotal: null, bio: false, nonTraite: false, enrobe: false, traitement: null, notes: 'à trier' },
      ],
    })
  })
  it('le corps passe le schéma serveur', async () => {
    const { creerLotsSchema } = await import('@/lib/validations/lotSemences')
    const { corps } = construireCorps(entete, [ligne({ viabiliteMois: '12' })], varietes)
    expect(creerLotsSchema.safeParse(corps).success).toBe(true)
  })
  it('graines de la ferme : pas de fournisseur envoyé, même s\'il reste en mémoire', () => {
    const { corps } = construireCorps({ ...entete, origine: 'production' }, [ligne()], varietes)
    expect(corps.fournisseurId).toBeNull()
    expect(corps.origine).toBe('production')
  })
  it('fournisseur et référence vides : null', () => {
    const { corps } = construireCorps({ ...entete, fournisseurId: '', reference: '  ' }, [ligne()], varietes)
    expect(corps.fournisseurId).toBeNull()
    expect(corps.reference).toBeNull()
  })
  it('le traitement n\'est envoyé que si « Non traité » est décoché', () => {
    const traite = construireCorps(entete, [ligne({ traitement: ' Thirame ' })], varietes).corps.lignes[0]
    expect(traite.traitement).toBe('Thirame')
    const nonTraite = construireCorps(entete, [ligne({ nonTraite: true, traitement: 'Thirame' })], varietes).corps.lignes[0]
    expect(nonTraite.traitement).toBeNull()
  })
  it('les lignes invalides ne sont pas envoyées', () => {
    const { cles } = construireCorps(entete, [ligne({ cle: 'ok' }), ligne({ cle: 'ko', quantite: '0' })], varietes)
    expect(cles).toEqual(['ok'])
  })
})

describe('erreur du serveur rattachée à une ligne', () => {
  it('« Ligne 2 : … » va sur la 2e ligne envoyée, pas sur la 2e de l\'écran', () => {
    expect(erreurServeurVersLigne('Ligne 2 : Variété introuvable.', ['a', 'c'])).toEqual({ cle: 'c', message: 'Variété introuvable.' })
  })
  it('sans préfixe ou hors plage : erreur générale', () => {
    expect(erreurServeurVersLigne('Fournisseur introuvable.', ['a'])).toEqual({ cle: null, message: 'Fournisseur introuvable.' })
    expect(erreurServeurVersLigne('Ligne 9 : trop loin', ['a'])).toEqual({ cle: null, message: 'Ligne 9 : trop loin' })
    expect(erreurServeurVersLigne('Ligne 0 : zéro', ['a'])).toEqual({ cle: null, message: 'Ligne 0 : zéro' })
  })
})

describe('message de confirmation', () => {
  const nom = (id: string) => ({ [marmande.id]: 'Marmande', [perso.id]: 'Ma carotte' })[id] ?? id
  it('pluriel avec le stock de la variété', () => {
    expect(messageConfirmation({ nbLots: 3, stocks: [{ varieteId: marmande.id, stockNbGraines: 80 }], nbReprises: 0 }, nom)).toBe(
      '3 lots créés. Stock de Marmande : 80 graines.',
    )
  })
  it('singulier : un lot, une graine', () => {
    expect(messageConfirmation({ nbLots: 1, stocks: [{ varieteId: marmande.id, stockNbGraines: 1 }], nbReprises: 0 }, nom)).toBe(
      '1 lot créé. Stock de Marmande : 1 graine.',
    )
  })
  it('lot de reprise : la phrase est ajoutée', () => {
    expect(messageConfirmation({ nbLots: 1, stocks: [{ varieteId: marmande.id, stockNbGraines: 80 }], nbReprises: 1 }, nom)).toBe(
      '1 lot créé. Stock de Marmande : 80 graines. Le nombre de graines déjà saisi a été repris dans un lot.',
    )
  })
  it('deux variétés : une phrase de stock chacune ; au-delà de trois, un résumé', () => {
    const deux = messageConfirmation(
      { nbLots: 2, stocks: [{ varieteId: marmande.id, stockNbGraines: 10 }, { varieteId: perso.id, stockNbGraines: 20 }], nbReprises: 0 },
      nom,
    )
    expect(deux).toBe('2 lots créés. Stock de Marmande : 10 graines. Stock de Ma carotte : 20 graines.')
    const quatre = messageConfirmation(
      { nbLots: 4, stocks: ['a', 'b', 'c', 'd'].map((varieteId) => ({ varieteId, stockNbGraines: 1 })), nbReprises: 0 },
      nom,
    )
    expect(quatre).toBe('4 lots créés. Stock mis à jour pour 4 variétés.')
  })
  it('stock absent de la réponse : pas de phrase de stock', () => {
    expect(messageConfirmation({ nbLots: 2, stocks: [], nbReprises: 0 }, nom)).toBe('2 lots créés.')
  })
})

describe('choix d\'espèce et de variété', () => {
  it('liste d\'espèces : noms uniques triés en français', () => {
    expect(optionsEspeces([...varietes, { ...marmande, id: 'autre' }])).toEqual(['Carotte', 'Tomate'])
  })
  it('espèce reconnue par son nom : son identifiant est retenu, la variété d\'une autre espèce est retirée', () => {
    const l = changerEspece(ligne(), 'carotte', varietes)
    expect(l).toMatchObject({ especeTexte: 'carotte', especeId: 'cuid-esp', varieteId: '' })
  })
  it('espèce inconnue : pas d\'identifiant, texte gardé', () => {
    expect(changerEspece(ligne(), 'Tom', varietes)).toMatchObject({ especeTexte: 'Tom', especeId: '', varieteId: '' })
  })
  it('même espèce retapée : la variété est gardée', () => {
    expect(changerEspece(ligne(), 'Tomate', varietes).varieteId).toBe(marmande.id)
  })
  it('variété sans graines par gramme : l\'unité g repasse en graines', () => {
    expect(changerVariete(ligne({ unite: 'g' }), sansPoids.id, varietes)).toMatchObject({ varieteId: sansPoids.id, unite: 'graines' })
    expect(changerVariete(ligne({ unite: 'g' }), marmande.id, varietes).unite).toBe('g')
  })
  it('pré-remplissage depuis ?variete= : espèce et variété', () => {
    expect(lignePourVariete('p', perso)).toMatchObject({ cle: 'p', especeTexte: 'Carotte', especeId: 'cuid-esp', varieteId: 'cuid1' })
  })
})
