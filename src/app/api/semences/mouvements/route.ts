/**
 * API des mouvements de stock de semences (journal, brique B).
 * GET  /api/semences/mouvements - Historique (filtres : variété, lot, type, cause, du, au, limite ;
 *   la lecture d'une variété rend aussi les mouvements dont le lot a été supprimé, `lot` NULL)
 * POST /api/semences/mouvements - Sortie (perte, don, vente, échange : `quantite`) ou
 *   recomptage (`ajustement` : `nouvelleQuantite`). Une perte et un ajustement exigent une `cause`
 *   (codes de `causes.ts`), les autres types la refusent. La réponse porte le mouvement, le lot
 *   avec son reste et le nouveau total de la variété (`stock.stockNbGraines`).
 *   Une `cle` déjà connue rend le mouvement d'origine (200) sans rien écrire.
 *
 * Mêmes gardes que /api/semences/lots : `requireAuthApi` (session, écriture refusée en lecture
 * seule, module, abonnement), le middleware pose l'en-tête de mutation sur les méthodes d'écriture.
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuthApi } from '@/lib/auth-utils'
import { ajusterLot, enregistrerSortie, listerMouvements } from '@/lib/semences/mouvements'
import {
  creerMouvementSchema,
  filtresMouvementsSchema,
  premiereErreurMouvement,
} from '@/lib/validations/mouvementSemences'

export async function GET(request: NextRequest) {
  const { session, error } = await requireAuthApi()
  if (error) return error

  try {
    const { searchParams } = new URL(request.url)
    const brut: Record<string, string> = {}
    for (const cle of ['varieteId', 'lotId', 'type', 'cause', 'du', 'au', 'limite']) {
      const valeur = searchParams.get(cle)
      if (valeur) brut[cle] = valeur
    }
    const filtres = filtresMouvementsSchema.safeParse(brut)
    if (!filtres.success) {
      return NextResponse.json({ error: premiereErreurMouvement(filtres.error) }, { status: 400 })
    }
    const mouvements = await listerMouvements(session.user.id, filtres.data)
    return NextResponse.json({ data: mouvements })
  } catch (err) {
    console.error('GET /api/semences/mouvements error:', err)
    return NextResponse.json(
      { error: "Erreur lors de la récupération de l'historique", details: 'Erreur interne du serveur' },
      { status: 500 },
    )
  }
}

export async function POST(request: NextRequest) {
  const { session, error } = await requireAuthApi()
  if (error) return error

  let corps: unknown
  try {
    corps = await request.json()
  } catch {
    return NextResponse.json({ error: 'Corps de requête invalide.' }, { status: 400 })
  }

  try {
    const saisie = creerMouvementSchema.safeParse(corps)
    if (!saisie.success) {
      return NextResponse.json({ error: premiereErreurMouvement(saisie.error) }, { status: 400 })
    }
    const resultat =
      saisie.data.type === 'ajustement'
        ? await ajusterLot(session.user.id, saisie.data)
        : await enregistrerSortie(session.user.id, saisie.data)
    if (!resultat.ok) {
      return NextResponse.json({ error: resultat.error }, { status: resultat.status })
    }
    const { mouvement, lot, stock, dejaEnregistre } = resultat
    return NextResponse.json(
      {
        success: true,
        data: {
          mouvement,
          lot: { id: lot.id, varieteId: lot.varieteId, numeroLot: lot.numeroLot, quantiteInitiale: lot.quantiteInitiale, quantiteRestante: lot.quantiteRestante },
          stock,
          dejaEnregistre,
        },
      },
      { status: dejaEnregistre ? 200 : 201 },
    )
  } catch (err) {
    console.error('POST /api/semences/mouvements error:', err)
    return NextResponse.json(
      { error: "Erreur lors de l'enregistrement du mouvement", details: 'Erreur interne du serveur' },
      { status: 500 },
    )
  }
}
