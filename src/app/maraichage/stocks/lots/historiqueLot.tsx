"use client"

/**
 * Dialogue « Historique » d'un lot, ou de tous les lots d'une variété (colonne
 * « Lot » en plus). Une seule lecture (`GET /api/semences/mouvements`), du plus
 * récent au plus ancien, filtrée par type puis par cause côté client (liste déroulante
 * visible pour Tous, Pertes et Ajustements). « Annuler ce mouvement »
 * n'est proposé que sur le dernier mouvement créé de chaque lot (règle de
 * `annulerMouvement`, jugée en dernier par le serveur) et passe par une
 * confirmation en texte ; un mouvement dont le lot a été supprimé n'est jamais annulable. Les puces de filtre défilent horizontalement sur mobile
 * et passent à la ligne dès `sm` (aucune ne dépasse du dialogue). L'erreur du serveur est affichée telle quelle.
 */

import * as React from "react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { SelectNatif } from "@/components/ui/select-natif"
import {
  causesDuFiltre,
  dateMouvement,
  derniersMouvementsParLot,
  FILTRES_HISTORIQUE,
  filtrerMouvements,
  lectureVariation,
  LIBELLE_TOUTES_CAUSES,
  libelleLotMouvement,
  libelleType,
  messageAnnulation,
  messageConfirmationAnnulation,
  texteDetail,
  titreHistorique,
  type FiltreHistorique,
  type MouvementHistorique,
  type TonVariation,
} from "@/lib/semences/historique"
import { formaterReste } from "@/lib/semences/liste-lots"
import { annulerMouvementApi, chargerMouvements, ERREUR_CHARGEMENT_HISTORIQUE } from "./chargementHistorique"

const COULEURS_VARIATION: Record<TonVariation, string> = {
  positif: "text-green-700",
  negatif: "text-red-700",
  nul: "text-muted-foreground",
}

/** Ce que le dialogue montre : un lot, ou toute une variété. */
export type CibleHistorique =
  | { genre: "lot"; lotId: string; nomVariete: string; numeroLot: string | null }
  | { genre: "variete"; varieteId: string; nomVariete: string }

interface PropsContenu {
  /** Liste COMPLÈTE, du plus récent au plus ancien (le filtre s'applique ici). */
  mouvements: readonly MouvementHistorique[]
  filtre: FiltreHistorique
  /** Code de la cause filtrée ; `""` : toutes les causes. */
  cause: string
  /** Mode variété : chaque ligne nomme son lot. */
  avecLot: boolean
  /** Identifiants annulables, calculés sur la liste complète. */
  derniers: ReadonlySet<string>
  /** Mouvement dont la confirmation est ouverte. */
  aConfirmer: string | null
  envoiEnCours: boolean
  erreur: string | null
  succes: string | null
  onFiltre: (filtre: FiltreHistorique) => void
  onCause: (cause: string) => void
  onDemander: (id: string) => void
  onRefuser: () => void
  onConfirmer: (mouvement: MouvementHistorique) => void
}

export const AIDE_FILTRE_AJUSTEMENTS = "Un ajustement corrige le stock après un recomptage, une perte ou une erreur de saisie."

function Puces({ filtre, onFiltre }: Pick<PropsContenu, "filtre" | "onFiltre">) {
  return (
    <div role="group" aria-label="Filtrer par type" className="-mx-1 flex gap-2 overflow-x-auto px-1 pb-1 sm:flex-wrap sm:overflow-visible">
      {FILTRES_HISTORIQUE.map((f) => (
        <button
          key={f.valeur}
          type="button"
          aria-pressed={filtre === f.valeur}
          onClick={() => onFiltre(f.valeur)}
          className={`h-11 shrink-0 whitespace-nowrap rounded-full border px-4 text-sm sm:h-9 ${
            filtre === f.valeur ? "border-primary bg-primary/10 font-medium text-foreground" : "border-input text-muted-foreground hover:text-foreground"
          }`}
        >
          {f.libelle}
        </button>
      ))}
    </div>
  )
}

function ListeCauses({ filtre, cause, onCause }: Pick<PropsContenu, "filtre" | "cause" | "onCause">) {
  const causes = causesDuFiltre(filtre)
  if (!causes) return null
  return (
    <SelectNatif aria-label="Filtrer par cause" className="h-11 sm:h-9" value={cause} onChange={(e) => onCause(e.target.value)}>
      <option value="">{LIBELLE_TOUTES_CAUSES}</option>
      {causes.map((c) => (
        <option key={c.code} value={c.code}>
          {c.libelle}
        </option>
      ))}
    </SelectNatif>
  )
}

/** Contenu du dialogue, sans état ni appel : rendu identique côté serveur (tests). */
export function ContenuHistorique(props: PropsContenu) {
  const { mouvements, filtre, cause, avecLot, derniers, aConfirmer, envoiEnCours, erreur, succes } = props
  const affiches = filtrerMouvements(mouvements, filtre, cause)
  return (
    <div className="space-y-4">
      {mouvements.length === 0 ? (
        <p className="py-6 text-center text-sm text-muted-foreground">
          {avecLot ? "Aucun mouvement pour cette variété." : "Aucun mouvement pour ce lot."}
        </p>
      ) : (
        <>
          {filtre === "ajustement" && <p className="text-sm text-muted-foreground">{AIDE_FILTRE_AJUSTEMENTS}</p>}
          <Puces filtre={filtre} onFiltre={props.onFiltre} />
          <ListeCauses filtre={filtre} cause={cause} onCause={props.onCause} />
          {affiches.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {cause ? "Aucun mouvement pour cette cause." : "Aucun mouvement de ce type."}
            </p>
          ) : (
            <ul className="divide-y rounded-md border">
              {affiches.map((m) => {
                const variation = lectureVariation(m.variation)
                const detail = texteDetail(m)
                const reste = formaterReste(m.resteApres).nombre
                return (
                  <li key={m.id} className="space-y-1 p-3 text-sm">
                    <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
                      <p className="flex flex-wrap items-baseline gap-x-2">
                        <span className="text-muted-foreground">{dateMouvement(m)}</span>
                        <span className="font-medium">{libelleType(m.type)}</span>
                      </p>
                      <p className="flex flex-wrap items-baseline gap-x-3">
                        <span className={`font-semibold ${COULEURS_VARIATION[variation.ton]}`}>{variation.texte}</span>
                        <span className="text-muted-foreground">Reste : {reste}</span>
                      </p>
                    </div>
                    {avecLot && <p className="text-xs text-muted-foreground">{libelleLotMouvement(m)}</p>}
                    {detail && <p className="break-words text-xs text-muted-foreground">{detail}</p>}
                    {derniers.has(m.id) && aConfirmer !== m.id && (
                      <Button type="button" variant="outline" size="sm" className="h-11 sm:h-9" onClick={() => props.onDemander(m.id)} disabled={envoiEnCours}>
                        Annuler ce mouvement
                      </Button>
                    )}
                    {aConfirmer === m.id && (
                      <div className="space-y-2 rounded-md border bg-muted/40 p-3">
                        <p>{messageConfirmationAnnulation(m.variation)}</p>
                        <div className="flex flex-wrap gap-2">
                          <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={props.onRefuser} disabled={envoiEnCours}>
                            Garder le mouvement
                          </Button>
                          <Button type="button" variant="destructive" className="h-11 sm:h-9" onClick={() => props.onConfirmer(m)} disabled={envoiEnCours}>
                            {envoiEnCours ? "Annulation..." : "Confirmer l'annulation"}
                          </Button>
                        </div>
                      </div>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </>
      )}
      {succes && (
        <p role="status" className="rounded-md border border-green-300 bg-green-50 p-3 text-sm text-green-800">
          {succes}
        </p>
      )}
      {erreur && (
        <div role="alert" className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
          {erreur}
        </div>
      )}
    </div>
  )
}

interface PropsDialogueHistorique {
  /** Lot ou variété à montrer ; `null` : dialogue fermé. */
  cible: CibleHistorique | null
  onOpenChange: (ouvert: boolean) => void
  /** Appelé après une annulation réussie : les lots et totaux affichés ailleurs sont à relire. */
  onChange?: () => void
}

function CorpsDialogueHistorique({ cible, onChange }: { cible: CibleHistorique; onChange?: () => void }) {
  const [mouvements, setMouvements] = React.useState<MouvementHistorique[] | null>(null)
  const [erreurChargement, setErreurChargement] = React.useState<string | null>(null)
  const [filtre, setFiltre] = React.useState<FiltreHistorique>("tous")
  const [cause, setCause] = React.useState("")
  const [aConfirmer, setAConfirmer] = React.useState<string | null>(null)
  const [envoiEnCours, setEnvoiEnCours] = React.useState(false)
  const [erreur, setErreur] = React.useState<string | null>(null)
  const [succes, setSucces] = React.useState<string | null>(null)
  const verrou = React.useRef(false)

  const lotId = cible.genre === "lot" ? cible.lotId : null
  const varieteId = cible.genre === "variete" ? cible.varieteId : null

  const charger = React.useCallback(async () => {
    try {
      setMouvements(await chargerMouvements(lotId ? { lotId } : { varieteId: varieteId ?? "" }))
      setErreurChargement(null)
    } catch {
      setErreurChargement(ERREUR_CHARGEMENT_HISTORIQUE)
    }
  }, [lotId, varieteId])

  React.useEffect(() => {
    void charger()
  }, [charger])

  const derniers = React.useMemo(() => derniersMouvementsParLot(mouvements ?? []), [mouvements])

  const confirmer = async (mouvement: MouvementHistorique) => {
    if (verrou.current) return
    verrou.current = true
    setEnvoiEnCours(true)
    setErreur(null)
    setSucces(null)
    try {
      const resultat = await annulerMouvementApi(mouvement.id)
      if (!resultat.ok) {
        setErreur(resultat.error)
        return
      }
      setAConfirmer(null)
      setSucces(resultat.resteLot === null ? "Mouvement annulé." : messageAnnulation(resultat.resteLot))
      await charger()
      onChange?.()
    } finally {
      verrou.current = false
      setEnvoiEnCours(false)
    }
  }

  return (
    <DialogContent className="max-h-[90vh] max-w-lg overflow-y-auto">
      <DialogHeader>
        <DialogTitle>{titreHistorique(cible.nomVariete, cible.genre === "lot" ? cible.numeroLot : null)}</DialogTitle>
        <DialogDescription>Du plus récent au plus ancien. Seul le dernier mouvement d&apos;un lot peut être annulé.</DialogDescription>
      </DialogHeader>
      {erreurChargement ? (
        <div role="alert" className="space-y-2 rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
          <p>{erreurChargement}</p>
          <Button type="button" variant="outline" className="h-11 sm:h-9" onClick={() => void charger()}>
            Réessayer
          </Button>
        </div>
      ) : mouvements === null ? (
        <p aria-busy="true" className="py-6 text-center text-sm text-muted-foreground">
          Chargement de l&apos;historique…
        </p>
      ) : (
        <ContenuHistorique
          mouvements={mouvements}
          filtre={filtre}
          cause={cause}
          avecLot={cible.genre === "variete"}
          derniers={derniers}
          aConfirmer={aConfirmer}
          envoiEnCours={envoiEnCours}
          erreur={erreur}
          succes={succes}
          onFiltre={(f) => {
            setFiltre(f)
            // Une cause choisie pour un type n'a pas toujours de sens pour le suivant.
            setCause("")
          }}
          onCause={setCause}
          onDemander={(id) => {
            setErreur(null)
            setSucces(null)
            setAConfirmer(id)
          }}
          onRefuser={() => setAConfirmer(null)}
          onConfirmer={(m) => void confirmer(m)}
        />
      )}
    </DialogContent>
  )
}

export function DialogueHistorique({ cible, onOpenChange, onChange }: PropsDialogueHistorique) {
  return (
    <Dialog open={cible !== null} onOpenChange={onOpenChange}>
      {/* `key` : filtre, confirmation et messages repartent de la cible ouverte. */}
      {cible && <CorpsDialogueHistorique key={cible.genre === "lot" ? cible.lotId : cible.varieteId} cible={cible} onChange={onChange} />}
    </Dialog>
  )
}
