import { existsSync, readFileSync, readdirSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

// Garde-fou : un composant client du plugin assistant ne doit jamais tirer,
// même indirectement, du code serveur (`next/headers`, prisma, auth-utils).
// Le vrai `next build` l'échoue sinon, ce que tsc et vitest ne voient pas.

const racineSrc = join(__dirname, "../..")
const interdits = ["next/headers", "@/lib/prisma", "@/lib/auth-utils"]

/** Fichiers client du plugin : composants chat et réglages admin du chat. */
function fichiersClientPlugin(): string[] {
  const dossiers = ["components/chat", "components/admin"]
  const resultat: string[] = []
  for (const dossier of dossiers) {
    for (const nom of readdirSync(join(racineSrc, dossier))) {
      if (!/\.tsx?$/.test(nom)) continue
      if (dossier === "components/admin" && !/chat/i.test(nom)) continue
      const chemin = join(dossier, nom)
      if (/^\s*["']use client["']/.test(readFileSync(join(racineSrc, chemin), "utf8"))) resultat.push(chemin)
    }
  }
  return resultat
}

/** Chemin relatif à src d'un import `@/...`, ou null s'il n'existe pas. */
function resoudre(specifieur: string): string | null {
  const base = specifieur.slice(2)
  for (const candidat of [`${base}.ts`, `${base}.tsx`, `${base}/index.ts`, `${base}/index.tsx`]) {
    if (existsSync(join(racineSrc, candidat))) return candidat
  }
  return null
}

/** Imports de valeur (les `import type` sont effacés au build). */
function importsValeur(source: string): string[] {
  const sansCommentaires = source.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "")
  const specs: string[] = []
  const re = /(?:^|\n)\s*(import|export)\s+(type\s+)?([^"';]*?\sfrom\s+)?["']([^"']+)["']/g
  for (const m of sansCommentaires.matchAll(re)) {
    if (m[2]) continue
    specs.push(m[4])
  }
  return specs
}

/** Chaîne d'imports menant à un module interdit, ou null. */
function cheminVersServeur(depart: string): string[] | null {
  const vus = new Set<string>()
  const parcourir = (fichier: string, chaine: string[]): string[] | null => {
    if (vus.has(fichier)) return null
    vus.add(fichier)
    const source = readFileSync(join(racineSrc, fichier), "utf8")
    // Une action serveur est une frontière : le client n'en importe qu'un appel RPC.
    if (chaine.length > 1 && /^\s*["']use server["']/.test(source)) return null
    for (const spec of importsValeur(source)) {
      if (interdits.some((i) => spec === i || spec.startsWith(`${i}/`))) return [...chaine, spec]
      if (!spec.startsWith("@/")) continue
      const cible = resoudre(spec)
      if (!cible) continue
      const trouve = parcourir(cible, [...chaine, cible])
      if (trouve) return trouve
    }
    return null
  }
  return parcourir(depart, [depart])
}

describe("composants client du plugin assistant", () => {
  const fichiers = fichiersClientPlugin()

  it("repère les composants client attendus", () => {
    expect(fichiers).toEqual(
      expect.arrayContaining([
        "components/chat/ChatBubble.tsx",
        "components/chat/ChatPanel.tsx",
        "components/chat/DailyBriefingPopup.tsx",
        "components/admin/ReglagesChat.tsx",
      ]),
    )
  })

  for (const fichier of fichiers) {
    it(`${fichier} n'atteint aucun module serveur`, () => {
      expect(cheminVersServeur(fichier)?.join(" -> ")).toBeUndefined()
    })
  }
})
