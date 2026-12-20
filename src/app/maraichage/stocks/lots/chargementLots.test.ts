import { describe, expect, it, vi } from "vitest"
import type { CorpsModificationLot } from "@/lib/semences/edition-lot"
import {
  chargerLots,
  ERREUR_CHARGEMENT_LOTS,
  ERREUR_MOUVEMENT,
  enregistrerMouvementApi,
  ERREUR_MODIFICATION,
  ERREUR_SUPPRESSION,
  MESSAGE_CONFIRMATION_SUPPRESSION,
  modifierLotApi,
  supprimerLotApi,
} from "./chargementLots"

const json = (corps: unknown, status = 200) => new Response(JSON.stringify(corps), { status, headers: { "content-type": "application/json" } })

describe("chargement de la liste", () => {
  it("un GET sur /api/semences/lots, rend la liste `data`", async () => {
    const appel = vi.fn().mockResolvedValue(json({ data: [{ id: "l1" }, { id: "l2" }] }))
    const { lots, epuisesMasques } = await chargerLots({}, appel)
    expect(appel).toHaveBeenCalledTimes(1)
    expect(appel.mock.calls[0][0]).toBe("/api/semences/lots")
    expect(lots.map((l) => l.id)).toEqual(["l1", "l2"])
    expect(epuisesMasques).toBe(0)
  })
  it("épuisés demandés : ?epuises=1 ; le compteur du serveur est rendu", async () => {
    const appel = vi.fn().mockResolvedValue(json({ data: [], epuisesMasques: 2 }))
    expect((await chargerLots({ epuises: true }, appel)).epuisesMasques).toBe(2)
    expect(appel.mock.calls[0][0]).toBe("/api/semences/lots?epuises=1")
  })
  it("réponse en erreur ou sans liste : lève le message général", async () => {
    await expect(chargerLots({}, vi.fn().mockResolvedValue(json({ error: "x" }, 500)))).rejects.toThrow(ERREUR_CHARGEMENT_LOTS)
    await expect(chargerLots({}, vi.fn().mockResolvedValue(json({ data: {} })))).rejects.toThrow(ERREUR_CHARGEMENT_LOTS)
  })
})

describe("modification", () => {
  const corps: CorpsModificationLot = {
    fournisseurId: null, numeroLot: "A1", reference: null, dateEntree: "2026-03-10", viabiliteMois: 24, prixTotal: null,
    bio: false, nonTraite: false, enrobe: false, traitement: null, notes: null,
  }
  it("un PATCH sur /api/semences/lots/[id] avec le corps en JSON", async () => {
    const appel = vi.fn().mockResolvedValue(json({ success: true, data: { id: "l/1" } }))
    const r = await modifierLotApi("l/1", corps, appel)
    const [url, init] = appel.mock.calls[0]
    expect(url).toBe("/api/semences/lots/l%2F1")
    expect(init.method).toBe("PATCH")
    expect(JSON.parse(init.body)).toEqual(corps)
    expect(r).toEqual({ ok: true })
  })
  it("refus du serveur : son message tel quel ; réseau coupé ou réponse illisible : message général", async () => {
    expect(await modifierLotApi("l1", corps, vi.fn().mockResolvedValue(json({ error: "Fournisseur introuvable." }, 404)))).toEqual({ ok: false, error: "Fournisseur introuvable." })
    expect(await modifierLotApi("l1", corps, vi.fn().mockRejectedValue(new TypeError("fetch failed")))).toEqual({ ok: false, error: ERREUR_MODIFICATION })
    expect(await modifierLotApi("l1", corps, vi.fn().mockResolvedValue(new Response("<html>", { status: 502 })))).toEqual({ ok: false, error: ERREUR_MODIFICATION })
  })
})

describe("suppression", () => {
  it("texte de confirmation", () => {
    expect(MESSAGE_CONFIRMATION_SUPPRESSION).toBe("Supprimer ce lot ? Le nombre de graines de la variété sera recalculé. Cette action est définitive.")
  })
  it("un DELETE ; rend le message du service quand il n'y a plus aucun lot", async () => {
    const message = "Plus aucun lot pour cette variété : le nombre de graines est remis à zéro et peut de nouveau être saisi à la main."
    const appel = vi.fn().mockResolvedValue(json({ success: true, data: { stock: { varieteId: "v1", stockNbGraines: 0, nbLots: 0, sansLot: true, message } } }))
    const r = await supprimerLotApi("l1", {}, appel)
    const [url, init] = appel.mock.calls[0]
    expect(url).toBe("/api/semences/lots/l1")
    expect(init.method).toBe("DELETE")
    expect(r).toEqual({ ok: true, message, stockNbGraines: 0, mouvementsEfface: 0 })
  })
  it("il reste des lots : pas de message, le nouveau total", async () => {
    const r = await supprimerLotApi("l1", {}, vi.fn().mockResolvedValue(json({ success: true, data: { stock: { varieteId: "v1", stockNbGraines: 320, nbLots: 2, sansLot: false, message: null } } })))
    expect(r).toEqual({ ok: true, message: null, stockNbGraines: 320, mouvementsEfface: 0 })
  })
  it("avec son historique : ?avecHistorique=1, rend le nombre de mouvements effacés", async () => {
    const appel = vi.fn().mockResolvedValue(json({ success: true, data: { stock: { stockNbGraines: 0, message: null }, mouvementsEfface: 4 } }))
    const r = await supprimerLotApi("l1", { avecHistorique: true }, appel)
    expect(appel.mock.calls[0][0]).toBe("/api/semences/lots/l1?avecHistorique=1")
    expect(appel.mock.calls[0][1].method).toBe("DELETE")
    expect(r).toMatchObject({ ok: true, mouvementsEfface: 4 })
  })
  it("refus ou panne : message du serveur, sinon message général", async () => {
    expect(await supprimerLotApi("l1", {}, vi.fn().mockResolvedValue(json({ error: "Lot introuvable." }, 404)))).toEqual({ ok: false, error: "Lot introuvable." })
    expect(await supprimerLotApi("l1", {}, vi.fn().mockRejectedValue(new TypeError("x")))).toEqual({ ok: false, error: ERREUR_SUPPRESSION })
  })
})

describe("mouvement de stock", () => {
  const corps = { type: "ajustement" as const, lotId: "l1", nouvelleQuantite: 88, date: "2026-12-20", motif: "Recomptage", cle: "c-1" }
  it("un POST sur /api/semences/mouvements avec le corps en JSON ; rend le reste du lot et le total de la variété", async () => {
    const appel = vi.fn().mockResolvedValue(
      json({ success: true, data: { mouvement: {}, lot: { quantiteRestante: 88 }, stock: { stockNbGraines: 1288 }, dejaEnregistre: false } }, 201),
    )
    const r = await enregistrerMouvementApi(corps, appel)
    const [url, init] = appel.mock.calls[0]
    expect(url).toBe("/api/semences/mouvements")
    expect(init.method).toBe("POST")
    expect(JSON.parse(init.body)).toEqual(corps)
    expect(r).toEqual({ ok: true, resteLot: 88, stockNbGraines: 1288 })
  })
  it("clé déjà connue (200) : même succès", async () => {
    const appel = vi.fn().mockResolvedValue(json({ data: { lot: { quantiteRestante: 88 }, stock: { stockNbGraines: 1288 }, dejaEnregistre: true } }))
    expect(await enregistrerMouvementApi(corps, appel)).toEqual({ ok: true, resteLot: 88, stockNbGraines: 1288 })
  })
  it("échec : le message du serveur tel quel", async () => {
    const appel = vi.fn().mockResolvedValue(json({ error: "Il ne reste que 3 graines dans ce lot." }, 409))
    expect(await enregistrerMouvementApi(corps, appel)).toEqual({ ok: false, error: "Il ne reste que 3 graines dans ce lot." })
  })
  it("réponse illisible ou réseau coupé : message général", async () => {
    expect(await enregistrerMouvementApi(corps, vi.fn().mockResolvedValue(new Response("<html>", { status: 502 })))).toEqual({ ok: false, error: ERREUR_MOUVEMENT })
    expect(await enregistrerMouvementApi(corps, vi.fn().mockRejectedValue(new Error("réseau")))).toEqual({ ok: false, error: ERREUR_MOUVEMENT })
  })
})
