/**
 * Ajuster le stock et sortir des graines (dialogues de la vue « Lots ») :
 * écart, signes, bornes, nom du bouton, date, corps du POST (contrôlé avec le
 * schéma du serveur) et clé d'idempotence générée une seule fois.
 */
import { describe, expect, it, vi } from 'vitest'
import { creerMouvementSchema } from '@/lib/validations/mouvementSemences'
import {
  calculerEcart,
  corpsAjustement,
  creerCle,
  etatAjustement,
  lectureEcart,
  lireDateMouvement,
  lireQuantite,
  messageAjustement,
  MOTIFS_AJUSTEMENT,
  titreLot,
} from '../mouvement-lot'

const aujourdhui = new Date(2026, 11, 20)
const moins = '\u2212'
const fin = '\u202f'

describe('quantité saisie', () => {
  it('entier de chiffres seulement, zéro compris', () => {
    expect(lireQuantite('0')).toBe(0)
    expect(lireQuantite('1200')).toBe(1200)
    expect(lireQuantite(' 45 ')).toBe(45)
  })
  it('vide, décimal, signe ou texte : illisible', () => {
    for (const s of ['', '  ', '1,5', '1.5', '-3', '+3', 'abc', '12 g', '1234567890']) expect(lireQuantite(s), s).toBeNull()
  })
})

describe('écart du recomptage', () => {
  it('nouvelle quantité moins le reste, signé', () => {
    expect(calculerEcart(100, '88')).toBe(-12)
    expect(calculerEcart(100, '105')).toBe(5)
    expect(calculerEcart(100, '100')).toBe(0)
    expect(calculerEcart(100, '0')).toBe(-100)
  })
  it('null tant que la saisie est vide ou illisible', () => {
    expect(calculerEcart(100, '')).toBeNull()
    expect(calculerEcart(100, 'x')).toBeNull()
  })
  it('texte et ton : moins typographique rouge, plus vert, zéro gris', () => {
    expect(lectureEcart(-12)).toEqual({ texte: `Écart : ${moins}12 graines`, ton: 'negatif' })
    expect(lectureEcart(5)).toEqual({ texte: 'Écart : +5 graines', ton: 'positif' })
    expect(lectureEcart(1)).toEqual({ texte: 'Écart : +1 graine', ton: 'positif' })
    expect(lectureEcart(-1)).toEqual({ texte: `Écart : ${moins}1 graine`, ton: 'negatif' })
    expect(lectureEcart(0)).toEqual({ texte: 'Aucun écart', ton: 'nul' })
    expect(lectureEcart(-1200).texte).toBe(`Écart : ${moins}1${fin}200 graines`)
  })
  it('rien à lire avant saisie', () => {
    expect(lectureEcart(null)).toBeNull()
  })
})

describe("état du dialogue d'ajustement", () => {
  it('attente avant saisie (aucun message), aucun écart à zéro, prêt sinon', () => {
    expect(etatAjustement(100, '')).toBe('attente')
    expect(etatAjustement(100, '100')).toBe('aucun_ecart')
    expect(etatAjustement(100, '99')).toBe('pret')
    expect(etatAjustement(100, '101')).toBe('pret')
    expect(etatAjustement(100, '0')).toBe('pret')
    expect(etatAjustement(0, '0')).toBe('aucun_ecart')
    expect(etatAjustement(0, '30')).toBe('pret')
  })
})

describe('motifs du recomptage', () => {
  it('cinq motifs, Recomptage en premier', () => {
    expect(MOTIFS_AJUSTEMENT.map((m) => m.libelle)).toEqual([
      'Recomptage',
      'Perte ou moisissure',
      'Germination ratée',
      'Erreur de saisie',
      'Autre',
    ])
  })
})

describe('date du mouvement', () => {
  it('JJ/MM/AAAA en AAAA-MM-JJ, aujourd’hui accepté', () => {
    expect(lireDateMouvement('20/12/2026', aujourdhui)).toEqual({ ok: true, iso: '2026-12-20' })
    expect(lireDateMouvement('01/03/2026', aujourdhui)).toEqual({ ok: true, iso: '2026-03-01' })
  })
  it('illisible ou dans le futur : refusée avec un message', () => {
    expect(lireDateMouvement('31/02/2026', aujourdhui)).toEqual({ ok: false, erreur: 'Indiquez une date valide (JJ/MM/AAAA).' })
    expect(lireDateMouvement('21/12/2026', aujourdhui)).toEqual({ ok: false, erreur: 'La date ne peut pas être dans le futur.' })
  })
})

describe('corps du POST', () => {
  it('ajustement : type, lot, nouvelle quantité, date, motif, précision en notes, clé', () => {
    const corps = corpsAjustement({
      lotId: 'l1',
      nouvelleQuantite: 88,
      date: '2026-12-20',
      motif: 'perte_moisissure',
      precision: '  Sachet humide ',
      cle: 'c-1',
    })
    expect(corps).toEqual({
      type: 'ajustement',
      lotId: 'l1',
      nouvelleQuantite: 88,
      date: '2026-12-20',
      motif: 'Perte ou moisissure',
      notes: 'Sachet humide',
      cle: 'c-1',
    })
    expect(creerMouvementSchema.safeParse(corps).success).toBe(true)
  })
  it('ajustement sans précision : pas de notes', () => {
    const corps = corpsAjustement({ lotId: 'l1', nouvelleQuantite: 0, date: '2026-12-20', motif: 'recomptage', precision: ' ', cle: 'c' })
    expect(corps.notes).toBeUndefined()
    expect(corps.motif).toBe('Recomptage')
    expect(creerMouvementSchema.safeParse(corps).success).toBe(true)
  })
})

describe('messages de succès', () => {
  it('ajustement', () => {
    expect(messageAjustement('Marmande', 88, 1288)).toBe(`Stock ajusté : 88 graines dans ce lot. Total de Marmande : 1${fin}288 graines.`)
    expect(messageAjustement('Marmande', 1, 1)).toBe('Stock ajusté : 1 graine dans ce lot. Total de Marmande : 1 graine.')
  })
  it('total inconnu : phrase sans le total', () => {
    expect(messageAjustement('Marmande', 88, null)).toBe('Stock ajusté : 88 graines dans ce lot.')
  })
})

describe('titre', () => {
  it('variété et n° de lot ; sans n° : la variété seule', () => {
    expect(titreLot('Ajuster le stock', 'Marmande', 'MR-22')).toBe('Ajuster le stock : Marmande #MR-22')
    expect(titreLot('Ajuster le stock', 'Marmande', null)).toBe('Ajuster le stock : Marmande')
  })
})

describe("clé d'idempotence", () => {
  it('une génération par appel, valeur rendue telle quelle', () => {
    const generateur = vi.fn(() => 'uuid-1')
    expect(creerCle(generateur)).toBe('uuid-1')
    expect(generateur).toHaveBeenCalledTimes(1)
  })
  it('par défaut : crypto.randomUUID', () => {
    expect(creerCle()).toMatch(/^[0-9a-f-]{36}$/)
  })
})

