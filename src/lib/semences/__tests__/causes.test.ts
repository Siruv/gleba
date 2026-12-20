/**
 * Causes structurées des ajustements et des pertes (journal de semences) :
 * codes fixes, libellés français, liste des pertes, règle « quelle cause pour
 * quel type » partagée par le serveur et les écrans.
 */
import { describe, expect, it } from 'vitest'
import {
  CAUSES_MOUVEMENT,
  CAUSES_PERTE,
  CODES_CAUSE,
  MESSAGE_CAUSE_INTERDITE,
  MESSAGE_CAUSE_REQUISE,
  estCauseValide,
  libelleCause,
  verifierCause,
} from '../causes'

describe('liste des causes', () => {
  it('les huit codes fixes, dans l\'ordre, avec leur libellé', () => {
    expect(CAUSES_MOUVEMENT.map((c) => [c.code, c.libelle])).toEqual([
      ['recomptage', 'Recomptage'],
      ['moisissure_humidite', 'Moisissure ou humidité'],
      ['germination_ratee', 'Germination ratée'],
      ['ravageur', 'Ravageur (souris, insectes)'],
      ['perime', 'Périmé (viabilité dépassée)'],
      ['seme_hors_gleba', 'Semé sans passer par Gleba'],
      ['erreur_saisie', 'Erreur de saisie'],
      ['autre', 'Autre'],
    ])
    expect(CODES_CAUSE).toHaveLength(8)
  })
  it('une perte n\'offre ni Recomptage ni Erreur de saisie', () => {
    expect(CAUSES_PERTE.map((c) => c.code)).toEqual([
      'moisissure_humidite',
      'germination_ratee',
      'ravageur',
      'perime',
      'seme_hors_gleba',
      'autre',
    ])
  })
  it('libellé : connu en français, inconnu rendu tel quel, vide pour null', () => {
    expect(libelleCause('moisissure_humidite')).toBe('Moisissure ou humidité')
    expect(libelleCause('inconnue')).toBe('inconnue')
    expect(libelleCause(null)).toBeNull()
  })
  it('estCauseValide ne reconnaît que les codes', () => {
    expect(estCauseValide('perime')).toBe(true)
    expect(estCauseValide('Périmé')).toBe(false)
    expect(estCauseValide(undefined)).toBe(false)
  })
})

describe('verifierCause', () => {
  it('ajustement et perte exigent une cause valide', () => {
    for (const type of ['ajustement', 'perte']) {
      expect(verifierCause(type, undefined)).toBe(MESSAGE_CAUSE_REQUISE)
      expect(verifierCause(type, null)).toBe(MESSAGE_CAUSE_REQUISE)
      expect(verifierCause(type, 'n_importe_quoi')).toBe(MESSAGE_CAUSE_REQUISE)
      expect(verifierCause(type, 'autre')).toBeNull()
    }
  })
  it('le message de cause requise liste les causes', () => {
    expect(MESSAGE_CAUSE_REQUISE).toBe(
      'Choisissez la cause : recomptage, moisissure, germination ratée, ravageur, périmé, semé sans passer par Gleba, erreur de saisie ou autre.',
    )
  })
  it('don, vente et échange refusent une cause, même valide', () => {
    for (const type of ['don', 'vente', 'echange']) {
      expect(verifierCause(type, 'autre')).toBe(MESSAGE_CAUSE_INTERDITE)
      expect(verifierCause(type, undefined)).toBeNull()
      expect(verifierCause(type, null)).toBeNull()
    }
  })
})
