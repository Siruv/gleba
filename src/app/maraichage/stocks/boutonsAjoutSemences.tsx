/**
 * Boutons d'ajout de l'onglet Semences : un seul est plein, celui de l'action
 * principale de la vue (des lots dans la vue Lots, une variété dans la vue
 * Variétés). L'autre reste en contour.
 */

import Link from "next/link"
import { Plus } from "lucide-react"
import { Button } from "@/components/ui/button"

export function BoutonsAjoutSemences({ vue }: { vue: "lots" | "varietes" }) {
  const lotsPrincipal = vue === "lots"
  return (
    <div className="flex flex-wrap justify-end gap-2">
      <Button size="sm" variant={lotsPrincipal ? "default" : "outline"} asChild>
        <Link href="/maraichage/stocks/lots/nouveau">
          <Plus className="h-4 w-4 mr-2" />
          Ajouter des lots
        </Link>
      </Button>
      <Button size="sm" variant={lotsPrincipal ? "outline" : "default"} asChild>
        <Link href="/maraichage/especes">
          <Plus className="h-4 w-4 mr-2" />
          Ajouter une variété
        </Link>
      </Button>
    </div>
  )
}
