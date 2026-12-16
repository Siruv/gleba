import { describe, expect, it, vi } from "vitest"
import type { CorpsLots } from "@/lib/semences/saisie-lots"
import { chargerDonneesAjoutLots, ERREUR_CHARGEMENT, ERREUR_ENVOI, envoyerLots } from "./envoiLots"

const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status, headers: { "content-type": "application/json" } })
const corps: CorpsLots = { origine: "achat", fournisseurId: null, dateEntree: "2026-12-17", reference: null, lignes: [] }

describe("envoi de la saisie", () => {
  it("un seul POST sur /api/semences/lots avec le corps en JSON ; rend lots, reprises et stocks", async () => {
    const appel = vi.fn().mockResolvedValue(
      json({ success: true, data: { lots: [{}, {}, {}], reprises: [{}], stocks: [{ varieteId: "v1", stockNbGraines: 80 }] } }, 201),
    )
    const r = await envoyerLots(corps, appel)
    expect(appel).toHaveBeenCalledTimes(1)
    const [url, init] = appel.mock.calls[0]
    expect(url).toBe("/api/semences/lots")
    expect(init.method).toBe("POST")
    expect(JSON.parse(init.body)).toEqual(corps)
    expect(r).toEqual({ ok: true, nbLots: 3, nbReprises: 1, stocks: [{ varieteId: "v1", stockNbGraines: 80 }] })
  })
  it("réponse sans reprises : zéro", async () => {
    const r = await envoyerLots(corps, vi.fn().mockResolvedValue(json({ data: { lots: [{}], stocks: [] } }, 201)))
    expect(r).toMatchObject({ ok: true, nbLots: 1, nbReprises: 0 })
  })
  it("refus du serveur : son message, tel quel", async () => {
    const r = await envoyerLots(corps, vi.fn().mockResolvedValue(json({ error: "Ligne 2 : Variété introuvable." }, 404)))
    expect(r).toEqual({ ok: false, error: "Ligne 2 : Variété introuvable." })
  })
  it("lecture seule : le message du serveur s'affiche", async () => {
    const r = await envoyerLots(corps, vi.fn().mockResolvedValue(json({ error: "Compte en lecture seule" }, 403)))
    expect(r).toEqual({ ok: false, error: "Compte en lecture seule" })
  })
  it("réseau coupé ou réponse illisible : message général, sans lever", async () => {
    expect(await envoyerLots(corps, vi.fn().mockRejectedValue(new TypeError("fetch failed")))).toEqual({ ok: false, error: ERREUR_ENVOI })
    expect(await envoyerLots(corps, vi.fn().mockResolvedValue(new Response("<html>", { status: 502 })))).toEqual({ ok: false, error: ERREUR_ENVOI })
    expect(await envoyerLots(corps, vi.fn().mockResolvedValue(json({ data: {} }, 201)))).toEqual({ ok: false, error: ERREUR_ENVOI })
  })
})

describe("chargement des données", () => {
  const stocks = {
    graines: [
      { id: "v2", varieteNom: "Cœur de bœuf", especeId: "Tomate", especeNom: "Tomate", nbGrainesG: null },
      { id: "v1", varieteNom: "Marmande", especeId: "Tomate", especeNom: "Tomate", nbGrainesG: 300 },
      { id: "v1", varieteNom: "Marmande", especeId: "Tomate", especeNom: "Tomate", nbGrainesG: 300 },
    ],
  }
  const appelPar = (reponses: Record<string, Response | Error>) =>
    vi.fn(async (url: string) => {
      const r = reponses[url]
      if (r instanceof Error) throw r
      return r.clone()
    }) as unknown as typeof fetch

  it("variétés dédoublonnées et fournisseurs actifs triés", async () => {
    const d = await chargerDonneesAjoutLots(
      appelPar({
        "/api/stocks": json(stocks),
        "/api/comptabilite/fournisseurs?actif=true": json({ data: [{ id: "Vilmorin" }, { id: "Agrosemens" }] }),
      }),
    )
    expect(d.varietes.map((v) => v.id)).toEqual(["v2", "v1"])
    expect(d.varietes[1]).toEqual({ id: "v1", nom: "Marmande", especeId: "Tomate", especeNom: "Tomate", nbGrainesG: 300 })
    expect(d.fournisseurs).toEqual(["Agrosemens", "Vilmorin"])
  })
  it("fournisseurs indisponibles : la page reste utilisable", async () => {
    const d = await chargerDonneesAjoutLots(
      appelPar({ "/api/stocks": json(stocks), "/api/comptabilite/fournisseurs?actif=true": new Error("coupé") }),
    )
    expect(d.fournisseurs).toEqual([])
    expect(d.varietes).toHaveLength(2)
  })
  it("variétés indisponibles : erreur de chargement", async () => {
    await expect(
      chargerDonneesAjoutLots(appelPar({ "/api/stocks": json({}, 500), "/api/comptabilite/fournisseurs?actif=true": json({ data: [] }) })),
    ).rejects.toThrow(ERREUR_CHARGEMENT)
  })
})
