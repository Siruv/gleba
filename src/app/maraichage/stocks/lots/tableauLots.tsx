"use client"

/**
 * Tableau aéré des lots de semences. Le reste se lit d'un coup d'œil : nombre
 * de graines en gras, unité en gris, équivalent en grammes en dessous quand les
 * graines par gramme de la variété sont connues. La date limite porte une
 * pastille « Bientôt » ou « Dépassée » (le texte dit l'état, la couleur
 * l'appuie). Un seul menu « ⋯ » par ligne : Modifier, Ajuster le stock, Sortir des graines, Historique, Supprimer.
 */

import { Fragment } from "react"
import { History, MoreHorizontal, Package, Pencil, Scale, Trash2, type LucideIcon } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  formaterDateLot,
  formaterReste,
  LIBELLES_STATUT_LIMITE,
  libelleNumeroLot,
  estLotEpuise,
  libelleOrigine,
  resteEnGrammes,
  statutDateLimite,
  type LotListe,
  type StatutDateLimite,
} from "@/lib/semences/liste-lots"
import { entreesActionsLot, type ActionLot } from "@/lib/semences/mouvement-lot"

const COULEURS_STATUT: Record<StatutDateLimite, string> = {
  bientot: "border-amber-300 bg-amber-50 text-amber-800",
  depassee: "border-red-300 bg-red-50 text-red-800",
}

const ICONES_ACTION: Record<ActionLot, LucideIcon> = {
  modifier: Pencil,
  ajuster: Scale,
  sortir: Package,
  historique: History,
  supprimer: Trash2,
}

interface PropsTableauLots {
  lots: readonly LotListe[]
  nomEspece: (especeId: string) => string
  /** Jour de référence des pastilles de date limite (injectable pour les tests). */
  aujourdhui?: Date
  onModifier: (lot: LotListe) => void
  onAjuster: (lot: LotListe) => void
  onSortir: (lot: LotListe) => void
  onHistorique: (lot: LotListe) => void
  onSupprimer: (lot: LotListe) => void
}

const cellule = "py-4 align-top"

export function TableauLots({ lots, nomEspece, aujourdhui = new Date(), onModifier, onAjuster, onSortir, onHistorique, onSupprimer }: PropsTableauLots) {
  return (
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>Variété</TableHead>
          <TableHead>Fournisseur</TableHead>
          <TableHead>N° de lot</TableHead>
          <TableHead>Date d&apos;entrée</TableHead>
          <TableHead>Reste</TableHead>
          <TableHead>Date limite</TableHead>
          <TableHead>Origine</TableHead>
          <TableHead>Bio</TableHead>
          <TableHead>Non traité</TableHead>
          <TableHead className="w-12">
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {lots.map((lot) => {
          const actions: Record<ActionLot, (lot: LotListe) => void> = {
            modifier: onModifier,
            ajuster: onAjuster,
            sortir: onSortir,
            historique: onHistorique,
            supprimer: onSupprimer,
          }
          const nomVariete = lot.variete.nom ?? lot.variete.id
          const numero = libelleNumeroLot(lot.numeroLot)
          const reste = formaterReste(lot.quantiteRestante)
          const grammes = resteEnGrammes(lot.quantiteRestante, lot.variete.nbGrainesG)
          const statut = statutDateLimite(lot.dateLimite, aujourdhui)
          return (
            <TableRow key={lot.id}>
              <TableCell className={cellule}>
                <p className="font-medium">{nomVariete}</p>
                <p className="text-xs text-muted-foreground">{nomEspece(lot.variete.especeId)}</p>
              </TableCell>
              <TableCell className={cellule}>{lot.fournisseurId || "-"}</TableCell>
              <TableCell className={cellule}>{numero}</TableCell>
              <TableCell className={cellule}>{formaterDateLot(lot.dateEntree)}</TableCell>
              <TableCell className={cellule}>
                <p className="flex flex-wrap items-center gap-2">
                  <span>
                    <span className="font-semibold">{reste.nombre}</span>
                    <span className="text-muted-foreground"> {reste.unite}</span>
                  </span>
                  {estLotEpuise(lot) && <Badge variant="secondary">Épuisé</Badge>}
                </p>
                {grammes && <p className="text-xs text-muted-foreground">{grammes}</p>}
              </TableCell>
              <TableCell className={cellule}>
                <div className="flex flex-wrap items-center gap-2">
                  <span>{formaterDateLot(lot.dateLimite)}</span>
                  {statut && (
                    <Badge variant="outline" className={COULEURS_STATUT[statut]}>
                      {LIBELLES_STATUT_LIMITE[statut]}
                    </Badge>
                  )}
                </div>
              </TableCell>
              <TableCell className={cellule}>
                <Badge variant={lot.origine === "reprise" ? "secondary" : "outline"}>{libelleOrigine(lot.origine)}</Badge>
              </TableCell>
              <TableCell className={cellule}>
                {lot.bio ? <Badge variant="outline" className="border-green-300 bg-green-50 text-green-800">Bio</Badge> : "-"}
              </TableCell>
              <TableCell className={cellule}>
                {lot.nonTraite ? <Badge variant="outline" className="border-sky-300 bg-sky-50 text-sky-800">Non traité</Badge> : "-"}
              </TableCell>
              <TableCell className={`${cellule} text-right`}>
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-11 w-11 sm:h-9 sm:w-9"
                      aria-label={`Actions du lot ${nomVariete}${lot.numeroLot?.trim() ? ` ${numero}` : ""}`}
                    >
                      <MoreHorizontal className="h-4 w-4" aria-hidden="true" />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {entreesActionsLot(lot).map((entree) => {
                      const Icone = ICONES_ACTION[entree.action]
                      return (
                        <Fragment key={entree.action}>
                          {entree.action === "supprimer" && <DropdownMenuSeparator />}
                          <DropdownMenuItem
                            className={`min-h-11 sm:min-h-0${entree.action === "supprimer" ? " text-destructive focus:text-destructive" : ""}`}
                            disabled={entree.desactive}
                            onSelect={() => actions[entree.action](lot)}
                          >
                            <Icone className="mr-2 h-4 w-4" aria-hidden="true" />
                            <span>
                              {entree.libelle}
                              {entree.aide && <span className="block text-xs text-muted-foreground">{entree.aide}</span>}
                            </span>
                          </DropdownMenuItem>
                        </Fragment>
                      )
                    })}
                  </DropdownMenuContent>
                </DropdownMenu>
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}
