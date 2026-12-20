/**
 * API d'un lot de semences (journal, brique A).
 * GET    /api/semences/lots/[id] - Lire un lot
 * PATCH  /api/semences/lots/[id] - Modifier les métadonnées (jamais la quantité)
 * DELETE /api/semences/lots/[id] - Supprimer le lot (le stock de la variété est resynchronisé) ;
 *   `?avecHistorique=1` efface aussi les mouvements d'un lot épuisé (`mouvementsEfface` en donne le nombre)
 *
 * Un lot d'un autre compte répond comme un lot inexistant (404), jamais 403.
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuthApi } from '@/lib/auth-utils'
import { lireLot, modifierLot, supprimerLot } from '@/lib/semences/journal'
import { modifierLotSchema, premiereErreurLot, suppressionLotSchema } from '@/lib/validations/lotSemences'

type RouteParams = { params: Promise<{ id: string }> }

const NON_TROUVE = { error: 'Lot introuvable.' }

export async function GET(_request: NextRequest, { params }: RouteParams) {
  const { session, error } = await requireAuthApi()
  if (error) return error

  try {
    const { id } = await params
    const lot = await lireLot(session.user.id, id)
    if (!lot) return NextResponse.json(NON_TROUVE, { status: 404 })
    return NextResponse.json({ data: lot })
  } catch (err) {
    console.error('GET /api/semences/lots/[id] error:', err)
    return NextResponse.json(
      { error: 'Erreur lors de la lecture du lot', details: 'Erreur interne du serveur' },
      { status: 500 },
    )
  }
}

export async function PATCH(request: NextRequest, { params }: RouteParams) {
  const { session, error } = await requireAuthApi()
  if (error) return error

  let corps: unknown
  try {
    corps = await request.json()
  } catch {
    return NextResponse.json({ error: 'Corps de requête invalide.' }, { status: 400 })
  }

  try {
    const { id } = await params
    const saisie = modifierLotSchema.safeParse(corps)
    if (!saisie.success) {
      return NextResponse.json({ error: premiereErreurLot(saisie.error) }, { status: 400 })
    }
    // Les champs de quantité ne sont là que pour être refusés par le schéma.
    // eslint-disable-next-line @typescript-eslint/no-unused-vars -- quantités jamais transmises au service
    const { quantite, quantiteInitiale, quantiteRestante, ...modif } = saisie.data
    const resultat = await modifierLot(session.user.id, id, modif)
    if (!resultat.ok) {
      return NextResponse.json({ error: resultat.error }, { status: resultat.status })
    }
    return NextResponse.json({ success: true, data: resultat.lot })
  } catch (err) {
    console.error('PATCH /api/semences/lots/[id] error:', err)
    return NextResponse.json(
      { error: 'Erreur lors de la modification du lot', details: 'Erreur interne du serveur' },
      { status: 500 },
    )
  }
}

export async function DELETE(request: NextRequest, { params }: RouteParams) {
  const { session, error } = await requireAuthApi()
  if (error) return error

  try {
    const { id } = await params
    const brut: Record<string, string> = {}
    const avecHistorique = new URL(request.url).searchParams.get('avecHistorique')
    if (avecHistorique) brut.avecHistorique = avecHistorique
    const options = suppressionLotSchema.safeParse(brut)
    if (!options.success) {
      return NextResponse.json({ error: premiereErreurLot(options.error) }, { status: 400 })
    }
    const resultat = await supprimerLot(session.user.id, id, { avecHistorique: options.data.avecHistorique ?? false })
    if (!resultat.ok) {
      return NextResponse.json({ error: resultat.error }, { status: resultat.status })
    }
    return NextResponse.json({ success: true, data: { stock: resultat.stock, mouvementsEfface: resultat.mouvementsEfface } })
  } catch (err) {
    console.error('DELETE /api/semences/lots/[id] error:', err)
    return NextResponse.json(
      { error: 'Erreur lors de la suppression du lot', details: 'Erreur interne du serveur' },
      { status: 500 },
    )
  }
}
