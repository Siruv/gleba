"use client"

/**
 * Page « Ajouter des lots de semences » : une ligne par paquet, un en-tête
 * commun (origine, fournisseur, date, référence), un envoi unique.
 *
 * Query param : `?variete=<id>` pré-remplit la première ligne (espèce et variété).
 * Lecture seule et démo : comme la page Stocks, l'API refuse l'écriture et son
 * message s'affiche ; rien n'est décidé côté page.
 */

import * as React from "react"
import { Suspense } from "react"
import { useRouter, useSearchParams } from "next/navigation"
import { AppHeader, PageToolbar } from "@/components/shell/AppHeader"
import { Skeleton } from "@/components/ui/skeleton"
import { toast } from "@/hooks/use-toast"
import {
  changerEspece,
  changerVariete,
  construireCorps,
  dateDuJourFrancaise,
  erreurEntete,
  erreurServeurVersLigne,
  lignePourVariete,
  messageConfirmation,
  nouvelleLigne,
  validerLigne,
  type EnteteSaisie,
  type LigneSaisie,
  type VarieteChoix,
} from "@/lib/semences/saisie-lots"
import { BandeauOptionsLots } from "./bandeauOptionsLots"
import { EnteteAjoutLots, LIEN_STOCKS } from "./enteteAjoutLots"
import { chargerDonneesAjoutLots, envoyerLots, ERREUR_CHARGEMENT } from "./envoiLots"
import { GrilleLots } from "./grilleLots"

const sansCle = (erreurs: Record<string, string>, cle: string) =>
  Object.fromEntries(Object.entries(erreurs).filter(([k]) => k !== cle))

const MESSAGE_LIGNES_A_CORRIGER = "Corrigez les lignes signalées avant de créer les lots."

function AjoutLotsContenu() {
  const router = useRouter()
  const idVarietePreselection = useSearchParams().get("variete")

  const compteur = React.useRef(0)
  const nouvelleCle = React.useCallback(() => `l${++compteur.current}`, [])

  const [chargement, setChargement] = React.useState(true)
  const [varietes, setVarietes] = React.useState<VarieteChoix[]>([])
  const [fournisseurs, setFournisseurs] = React.useState<string[]>([])
  const [entete, setEntete] = React.useState<EnteteSaisie>(() => ({
    origine: "achat",
    fournisseurId: "",
    date: dateDuJourFrancaise(),
    reference: "",
  }))
  const [lignes, setLignes] = React.useState<LigneSaisie[]>(() => [nouvelleLigne("l0")])
  const [erreursServeur, setErreursServeur] = React.useState<Record<string, string>>({})
  const [erreurGenerale, setErreurGenerale] = React.useState<string | null>(null)
  const [lignesTouchees, setLignesTouchees] = React.useState<ReadonlySet<string>>(() => new Set())
  const [tentative, setTentative] = React.useState(false)
  const [envoiEnCours, setEnvoiEnCours] = React.useState(false)

  React.useEffect(() => {
    let annule = false
    chargerDonneesAjoutLots()
      .then((donnees) => {
        if (annule) return
        setVarietes(donnees.varietes)
        setFournisseurs(donnees.fournisseurs)
        const choisie = donnees.varietes.find((v) => v.id === idVarietePreselection)
        if (choisie) setLignes([lignePourVariete("l0", choisie)])
      })
      .catch(() => {
        if (!annule) setErreurGenerale(ERREUR_CHARGEMENT)
      })
      .finally(() => {
        if (!annule) setChargement(false)
      })
    return () => {
      annule = true
    }
  }, [idVarietePreselection])

  const nbLignesValides = lignes.filter((l) => validerLigne(l, varietes).etat === "valide").length

  const modifierLigne = (cle: string, remplacer: (l: LigneSaisie) => LigneSaisie) => {
    setLignes((courantes) => courantes.map((l) => (l.cle === cle ? remplacer(l) : l)))
    // Une ligne retouchée n'est plus celle que le serveur a refusée.
    setLignesTouchees((courantes) => new Set(courantes).add(cle))
    setErreursServeur((courantes) => sansCle(courantes, cle))
    setErreurGenerale(null)
  }

  const retirerLigne = (cle: string) => {
    setLignes((courantes) => {
      const reste = courantes.filter((l) => l.cle !== cle)
      return reste.length > 0 ? reste : [nouvelleLigne(nouvelleCle())]
    })
    setErreursServeur((courantes) => sansCle(courantes, cle))
  }

  const creer = async () => {
    if (envoiEnCours) return
    setTentative(true)
    setErreurGenerale(null)
    setErreursServeur({})
    const erreurDate = erreurEntete(entete)
    if (erreurDate) {
      setErreurGenerale(erreurDate)
      return
    }
    if (lignes.some((l) => validerLigne(l, varietes).etat === "invalide")) {
      setErreurGenerale(MESSAGE_LIGNES_A_CORRIGER)
      return
    }
    const { corps, cles } = construireCorps(entete, lignes, varietes)
    setEnvoiEnCours(true)
    try {
      const resultat = await envoyerLots(corps)
      if (!resultat.ok) {
        const { cle, message } = erreurServeurVersLigne(resultat.error, cles)
        if (cle) setErreursServeur({ [cle]: message })
        else setErreurGenerale(message)
        return
      }
      const nomVariete = (id: string) => varietes.find((v) => v.id === id)?.nom ?? id
      toast({
        title: "Lots créés",
        description: messageConfirmation(
          { nbLots: resultat.nbLots, stocks: resultat.stocks, nbReprises: resultat.nbReprises },
          nomVariete,
        ),
      })
      router.push(LIEN_STOCKS)
    } finally {
      setEnvoiEnCours(false)
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 aurora-bg-subtle">
      <AppHeader current="maraichage" />
      <PageToolbar>
        <EnteteAjoutLots nbLignesValides={nbLignesValides} envoiEnCours={envoiEnCours} onCreer={creer} />
      </PageToolbar>
      <main className="container mx-auto max-w-[1600px] space-y-4 px-4 py-6">
        {erreurGenerale && (
          <div role="alert" className="rounded-md border border-destructive/50 bg-destructive/10 p-3 text-sm text-destructive">
            {erreurGenerale}
          </div>
        )}
        {chargement ? (
          <Skeleton className="h-96 w-full" />
        ) : (
          <>
            <BandeauOptionsLots
              entete={entete}
              fournisseurs={fournisseurs}
              onChange={(patch) => setEntete((courant) => ({ ...courant, ...patch }))}
            />
            <GrilleLots
              lignes={lignes}
              varietes={varietes}
              dateEntree={entete.date}
              erreursServeur={erreursServeur}
              lignesTouchees={lignesTouchees}
              tentative={tentative}
              onChange={(cle, patch) => modifierLigne(cle, (l) => ({ ...l, ...patch }))}
              onEspece={(cle, texte) => modifierLigne(cle, (l) => changerEspece(l, texte, varietes))}
              onVariete={(cle, varieteId) => modifierLigne(cle, (l) => changerVariete(l, varieteId, varietes))}
              onRetirer={retirerLigne}
              onAjouter={() => setLignes((courantes) => [...courantes, nouvelleLigne(nouvelleCle())])}
            />
          </>
        )}
      </main>
    </div>
  )
}

export default function AjoutLotsPage() {
  return (
    <Suspense fallback={<Skeleton className="m-6 h-96" />}>
      <AjoutLotsContenu />
    </Suspense>
  )
}
