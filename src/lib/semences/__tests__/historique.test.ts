/**
 * Historique d'un lot : libellés de type, variation signée et sa couleur, filtre
 * par type, ligne de détail, règle du dernier mouvement (celle de
 * `annulerMouvement`) et textes d'annulation.
 */
import { describe, expect, it } from 'vitest'
import {
  causesDuFiltre,
  FILTRES_HISTORIQUE,
  LIBELLE_TOUTES_CAUSES,
  derniersMouvementsParLot,
  filtrerMouvements,
  libelleLotMouvement,
  libelleType,
  lectureVariation,
  lienMouvements,
  messageAnnulation,
  messageConfirmationAnnulation,
  texteDetail,
  titreHistorique,
  type MouvementHistorique,
} from '../historique'

function mouvement(patch: Partial<MouvementHistorique> = {}): MouvementHistorique {
  return {
    id: 'm1',
    lotId: 'l1',
    lotNumero: null,
    varieteId: 'v1',
    date: '2026-03-10T00:00:00.000Z',
    type: 'perte',
    variation: -10,
    resteApres: 90,
    cause: null,
    motif: null,
    notes: null,
    createdAt: '2026-03-10T08:00:00.000Z',
    lot: { id: 'l1', numeroLot: 'MR-22', reference: null, variete: { id: 'v1', nom: 'Marmande' } },
    ...patch,
  }
}

describe('libellé de type', () => {
  it('types connus en français', () => {
    expect(libelleType('entree')).toBe('Entrée initiale')
    expect(libelleType('perte')).toBe('Perte')
    expect(libelleType('don')).toBe('Don')
    expect(libelleType('vente')).toBe('Vente')
    expect(libelleType('echange')).toBe('Échange')
    expect(libelleType('ajustement')).toBe('Ajustement')
  })
  it('type inconnu : rendu tel quel, jamais vide', () => {
    expect(libelleType('semis')).toBe('semis')
  })
})

describe('variation signée', () => {
  it('positive : plus, vert', () => {
    expect(lectureVariation(35)).toEqual({ texte: '+35 graines', ton: 'positif' })
  })
  it('négative : moins typographique, rouge', () => {
    expect(lectureVariation(-10)).toEqual({ texte: '\u221210 graines', ton: 'negatif' })
    expect(lectureVariation(-1)).toEqual({ texte: '\u22121 graine', ton: 'negatif' })
  })
  it('zéro : gris, sans signe', () => {
    expect(lectureVariation(0)).toEqual({ texte: '0 graine', ton: 'nul' })
  })
  it('milliers à la française', () => {
    expect(lectureVariation(1500).texte).toBe('+1\u202f500 graines')
  })
})

describe('puces de filtre', () => {
  it('Tous, Entrées, Pertes, Dons, Ventes, Échanges, Ajustements', () => {
    expect(FILTRES_HISTORIQUE.map((f) => f.libelle)).toEqual(['Tous', 'Entrées', 'Pertes', 'Dons', 'Ventes', 'Échanges', 'Ajustements'])
  })
  const liste = [
    mouvement({ id: 'a', type: 'perte' }),
    mouvement({ id: 'b', type: 'don' }),
    mouvement({ id: 'c', type: 'ajustement', variation: 5 }),
    mouvement({ id: 'd', type: 'entree', variation: 100 }),
  ]
  it('Tous garde tout, y compris l\'entrée initiale', () => {
    expect(filtrerMouvements(liste, 'tous').map((m) => m.id)).toEqual(['a', 'b', 'c', 'd'])
  })
  it('un type ne garde que ce type', () => {
    expect(filtrerMouvements(liste, 'perte').map((m) => m.id)).toEqual(['a'])
    expect(filtrerMouvements(liste, 'ajustement').map((m) => m.id)).toEqual(['c'])
    expect(filtrerMouvements(liste, 'vente')).toEqual([])
    expect(filtrerMouvements(liste, 'entree').map((m) => m.id)).toEqual(['d'])
  })
})

describe('ligne de détail', () => {
  it('motif seul, notes seules, les deux, aucun', () => {
    expect(texteDetail(mouvement({ motif: 'Moisissure' }))).toBe('Moisissure')
    expect(texteDetail(mouvement({ notes: 'Sachet humide' }))).toBe('Sachet humide')
    expect(texteDetail(mouvement({ motif: 'Moisissure', notes: 'Sachet humide' }))).toBe('Moisissure \u00b7 Sachet humide')
    expect(texteDetail(mouvement())).toBeNull()
    expect(texteDetail(mouvement({ motif: '  ', notes: '' }))).toBeNull()
  })
})

describe('règle du dernier mouvement (celle de annulerMouvement)', () => {
  it('le dernier est le plus récemment CRÉÉ du lot, pas le plus récent par date', () => {
    const liste = [
      mouvement({ id: 'm1', date: '2026-03-12T00:00:00.000Z', createdAt: '2026-03-12T08:00:00.000Z' }),
      // saisi après, mais daté plus tôt : c'est lui le dernier
      mouvement({ id: 'm2', date: '2026-03-01T00:00:00.000Z', createdAt: '2026-03-13T08:00:00.000Z' }),
    ]
    expect([...derniersMouvementsParLot(liste)]).toEqual(['m2'])
  })
  it('à création égale, l\'identifiant le plus grand l\'emporte', () => {
    const liste = [mouvement({ id: 'a' }), mouvement({ id: 'b' })]
    expect([...derniersMouvementsParLot(liste)]).toEqual(['b'])
  })
  it('un dernier par lot', () => {
    const liste = [
      mouvement({ id: 'a', lotId: 'l1', createdAt: '2026-03-10T08:00:00.000Z' }),
      mouvement({ id: 'b', lotId: 'l1', createdAt: '2026-03-11T08:00:00.000Z' }),
      mouvement({ id: 'c', lotId: 'l2', createdAt: '2026-03-09T08:00:00.000Z' }),
    ]
    expect([...derniersMouvementsParLot(liste)].sort()).toEqual(['b', 'c'])
  })
  it('l\'entrée initiale n\'est jamais annulable : ignorée même si elle est la plus récente, un lot qui n\'a qu\'elle n\'a aucun dernier', () => {
    const liste = [
      mouvement({ id: 'perte', lotId: 'l1', createdAt: '2026-03-10T08:00:00.000Z' }),
      mouvement({ id: 'entree', lotId: 'l1', type: 'entree', variation: 100, createdAt: '2026-03-11T08:00:00.000Z' }),
      mouvement({ id: 'seule', lotId: 'l2', type: 'entree', variation: 10 }),
    ]
    expect([...derniersMouvementsParLot(liste)]).toEqual(['perte'])
  })
  it('liste vide : aucun', () => {
    expect(derniersMouvementsParLot([]).size).toBe(0)
  })
})

describe('libellé du lot d\'une ligne', () => {
  it('« Lot : #MR-22 », ou « Lot sans numéro » sans numéro', () => {
    expect(libelleLotMouvement(mouvement({ lot: { id: 'l1', numeroLot: 'MR-22', reference: null, variete: { id: 'v1', nom: 'Marmande' } } }))).toBe('Lot : #MR-22')
    expect(libelleLotMouvement(mouvement({ lot: { id: 'l1', numeroLot: null, reference: null, variete: { id: 'v1', nom: 'Marmande' } } }))).toBe('Lot sans numéro')
    expect(libelleLotMouvement(mouvement({ lot: { id: 'l1', numeroLot: '  ', reference: null, variete: { id: 'v1', nom: 'Marmande' } } }))).toBe('Lot sans numéro')
  })
})

describe('textes', () => {
  it('titre : variété et n° de lot, ou la variété seule', () => {
    expect(titreHistorique('Marmande', 'MR-22')).toBe('Historique : Marmande #MR-22')
    expect(titreHistorique('Marmande', null)).toBe('Historique : Marmande')
  })
  it('confirmation : une sortie rend les graines, un ajout positif les retire', () => {
    expect(messageConfirmationAnnulation(-10)).toBe('Le mouvement sera annulé et les 10 graines reviendront dans le lot.')
    expect(messageConfirmationAnnulation(-1)).toBe('Le mouvement sera annulé et la graine reviendra dans le lot.')
    expect(messageConfirmationAnnulation(35)).toBe('Le mouvement sera annulé et les 35 graines seront retirées du lot.')
    expect(messageConfirmationAnnulation(1)).toBe('Le mouvement sera annulé et la graine sera retirée du lot.')
    expect(messageConfirmationAnnulation(0)).toBe('Le mouvement sera annulé : le reste du lot ne change pas.')
  })
  it('succès : reste du lot', () => {
    expect(messageAnnulation(100)).toBe('Mouvement annulé. Reste du lot : 100 graines.')
    expect(messageAnnulation(1)).toBe('Mouvement annulé. Reste du lot : 1 graine.')
    expect(messageAnnulation(0)).toBe('Mouvement annulé. Reste du lot : 0 graine.')
  })
})

describe('lien de lecture', () => {
  it('un lot ou une variété, au plus de mouvements permis, encodés', () => {
    expect(lienMouvements({ lotId: 'a b' })).toBe('/api/semences/mouvements?lotId=a%20b&limite=500')
    expect(lienMouvements({ varieteId: 'v1' })).toBe('/api/semences/mouvements?varieteId=v1&limite=500')
  })
})

describe('cause dans la ligne de détail', () => {
  it('la cause en libellé vient avant la précision et les notes', () => {
    expect(texteDetail(mouvement({ cause: 'moisissure_humidite' }))).toBe('Moisissure ou humidité')
    expect(texteDetail(mouvement({ cause: 'moisissure_humidite', motif: 'Sachet humide', notes: 'Cave' }))).toBe(
      'Moisissure ou humidité \u00b7 Sachet humide \u00b7 Cave',
    )
    expect(texteDetail(mouvement({ cause: null, motif: 'Voisin' }))).toBe('Voisin')
  })
})

describe('filtre par cause', () => {
  const liste = [
    mouvement({ id: 'a', type: 'perte', cause: 'ravageur' }),
    mouvement({ id: 'b', type: 'perte', cause: 'perime' }),
    mouvement({ id: 'c', type: 'ajustement', cause: 'ravageur' }),
    mouvement({ id: 'd', type: 'don' }),
  ]
  it('une cause ne garde que les lignes de cette cause, tous types confondus', () => {
    expect(filtrerMouvements(liste, 'tous', 'ravageur').map((m) => m.id)).toEqual(['a', 'c'])
  })
  it('se combine avec le type', () => {
    expect(filtrerMouvements(liste, 'perte', 'ravageur').map((m) => m.id)).toEqual(['a'])
    expect(filtrerMouvements(liste, 'ajustement', 'perime')).toEqual([])
  })
  it('sans cause (vide ou absente) : aucun filtre de cause', () => {
    expect(filtrerMouvements(liste, 'tous', '').map((m) => m.id)).toEqual(['a', 'b', 'c', 'd'])
    expect(filtrerMouvements(liste, 'tous').map((m) => m.id)).toEqual(['a', 'b', 'c', 'd'])
  })
  it('liste déroulante : proposée pour Tous, Pertes et Ajustements seulement', () => {
    expect(causesDuFiltre('tous')?.map((c) => c.code)).toHaveLength(8)
    expect(causesDuFiltre('ajustement')?.map((c) => c.code)).toHaveLength(8)
    expect(causesDuFiltre('perte')?.map((c) => c.code)).toEqual(['moisissure_humidite', 'germination_ratee', 'ravageur', 'perime', 'seme_hors_gleba', 'autre'])
    for (const f of ['entree', 'don', 'vente', 'echange'] as const) expect(causesDuFiltre(f)).toBeNull()
    expect(LIBELLE_TOUTES_CAUSES).toBe('Toutes les causes')
  })
})

describe('mouvement détaché (lot supprimé)', () => {
  const detache = (patch: Partial<MouvementHistorique> = {}) => mouvement({ lotId: null, lot: null, lotNumero: 'MR-22', ...patch })
  it('« Lot supprimé #n° », ou « Lot supprimé » sans numéro', () => {
    expect(libelleLotMouvement(detache())).toBe('Lot supprimé #MR-22')
    expect(libelleLotMouvement(detache({ lotNumero: null }))).toBe('Lot supprimé')
    expect(libelleLotMouvement(detache({ lotNumero: '  ' }))).toBe('Lot supprimé')
  })
  it('lot de reprise supprimé : « Lot supprimé : Reprise », sans dièse', () => {
    expect(libelleLotMouvement(detache({ lotNumero: 'Reprise' }))).toBe('Lot supprimé : Reprise')
  })
  it('entrée initiale détachée : « Entrée initiale » et « Lot supprimé #n° », jamais annulable', () => {
    const entree = detache({ id: 'e1', type: 'entree', variation: 30, resteApres: 30 })
    expect(libelleType(entree.type)).toBe('Entrée initiale')
    expect(libelleLotMouvement(entree)).toBe('Lot supprimé #MR-22')
    expect(derniersMouvementsParLot([entree]).size).toBe(0)
  })
  it('jamais annulable : ignoré par la règle du dernier mouvement', () => {
    const liste = [
      detache({ id: 'orphelin', createdAt: '2026-03-12T08:00:00.000Z' }),
      mouvement({ id: 'vivant', createdAt: '2026-03-10T08:00:00.000Z' }),
    ]
    expect([...derniersMouvementsParLot(liste)]).toEqual(['vivant'])
    expect(derniersMouvementsParLot([detache()]).size).toBe(0)
  })
})
