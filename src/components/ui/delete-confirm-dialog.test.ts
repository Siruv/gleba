import { createElement, type ReactNode } from "react"
import { describe, expect, it, vi } from "vitest"
import { renderToStaticMarkup } from "react-dom/server"

// Le portail du dialogue ne rend rien hors navigateur : on affiche son contenu en ligne.
vi.mock("@/components/ui/dialog", () => {
  const passe = ({ children }: { children?: ReactNode }) => createElement("div", null, children)
  return { Dialog: passe, DialogContent: passe, DialogDescription: passe, DialogFooter: passe, DialogHeader: passe, DialogTitle: passe }
})

import { DeleteConfirmDialog } from "./delete-confirm-dialog"

const rendre = (extra: { message?: string; confirmDisabled?: boolean } = {}) =>
  renderToStaticMarkup(
    createElement(DeleteConfirmDialog, { open: true, onOpenChange: () => {}, entityLabel: "le lot #A1", onConfirm: () => {}, ...extra }),
  )

describe("DeleteConfirmDialog", () => {
  it("sans message : la phrase habituelle nomme l'entité", () => {
    const h = rendre()
    expect(h).toContain("Vous êtes sur le point de supprimer")
    expect(h).toContain("<strong>le lot #A1</strong>")
  })
  it("avec message : il remplace la phrase habituelle, tel quel", () => {
    const message = "Supprimer ce lot ? Le nombre de graines de la variété sera recalculé. Cette action est définitive."
    const h = rendre({ message })
    expect(h).toContain(message)
    expect(h).not.toContain("Vous êtes sur le point de supprimer")
    expect(h).toContain(">Supprimer définitivement<")
  })
  it("confirmDisabled : le bouton de confirmation est désactivé, Annuler reste actif", () => {
    const h = rendre({ confirmDisabled: true })
    expect(h).toMatch(/<button[^>]*disabled=""[^>]*>Supprimer définitivement<\/button>/)
    expect(h).toMatch(/<button(?![^>]*\sdisabled="")[^>]*>Annuler<\/button>/)
  })
  it("par défaut : le bouton de confirmation est actif", () => {
    expect(rendre()).toMatch(/<button(?![^>]*\sdisabled="")[^>]*>Supprimer définitivement<\/button>/)
  })
})
