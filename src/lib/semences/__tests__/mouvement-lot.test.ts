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
  corpsSortie,
  creerCle,
  entreesActionsLot,
  etatAjustement,
  etatSortie,
  lectureEcart,
  libelleBoutonSortie,
  lireDateMouvement,
  lireQuantite,
  messageAjustement,
  messageSortie,
  CAUSE_PAR_DEFAUT_AJUSTEMENT,
  CAUSE_PAR_DEFAUT_PERTE,
  titreLot,
  TYPES_SORTIE_LOT,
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

describe('état du dialogue de sortie', () => {
  it('quantité > 0 et au plus le reste', () => {
    expect(etatSortie(50, '')).toBe('attente')
    expect(etatSortie(50, '0')).toBe('attente')
    expect(etatSortie(50, '1')).toBe('pret')
    expect(etatSortie(50, '50')).toBe('pret')
    expect(etatSortie(50, '51')).toBe('trop')
  })
})

describe('types de sortie et bouton', () => {
  it('quatre types dans l’ordre demandé', () => {
    expect(TYPES_SORTIE_LOT.map((t) => t.valeur)).toEqual(['perte', 'don', 'vente', 'echange'])
    expect(TYPES_SORTIE_LOT.map((t) => t.libelle)).toEqual(['Perte', 'Don', 'Vente', 'Échange'])
  })
  it('le bouton se nomme selon le type', () => {
    expect(libelleBoutonSortie('perte')).toBe('Enregistrer la perte')
    expect(libelleBoutonSortie('don')).toBe('Enregistrer le don')
    expect(libelleBoutonSortie('vente')).toBe('Enregistrer la vente')
    expect(libelleBoutonSortie('echange')).toBe("Enregistrer l'échange")
  })
})

describe('cause par défaut', () => {
  it('Recomptage pour un ajustement, Moisissure ou humidité pour une perte', () => {
    expect(CAUSE_PAR_DEFAUT_AJUSTEMENT).toBe('recomptage')
    expect(CAUSE_PAR_DEFAUT_PERTE).toBe('moisissure_humidite')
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
  it('ajustement : type, lot, nouvelle quantité, date, cause en code, précision dans motif, clé', () => {
    const corps = corpsAjustement({
      lotId: 'l1',
      nouvelleQuantite: 88,
      date: '2026-12-20',
      cause: 'moisissure_humidite',
      precision: '  Sachet humide ',
      cle: 'c-1',
    })
    expect(corps).toEqual({
      type: 'ajustement',
      lotId: 'l1',
      nouvelleQuantite: 88,
      date: '2026-12-20',
      cause: 'moisissure_humidite',
      motif: 'Sachet humide',
      cle: 'c-1',
    })
    expect(creerMouvementSchema.safeParse(corps).success).toBe(true)
  })
  it('ajustement sans précision : pas de motif, la cause suffit', () => {
    const corps = corpsAjustement({ lotId: 'l1', nouvelleQuantite: 0, date: '2026-12-20', cause: 'recomptage', precision: ' ', cle: 'c' })
    expect(corps.motif).toBeUndefined()
    expect(corps.cause).toBe('recomptage')
    expect(creerMouvementSchema.safeParse(corps).success).toBe(true)
  })
  it('sortie don : motif libre facultatif, jamais de cause (le serveur la refuse)', () => {
    const corps = corpsSortie({ lotId: 'l1', type: 'don', quantite: 20, date: '2026-12-20', cause: 'autre', motif: ' Voisin ', cle: 'c-2' })
    expect(corps).toEqual({ type: 'don', lotId: 'l1', quantite: 20, date: '2026-12-20', motif: 'Voisin', cle: 'c-2' })
    expect(creerMouvementSchema.safeParse(corps).success).toBe(true)
  })
  it('sortie perte : la cause part avec le corps, la précision est facultative', () => {
    const corps = corpsSortie({ lotId: 'l1', type: 'perte', quantite: 1, date: '2026-12-20', cause: 'ravageur', motif: '', cle: 'c' })
    expect(corps).toEqual({ type: 'perte', lotId: 'l1', quantite: 1, date: '2026-12-20', cause: 'ravageur', cle: 'c' })
    expect(creerMouvementSchema.safeParse(corps).success).toBe(true)
  })
  it('vente et échange : jamais de cause dans le corps, et le schéma du serveur accepte', () => {
    for (const type of ['vente', 'echange'] as const) {
      const corps = corpsSortie({ lotId: 'l1', type, quantite: 2, date: '2026-12-20', cause: 'autre', motif: '', cle: 'c' })
      expect(corps).not.toHaveProperty('cause')
      expect(creerMouvementSchema.safeParse(corps).success).toBe(true)
    }
  })
})

describe('création d\'un mouvement par l\'API', () => {
  it('le type « entree » est refusé : seule la création d\'un lot l\'écrit', () => {
    const r = creerMouvementSchema.safeParse({ type: 'entree', lotId: 'l1', quantite: 10, cle: 'c' })
    expect(r.success).toBe(false)
    const r2 = creerMouvementSchema.safeParse({ type: 'entree', lotId: 'l1', nouvelleQuantite: 10 })
    expect(r2.success).toBe(false)
  })
})

describe('messages de succès', () => {
  it('ajustement', () => {
    expect(messageAjustement('Marmande', 88, 1288)).toBe(`Stock ajusté : 88 graines dans ce lot. Total de Marmande : 1${fin}288 graines.`)
    expect(messageAjustement('Marmande', 1, 1)).toBe('Stock ajusté : 1 graine dans ce lot. Total de Marmande : 1 graine.')
  })
  it('sortie', () => {
    expect(messageSortie('Marmande', 30, 130)).toBe('Sortie enregistrée : il reste 30 graines dans ce lot. Total de Marmande : 130 graines.')
  })
  it('sortie qui vide le lot', () => {
    expect(messageSortie('Marmande', 0, 100)).toBe('Sortie enregistrée : ce lot est vide. Total de Marmande : 100 graines.')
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

describe('entrées du menu « Actions du lot »', () => {
  it('ordre : Modifier, Ajuster le stock, Sortir des graines, Historique, Supprimer', () => {
    const entrees = entreesActionsLot({ quantiteRestante: 100 })
    expect(entrees.map((e) => e.libelle)).toEqual(['Modifier', 'Ajuster le stock', 'Sortir des graines', 'Historique', 'Supprimer'])
    expect(entrees.map((e) => e.action)).toEqual(['modifier', 'ajuster', 'sortir', 'historique', 'supprimer'])
    expect(entrees.every((e) => !e.desactive && !e.aide)).toBe(true)
  })
  it('lot vide : Ajuster reste ouvert (pour recompter), Sortir est grisé avec son texte', () => {
    const entrees = entreesActionsLot({ quantiteRestante: 0 })
    expect(entrees.find((e) => e.action === 'ajuster')?.desactive).toBeFalsy()
    expect(entrees.find((e) => e.action === 'sortir')).toMatchObject({ desactive: true, aide: 'Ce lot est vide.' })
    expect(entrees.find((e) => e.action === 'historique')?.desactive).toBeFalsy()
    expect(entrees.find((e) => e.action === 'supprimer')?.desactive).toBeFalsy()
  })
})
