"use client"

/**
 * Vue « Lots » de l'onglet des semences (page Stocks, `?vue=lots`) : liste des
 * lots du compte, filtres, modification, ajustement du stock et sorties de graines, historique (dialogues) et
 * suppression (dialogue de confirmation). Le nombre de graines des variétés vient des lots : après une
 * modification ou une suppression, `onLotsChange` fait relire les stocks.
 */

import * as React from "react"
import { DeleteConfirmDialog } from "@/components/ui/delete-confirm-dialog"
import { useToast } from "@/hooks/use-toast"
import {
  filtrerLots,
  formaterReste,
  libelleNumeroLot,
  messageApresMouvement,
  optionsEspecesLots,
  optionsFournisseursLots,
  parametresSuppression,
  suppressionBloquee,
  trierLots,
  type FiltresListeLots,
  type LotListe,
} from "@/lib/semences/liste-lots"
import {
  chargerLots,
  ERREUR_CHARGEMENT_LOTS,
  MESSAGE_CONFIRMATION_SUPPRESSION,
  supprimerLotApi,
} from "./chargementLots"
import { DialogueAjusterLot } from "./dialogueAjusterLot"
import { DialogueLot } from "./dialogueLot"
import { DialogueSortieLot } from "./dialogueSortieLot"
import { EtatChargementLots, EtatErreurLots, EtatTousEpuises, EtatVideLots, NoteLotsEpuisesMasques } from "./etatsLots"
import { FiltresLots } from "./filtresLots"
import { DialogueHistorique } from "./historiqueLot"
import { chargerFournisseurs } from "./nouveau/envoiLots"
import { TableauLots } from "./tableauLots"

type EtatListe =
  | { statut: "chargement" }
  | { statut: "erreur"; message: string }
  | { statut: "pret"; lots: LotListe[]; epuisesMasques: number }

interface PropsVueLots {
  /** Variété filtrée par l'URL (`?variete=`), ou `null`. */
  varieteId: string | null
  /** Nom d'une variété, utilisé quand elle n'a aucun lot dans la liste. */
  nomVariete: (varieteId: string) => string | null
  nomEspece: (especeId: string) => string
  onRetirerVariete: () => void
  onLotsChange: () => void
}

export function VueLots({ varieteId, nomVariete, nomEspece, onRetirerVariete, onLotsChange }: PropsVueLots) {
  const { toast } = useToast()
  const [etat, setEtat] = React.useState<EtatListe>({ statut: "chargement" })
  const [filtres, setFiltres] = React.useState<Omit<FiltresListeLots, "varieteId">>({
    recherche: "",
    fournisseurId: "",
    especeId: "",
  })
  // Interrupteur « Afficher les lots épuisés » : éteint par défaut, le serveur masque alors les lots à zéro.
  const [epuises, setEpuises] = React.useState(false)
  const [fournisseursActifs, setFournisseursActifs] = React.useState<string[]>([])
  const [lotAModifier, setLotAModifier] = React.useState<LotListe | null>(null)
  const [lotAAjuster, setLotAAjuster] = React.useState<LotListe | null>(null)
  const [lotASortir, setLotASortir] = React.useState<LotListe | null>(null)
  const [lotHistorique, setLotHistorique] = React.useState<LotListe | null>(null)
  const [lotASupprimer, setLotASupprimer] = React.useState<LotListe | null>(null)
  // Refus du serveur (409 : historique et graines restantes), montré DANS la confirmation, qui reste ouverte.
  const [erreurSuppression, setErreurSuppression] = React.useState<string | null>(null)

  // `silencieux` : relecture après une modification, sans repasser en chargement.
  const charger = React.useCallback(
    async (silencieux = false) => {
      if (!silencieux) setEtat({ statut: "chargement" })
      try {
        const { lots, epuisesMasques } = await chargerLots({ epuises })
        setEtat({ statut: "pret", lots, epuisesMasques })
      } catch {
        setEtat({ statut: "erreur", message: ERREUR_CHARGEMENT_LOTS })
      }
    },
    [epuises],
  )

  React.useEffect(() => {
    void charger()
  }, [charger])

  // Fournisseurs actifs : lus à la première ouverture du dialogue, une seule fois.
  const fournisseursCharges = React.useRef(false)
  React.useEffect(() => {
    if (!lotAModifier || fournisseursCharges.current) return
    fournisseursCharges.current = true
    void chargerFournisseurs().then(setFournisseursActifs)
  }, [lotAModifier])

  const lots = React.useMemo(() => (etat.statut === "pret" ? etat.lots : []), [etat])
  const epuisesMasques = etat.statut === "pret" ? etat.epuisesMasques : 0
  const filtresActifs: FiltresListeLots = { ...filtres, varieteId: varieteId ?? "" }
  const lotsAffiches = trierLots(filtrerLots(lots, filtresActifs, nomEspece))
  const fournisseurs = React.useMemo(
    () => [...new Set([...fournisseursActifs, ...optionsFournisseursLots(lots)])].sort((a, b) => a.localeCompare(b, "fr")),
    [fournisseursActifs, lots],
  )

  const reglagesSuppression = parametresSuppression(lotASupprimer ?? { quantiteRestante: 0, nbMouvements: 0 }, erreurSuppression)

  const apresChangement = async () => {
    await charger(true)
    onLotsChange()
  }

  const demanderSuppression = (lot: LotListe) => {
    setErreurSuppression(null)
    setLotASupprimer(lot)
  }

  const supprimer = async (): Promise<boolean> => {
    if (!lotASupprimer) return false
    const lot = lotASupprimer
    const resultat = await supprimerLotApi(lot.id)
    if (!resultat.ok) {
      setErreurSuppression(resultat.error)
      return false
    }
    const nom = lot.variete.nom ?? lot.variete.id
    const reste = resultat.stockNbGraines === null ? null : formaterReste(resultat.stockNbGraines)
    toast({
      title: "Lot supprimé",
      // Plus aucun lot : le texte du service ; sinon le nouveau total de la variété.
      description: resultat.message ?? (reste ? `Nombre de graines de ${nom} : ${reste.nombre} ${reste.unite}.` : undefined),
    })
    await apresChangement()
    return true
  }

  if (etat.statut === "chargement") return <EtatChargementLots />
  if (etat.statut === "erreur") return <EtatErreurLots message={etat.message} onReessayer={() => void charger()} />
  // Aucun lot ni masqué ni affiché : premier sachet à ajouter. Tous masqués : l'interrupteur reste à portée.
  if (lots.length === 0 && epuisesMasques === 0 && !epuises) return <EtatVideLots />

  const nomVarieteFiltree = varieteId ? (lots.find((l) => l.varieteId === varieteId)?.variete.nom ?? nomVariete(varieteId) ?? varieteId) : null

  return (
    <>
      <FiltresLots
        filtres={filtresActifs}
        fournisseurs={fournisseurs}
        especes={optionsEspecesLots(lots, nomEspece)}
        varieteNom={nomVarieteFiltree}
        epuises={epuises}
        onChange={(patch) => setFiltres((courants) => ({ ...courants, ...patch }))}
        onEpuisesChange={setEpuises}
        onRetirerVariete={onRetirerVariete}
      />
      {lots.length === 0 && epuisesMasques > 0 ? (
        <EtatTousEpuises />
      ) : lots.length === 0 ? (
        <EtatVideLots />
      ) : lotsAffiches.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">Aucun lot ne correspond à ces filtres.</p>
      ) : (
        <TableauLots
          lots={lotsAffiches}
          nomEspece={nomEspece}
          onModifier={setLotAModifier}
          onAjuster={setLotAAjuster}
          onSortir={setLotASortir}
          onHistorique={setLotHistorique}
          onSupprimer={demanderSuppression}
        />
      )}
      {!epuises && <NoteLotsEpuisesMasques nombre={epuisesMasques} />}
      <DialogueLot
        lot={lotAModifier}
        fournisseurs={fournisseurs}
        nomEspece={nomEspece}
        onOpenChange={(ouvert) => {
          if (!ouvert) setLotAModifier(null)
        }}
        onEnregistre={async () => {
          await apresChangement()
          toast({ title: "Lot modifié" })
        }}
      />
      <DialogueAjusterLot
        lot={lotAAjuster}
        onOpenChange={(ouvert) => {
          if (!ouvert) setLotAAjuster(null)
        }}
        onEnregistre={async (message, resteLot) => {
          await apresChangement()
          toast({ title: message, description: messageApresMouvement(resteLot, epuises) })
        }}
      />
      <DialogueSortieLot
        lot={lotASortir}
        onOpenChange={(ouvert) => {
          if (!ouvert) setLotASortir(null)
        }}
        onEnregistre={async (message, resteLot) => {
          await apresChangement()
          toast({ title: message, description: messageApresMouvement(resteLot, epuises) })
        }}
      />
      <DialogueHistorique
        cible={
          lotHistorique
            ? { genre: "lot", lotId: lotHistorique.id, nomVariete: lotHistorique.variete.nom ?? lotHistorique.variete.id, numeroLot: lotHistorique.numeroLot }
            : null
        }
        onOpenChange={(ouvert) => {
          if (!ouvert) setLotHistorique(null)
        }}
        onChange={() => void apresChangement()}
      />
      <DeleteConfirmDialog
        open={lotASupprimer !== null}
        onOpenChange={(ouvert) => {
          if (!ouvert) setLotASupprimer(null)
          setErreurSuppression(null)
        }}
        warning={reglagesSuppression.warning}
        confirmLabel={reglagesSuppression.libelleConfirmation}
        confirmDisabled={lotASupprimer !== null && suppressionBloquee(lotASupprimer)}
        entityLabel={lotASupprimer ? `le lot ${libelleNumeroLot(lotASupprimer.numeroLot)} de ${lotASupprimer.variete.nom ?? lotASupprimer.variete.id}` : "ce lot"}
        message={MESSAGE_CONFIRMATION_SUPPRESSION}
        onConfirm={supprimer}
      />
    </>
  )
}
