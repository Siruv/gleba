/**
 * API d'un mouvement de stock de semences (journal, brique B).
 * DELETE /api/semences/mouvements/[id] - Annuler un mouvement : il est supprimé et sa variation
 *   est rendue au lot, seulement s'il est le dernier du lot (409 sinon). Le stock de la variété
 *   est resynchronisé dans la même transaction.
 *
 * Un mouvement d'un autre compte répond comme un mouvement inexistant (404), jamais 403.
 */

import { NextRequest, NextResponse } from 'next/server'
import { requireAuthApi } from '@/lib/auth-utils'
import { annulerMouvement } from '@/lib/semences/mouvements'

type RouteParams = { params: Promise<{ id: string }> }

export async function DELETE(_request: NextRequest, { params }: RouteParams) {
  const { session, error } = await requireAuthApi()
  if (error) return error

  try {
    const { id } = await params
    const resultat = await annulerMouvement(session.user.id, id)
    if (!resultat.ok) {
      return NextResponse.json({ error: resultat.error }, { status: resultat.status })
    }
    const { lot, stock } = resultat
    return NextResponse.json({
      success: true,
      data: {
        lot: { id: lot.id, varieteId: lot.varieteId, numeroLot: lot.numeroLot, quantiteInitiale: lot.quantiteInitiale, quantiteRestante: lot.quantiteRestante },
        stock,
      },
    })
  } catch (err) {
    console.error('DELETE /api/semences/mouvements/[id] error:', err)
    return NextResponse.json(
      { error: "Erreur lors de l'annulation du mouvement", details: 'Erreur interne du serveur' },
      { status: 500 },
    )
  }
}
