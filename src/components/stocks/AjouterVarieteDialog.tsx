"use client"

/**
 * Dialogue « Ajouter une variété » de l'onglet Semences : crée une variété
 * PRIVÉE de l'utilisateur et enregistre son stock (`creerVarieteAvecStock`).
 */

import * as React from "react"

import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SelectNatif } from "@/components/ui/select-natif"
import { useToast } from "@/hooks/use-toast"
import { creerVarieteAvecStock, type VarieteExistante } from "@/lib/stocks/creation-variete-stock"

interface OptionEspece {
  id: string
  nom?: string | null
}

const FORMULAIRE_VIDE = {
  nom: "",
  especeId: "",
  fournisseurId: "",
  nbGrainesG: "",
  stockNbGraines: "",
  stockGraines: "",
}

// Virgule ou point acceptés ; vide ou illisible = non renseigné.
const versNombreOuNull = (saisie: string): number | null => {
  const n = Number(saisie.trim().replace(",", "."))
  return saisie.trim() === "" || Number.isNaN(n) ? null : n
}

export function AjouterVarieteDialog({
  open,
  onOpenChange,
  existantes,
  onCreee,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Variétés déjà listées : sert à refuser un doublon avant tout appel. */
  existantes: VarieteExistante[]
  /** Appelée après la création (même si seul le stock a échoué) : l'écran se recharge. */
  onCreee: () => void
}) {
  const { toast } = useToast()
  const [form, setForm] = React.useState(FORMULAIRE_VIDE)
  const [especes, setEspeces] = React.useState<OptionEspece[]>([])
  const [fournisseurs, setFournisseurs] = React.useState<{ id: string }[]>([])
  const [erreur, setErreur] = React.useState<string | null>(null)
  const [enCours, setEnCours] = React.useState(false)

  // Listes chargées à l'ouverture seulement.
  React.useEffect(() => {
    if (!open) return
    setForm(FORMULAIRE_VIDE)
    setErreur(null)
    fetch("/api/especes?pageSize=500")
      .then((res) => res.json())
      .then((json) => setEspeces(Array.isArray(json?.data) ? json.data : []))
      .catch(() => setEspeces([]))
    fetch("/api/comptabilite/fournisseurs?pageSize=500")
      .then((res) => res.json())
      .then((json) => setFournisseurs(Array.isArray(json?.data) ? json.data : []))
      .catch(() => setFournisseurs([]))
  }, [open])

  const soumettre = async (e: React.FormEvent) => {
    e.preventDefault()
    setEnCours(true)
    setErreur(null)
    try {
      const resultat = await creerVarieteAvecStock(
        {
          nom: form.nom,
          especeId: form.especeId,
          fournisseurId: form.fournisseurId || null,
          nbGrainesG: versNombreOuNull(form.nbGrainesG),
          stockNbGraines: versNombreOuNull(form.stockNbGraines),
          stockGraines: versNombreOuNull(form.stockGraines),
        },
        existantes,
        (url, init) => fetch(url, init),
      )
      if (resultat.ok) {
        toast({ title: "Variété ajoutée", description: `« ${form.nom.trim()} » est dans votre catalogue.` })
        onOpenChange(false)
        onCreee()
        return
      }
      if (resultat.varieteCreee) onCreee()
      setErreur(resultat.error)
    } catch {
      setErreur("Impossible de joindre le serveur.")
    } finally {
      setEnCours(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Ajouter une variété</DialogTitle>
        </DialogHeader>
        <form onSubmit={soumettre} className="space-y-4">
          <div>
            <Label htmlFor="ajout-variete-nom">Nom de la variété *</Label>
            <Input
              id="ajout-variete-nom"
              value={form.nom}
              onChange={(e) => setForm({ ...form, nom: e.target.value })}
              placeholder="Ex: Cœur de Bœuf"
              maxLength={100}
              required
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="ajout-variete-espece">Espèce *</Label>
              <SelectNatif
                id="ajout-variete-espece"
                value={form.especeId}
                onChange={(e) => setForm({ ...form, especeId: e.target.value })}
                required
              >
                <option value="">Choisir une espèce</option>
                {especes.map((es) => (
                  <option key={es.id} value={es.id}>
                    {es.nom ?? es.id}
                  </option>
                ))}
              </SelectNatif>
            </div>
            <div>
              <Label htmlFor="ajout-variete-fournisseur">Fournisseur</Label>
              <SelectNatif
                id="ajout-variete-fournisseur"
                value={form.fournisseurId}
                onChange={(e) => setForm({ ...form, fournisseurId: e.target.value })}
              >
                <option value="">Aucun</option>
                {fournisseurs.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.id}
                  </option>
                ))}
              </SelectNatif>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-4">
            <div>
              <Label htmlFor="ajout-variete-nbgg">Graines/gramme</Label>
              <Input
                type="number"
                id="ajout-variete-nbgg"
                step="any"
                min="0"
                value={form.nbGrainesG}
                onChange={(e) => setForm({ ...form, nbGrainesG: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="ajout-variete-nb">Nb de graines</Label>
              <Input
                type="number"
                id="ajout-variete-nb"
                step="1"
                min="0"
                value={form.stockNbGraines}
                onChange={(e) => setForm({ ...form, stockNbGraines: e.target.value })}
              />
            </div>
            <div>
              <Label htmlFor="ajout-variete-poids">Stock (g)</Label>
              <Input
                type="number"
                id="ajout-variete-poids"
                step="any"
                min="0"
                value={form.stockGraines}
                onChange={(e) => setForm({ ...form, stockGraines: e.target.value })}
              />
            </div>
          </div>
          {erreur && (
            <p role="alert" className="text-sm text-red-600">
              {erreur}
            </p>
          )}
          <Button type="submit" className="w-full" disabled={enCours}>
            {enCours ? "Enregistrement..." : "Ajouter"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  )
}
