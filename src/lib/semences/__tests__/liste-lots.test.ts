/**
 * Liste des lots de semences (page Stocks, vue « Lots ») : fonctions pures.
 */
import { describe, expect, it } from 'vitest'
import {
  filtrerLots,
  formaterDateLot,
  estLotEpuise,
  formaterReste,
  libelleNumeroLot,
  libelleOrigine,
  messageApresMouvement,
  MESSAGE_LOT_EPUISE_MASQUE,
  parametresSuppression,
  suppressionBloquee,
  texteGrainesRestantes,
  texteHistoriqueLot,
  texteLotsEpuisesMasques,
  optionsEspecesLots,
  optionsFournisseursLots,
  resteEnGrammes,
  statutDateLimite,
  trierLots,
  type LotListe,
} from '../liste-lots'

function lot(patch: Partial<LotListe> & { id: string }): LotListe {
  return {
    varieteId: 'v1',
    origine: 'achat',
    fournisseurId: null,
    numeroLot: null,
    reference: null,
    dateEntree: '2026-03-10T00:00:00.000Z',
    quantiteInitiale: 100,
    quantiteRestante: 100,
    nbMouvements: 0,
    prixTotal: null,
    viabiliteMois: null,
    dateLimite: null,
    bio: false,
    nonTraite: false,
    enrobe: false,
    traitement: null,
    notes: null,
    createdAt: '2026-03-10T08:00:00.000Z',
    variete: { id: 'v1', nom: 'Marmande', especeId: 'Tomate', nbGrainesG: 300 },
    ...patch,
  }
}

const nomEspece = (id: string) => ({ Tomate: 'Tomate', cuid1: 'Pois chiche' })[id] ?? id

describe('formaterDateLot', () => {
  it('JJ/MM/AAAA depuis la date ISO du serveur, le jour est lu en UTC', () => {
    expect(formaterDateLot('2026-03-10T00:00:00.000Z')).toBe('10/03/2026')
    expect(formaterDateLot('2026-12-31T00:00:00.000Z')).toBe('31/12/2026')
  })
  it('date absente : un tiret', () => {
    expect(formaterDateLot(null)).toBe('-')
  })
})

describe('libelleNumeroLot', () => {
  it('précédé de #, tiret si absent ou vide', () => {
    expect(libelleNumeroLot('A12')).toBe('#A12')
    expect(libelleNumeroLot(null)).toBe('-')
    expect(libelleNumeroLot('  ')).toBe('-')
  })
})

describe('libelleOrigine', () => {
  it('textes des cinq origines, Reprise pour les lots repris', () => {
    expect(libelleOrigine('achat')).toBe('Achat')
    expect(libelleOrigine('production')).toBe('Graines de ma ferme')
    expect(libelleOrigine('echange')).toBe('Échange')
    expect(libelleOrigine('don_recu')).toBe('Don reçu')
    expect(libelleOrigine('reprise')).toBe('Reprise')
  })
})

describe('statutDateLimite', () => {
  const aujourdhui = new Date(2026, 11, 16, 15, 30) // 16/12/2026, heure locale
  it('sans date limite : aucun statut', () => {
    expect(statutDateLimite(null, aujourdhui)).toBeNull()
  })
  it('passée : dépassée, y compris la veille', () => {
    expect(statutDateLimite('2026-12-15T00:00:00.000Z', aujourdhui)).toBe('depassee')
    expect(statutDateLimite('2025-01-01T00:00:00.000Z', aujourdhui)).toBe('depassee')
  })
  it("aujourd'hui n'est pas encore dépassée : bientôt", () => {
    expect(statutDateLimite('2026-12-16T00:00:00.000Z', aujourdhui)).toBe('bientot')
  })
  it('dans les deux mois (bornes comprises) : bientôt', () => {
    expect(statutDateLimite('2027-02-16T00:00:00.000Z', aujourdhui)).toBe('bientot')
    expect(statutDateLimite('2027-01-05T00:00:00.000Z', aujourdhui)).toBe('bientot')
  })
  it('au-delà de deux mois : aucun statut', () => {
    expect(statutDateLimite('2027-02-17T00:00:00.000Z', aujourdhui)).toBeNull()
    expect(statutDateLimite('2028-06-30T00:00:00.000Z', aujourdhui)).toBeNull()
  })
  it('fin de mois : 31/12 + 2 mois = 28/02', () => {
    const finDecembre = new Date(2026, 11, 31)
    expect(statutDateLimite('2027-02-28T00:00:00.000Z', finDecembre)).toBe('bientot')
    expect(statutDateLimite('2027-03-01T00:00:00.000Z', finDecembre)).toBeNull()
  })
})

describe('formaterReste et resteEnGrammes', () => {
  it('le nombre avec séparateur de milliers français, unité accordée', () => {
    expect(formaterReste(1200)).toEqual({ nombre: '1\u202f200', unite: 'graines' })
    expect(formaterReste(1)).toEqual({ nombre: '1', unite: 'graine' })
    expect(formaterReste(0)).toEqual({ nombre: '0', unite: 'graine' })
  })
  it('équivalent en g avec le calcul de la planification : 35 graines à 325 graines/g', () => {
    expect(resteEnGrammes(35, 325)).toBe('≈ 0,108 g')
    expect(resteEnGrammes(1000, 2.5)).toBe('≈ 400 g')
  })
  it('sans graines par gramme connues, ou reste à zéro : rien', () => {
    expect(resteEnGrammes(35, null)).toBeNull()
    expect(resteEnGrammes(35, 0)).toBeNull()
    expect(resteEnGrammes(0, 300)).toBeNull()
  })
})

describe('trierLots', () => {
  it("date d'entrée décroissante, puis création la plus récente d'abord, sans modifier l'entrée", () => {
    const a = lot({ id: 'a', dateEntree: '2026-01-05T00:00:00.000Z' })
    const b = lot({ id: 'b', dateEntree: '2026-06-01T00:00:00.000Z', createdAt: '2026-06-01T08:00:00.000Z' })
    const c = lot({ id: 'c', dateEntree: '2026-06-01T00:00:00.000Z', createdAt: '2026-06-01T09:00:00.000Z' })
    const entree = [a, b, c]
    expect(trierLots(entree).map((l) => l.id)).toEqual(['c', 'b', 'a'])
    expect(entree.map((l) => l.id)).toEqual(['a', 'b', 'c'])
  })
})

describe('filtrerLots', () => {
  const marmande = lot({ id: '1', numeroLot: 'MR-22', fournisseurId: 'Biaugerme', reference: 'F-2026-04' })
  const pois = lot({
    id: '2',
    varieteId: 'v2',
    variete: { id: 'v2', nom: 'Rouge de Bordeaux', especeId: 'cuid1', nbGrainesG: null },
    fournisseurId: 'Agrosemens',
    notes: 'Sachet entamé',
  })
  const lots = [marmande, pois]
  const sansFiltre = { recherche: '', fournisseurId: '', especeId: '', varieteId: '' }

  it('sans filtre : tout', () => {
    expect(filtrerLots(lots, sansFiltre, nomEspece)).toEqual(lots)
  })
  it('recherche insensible aux accents et à la casse : variété, espèce, fournisseur, n° de lot, référence, notes', () => {
    const cherche = (recherche: string) => filtrerLots(lots, { ...sansFiltre, recherche }, nomEspece).map((l) => l.id)
    expect(cherche('marmande')).toEqual(['1'])
    expect(cherche('POIS CHICHE')).toEqual(['2'])
    expect(cherche('biau')).toEqual(['1'])
    expect(cherche('mr-22')).toEqual(['1'])
    expect(cherche('f-2026')).toEqual(['1'])
    expect(cherche('entame')).toEqual(['2'])
    expect(cherche('introuvable')).toEqual([])
  })
  it('fournisseur, espèce et variété sont des égalités', () => {
    expect(filtrerLots(lots, { ...sansFiltre, fournisseurId: 'Agrosemens' }, nomEspece).map((l) => l.id)).toEqual(['2'])
    expect(filtrerLots(lots, { ...sansFiltre, especeId: 'Tomate' }, nomEspece).map((l) => l.id)).toEqual(['1'])
    expect(filtrerLots(lots, { ...sansFiltre, varieteId: 'v2' }, nomEspece).map((l) => l.id)).toEqual(['2'])
  })
  it('les filtres se cumulent', () => {
    expect(filtrerLots(lots, { ...sansFiltre, especeId: 'Tomate', fournisseurId: 'Agrosemens' }, nomEspece)).toEqual([])
  })
})

describe('options de filtres', () => {
  const lots = [
    lot({ id: '1', fournisseurId: 'Biaugerme' }),
    lot({ id: '2', fournisseurId: 'Agrosemens', variete: { id: 'v2', nom: 'X', especeId: 'cuid1', nbGrainesG: null } }),
    lot({ id: '3', fournisseurId: 'Biaugerme' }),
    lot({ id: '4', fournisseurId: null }),
  ]
  it('fournisseurs distincts, triés en français, sans les lots sans fournisseur', () => {
    expect(optionsFournisseursLots(lots)).toEqual(['Agrosemens', 'Biaugerme'])
  })
  it('espèces distinctes avec leur nom, triées par nom', () => {
    expect(optionsEspecesLots(lots, nomEspece)).toEqual([
      { id: 'cuid1', nom: 'Pois chiche' },
      { id: 'Tomate', nom: 'Tomate' },
    ])
  })
})

describe('lots épuisés', () => {
  it('épuisé = reste à zéro', () => {
    expect(estLotEpuise(lot({ id: 'a', quantiteRestante: 0 }))).toBe(true)
    expect(estLotEpuise(lot({ id: 'a', quantiteRestante: 1 }))).toBe(false)
  })

  it('compteur des lots masqués : singulier, pluriel, rien à zéro', () => {
    expect(texteLotsEpuisesMasques(0)).toBeNull()
    expect(texteLotsEpuisesMasques(1)).toBe('1 lot épuisé masqué.')
    expect(texteLotsEpuisesMasques(2)).toBe('2 lots épuisés masqués.')
  })

  it('texte de l\'historique conservé après la suppression du lot', () => {
    expect(texteHistoriqueLot(4)).toBe("Ce lot a un historique de 4 mouvements. Il reste visible dans l'historique de la variété, avec son entrée initiale.")
    expect(texteHistoriqueLot(1)).toBe("Ce lot a un historique de 1 mouvement. Il reste visible dans l'historique de la variété, avec son entrée initiale.")
  })

  it('encadré des graines restantes, singulier et pluriel', () => {
    expect(texteGrainesRestantes(30)).toBe('Ce lot contient encore 30 graines. Elles seront retirées du stock de la variété.')
    expect(texteGrainesRestantes(1500)).toBe('Ce lot contient encore 1\u202f500 graines. Elles seront retirées du stock de la variété.')
    expect(texteGrainesRestantes(1)).toBe('Ce lot contient encore 1 graine. Elle sera retirée du stock de la variété.')
  })

  it('suppression : lot épuisé sans mouvement, comme avant', () => {
    expect(parametresSuppression(lot({ id: 'a', quantiteRestante: 0, nbMouvements: 0 }), null)).toEqual({
      warning: undefined,
      libelleConfirmation: undefined,
    })
  })

  it('suppression : lot sans mouvement mais avec des graines, encadré ambre des graines retirées', () => {
    expect(parametresSuppression(lot({ id: 'a', quantiteRestante: 30, nbMouvements: 0 }), null)).toEqual({
      warning: 'Ce lot contient encore 30 graines. Elles seront retirées du stock de la variété.',
      libelleConfirmation: undefined,
    })
    expect(parametresSuppression(lot({ id: 'a', quantiteRestante: 1, nbMouvements: 0 }), null).warning).toBe(
      'Ce lot contient encore 1 graine. Elle sera retirée du stock de la variété.',
    )
  })

  it('suppression : lot épuisé avec historique, encadré ambre et bouton dédié', () => {
    expect(parametresSuppression(lot({ id: 'a', quantiteRestante: 0, nbMouvements: 3 }), null)).toEqual({
      warning: "Ce lot a un historique de 3 mouvements. Il reste visible dans l'historique de la variété, avec son entrée initiale.",
      libelleConfirmation: 'Supprimer le lot',
    })
  })

  it('suppression : lot avec des graines et un historique, encadré ambre dès l\'ouverture, bouton habituel', () => {
    expect(parametresSuppression(lot({ id: 'a', quantiteRestante: 12, nbMouvements: 3 }), null)).toEqual({
      warning: "Ce lot a un historique et il reste 12 graines : sortez-les ou ajustez le stock à zéro d'abord.",
      libelleConfirmation: undefined,
    })
    expect(parametresSuppression(lot({ id: 'a', quantiteRestante: 1, nbMouvements: 1 }), null).warning).toBe(
      "Ce lot a un historique et il reste une graine : sortez-la ou ajustez le stock à zéro d'abord.",
    )
  })

  it('suppression bloquée : seulement avec au moins un mouvement hors entrée ET un reste > 0', () => {
    expect(suppressionBloquee(lot({ id: 'a', quantiteRestante: 12, nbMouvements: 3 }))).toBe(true)
    expect(suppressionBloquee(lot({ id: 'a', quantiteRestante: 1, nbMouvements: 1 }))).toBe(true)
    expect(suppressionBloquee(lot({ id: 'a', quantiteRestante: 0, nbMouvements: 3 }))).toBe(false)
    expect(suppressionBloquee(lot({ id: 'a', quantiteRestante: 30, nbMouvements: 0 }))).toBe(false)
    expect(suppressionBloquee(lot({ id: 'a', quantiteRestante: 0, nbMouvements: 0 }))).toBe(false)
  })

  it('suppression : le refus du serveur remplace l\'encadré', () => {
    expect(parametresSuppression(lot({ id: 'a', quantiteRestante: 12, nbMouvements: 3 }), 'Refus.').warning).toBe('Refus.')
    expect(parametresSuppression(lot({ id: 'a', quantiteRestante: 0, nbMouvements: 3 }), 'Refus.').warning).toBe('Refus.')
    expect(parametresSuppression(lot({ id: 'a', quantiteRestante: 30, nbMouvements: 0 }), 'Refus.').warning).toBe('Refus.')
  })

  it('après un mouvement qui vide le lot : message seulement si les épuisés sont masqués', () => {
    expect(MESSAGE_LOT_EPUISE_MASQUE).toBe('Lot épuisé : il est masqué de la liste.')
    expect(messageApresMouvement(0, false)).toBe(MESSAGE_LOT_EPUISE_MASQUE)
    expect(messageApresMouvement(0, true)).toBeUndefined()
    expect(messageApresMouvement(5, false)).toBeUndefined()
  })
})
