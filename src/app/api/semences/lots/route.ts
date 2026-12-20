/**
 * API des lots de semences (journal, brique A).
 * GET  /api/semences/lots - Lots de l'utilisateur (filtres : variété, fournisseur, espèce, recherche ;
 *   `epuises=1` inclut les lots à zéro, masqués par défaut : `epuisesMasques` en donne le nombre)
 * POST /api/semences/lots - Création groupée (en-tête commun + une ligne par paquet), tout ou rien ;
 *   la réponse porte `lots`, `reprises` (lots de reprise du nombre déjà saisi) et `stocks`
 *
 * Même mécanique d'accès que /api/stocks : `requireAuthApi` (session, écriture
 * interdite en lecture seule, module, abonnement) ; la table
 * `modules-chemins` range `semences` parmi les surfaces transversales, comme `stocks`.
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuthApi } from '@/lib/auth-utils'
import { creerLots, listerLots } from '@/lib/semences/journal'
import {
  creerLotsSchema,
  filtresLotsSchema,
  premiereErreurLot,
} from '@/lib/validations/lotSemences'

export async function GET(request: NextRequest) {
  const { session, error } = await requireAuthApi()
  if (error) return error

  try {
    const { searchParams } = new URL(request.url)
    const brut: Record<string, string> = {}
    for (const cle of ['varieteId', 'fournisseurId', 'especeId', 'recherche', 'epuises']) {
      const valeur = searchParams.get(cle)
      if (valeur) brut[cle] = valeur
    }
    const filtres = filtresLotsSchema.safeParse(brut)
    if (!filtres.success) {
      return NextResponse.json({ error: premiereErreurLot(filtres.error) }, { status: 400 })
    }
    const { lots, epuisesMasques } = await listerLots(session.user.id, filtres.data)
    return NextResponse.json({ data: lots, epuisesMasques })
  } catch (err) {
    console.error('GET /api/semences/lots error:', err)
    return NextResponse.json(
      { error: 'Erreur lors de la récupération des lots', details: 'Erreur interne du serveur' },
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
    const saisie = creerLotsSchema.safeParse(corps)
    if (!saisie.success) {
      return NextResponse.json({ error: premiereErreurLot(saisie.error) }, { status: 400 })
    }
    const { lignes, ...entete } = saisie.data
    const resultat = await creerLots(session.user.id, entete, lignes)
    if (!resultat.ok) {
      return NextResponse.json({ error: resultat.error }, { status: resultat.status })
    }
    return NextResponse.json(
      { success: true, data: { lots: resultat.lots, reprises: resultat.reprises, stocks: resultat.stocks } },
      { status: 201 },
    )
  } catch (err) {
    console.error('POST /api/semences/lots error:', err)
    return NextResponse.json(
      { error: 'Erreur lors de la création des lots', details: 'Erreur interne du serveur' },
      { status: 500 },
    )
  }
}
