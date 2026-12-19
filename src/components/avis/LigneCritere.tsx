/**
 * Ligne de saisie d'un critère : grille à deux colonnes (libellé de largeur fixe,
 * puis les étoiles), pour que les étoiles démarrent à la même abscisse d'un
 * critère à l'autre. L'aide reste sous le libellé, dans la colonne du libellé.
 */

import { StarRating } from "@/components/avis/StarRating"

interface LigneCritereProps {
  label: string
  aide?: string
  value: number | null
  onChange: (v: number | null) => void
}

export function LigneCritere({ label, aide, value, onChange }: LigneCritereProps) {
  return (
    <div className="grid grid-cols-[7.5rem_auto] items-start gap-x-2">
      <div className="min-w-0">
        <span className="text-sm">{label}</span>
        {aide && <p className="text-xs text-muted-foreground">{aide}</p>}
      </div>
      <StarRating value={value} onChange={onChange} />
    </div>
  )
}
