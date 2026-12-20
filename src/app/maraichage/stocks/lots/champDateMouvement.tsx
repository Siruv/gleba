"use client"

/**
 * Champ « Date » des dialogues de mouvement de stock : JJ/MM/AAAA comme la date
 * d'entrée d'un lot, aujourd'hui par défaut. Aucun contrôle pendant la saisie :
 * une date illisible ou future est refusée à l'envoi, avec son message.
 */

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

interface PropsChampDateMouvement {
  id: string
  value: string
  onChange: (valeur: string) => void
}

export function ChampDateMouvement({ id, value, onChange }: PropsChampDateMouvement) {
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id}>Date</Label>
      <Input
        id={id}
        type="text"
        inputMode="numeric"
        autoComplete="off"
        maxLength={10}
        placeholder="JJ/MM/AAAA"
        className="h-11 sm:h-9"
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
    </div>
  )
}
