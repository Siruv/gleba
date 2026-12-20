/**
 * Forme du SQL de la migration des causes : rejouable, instructions séparées par
 * des lignes vides (le test d'idempotence sur base jetable découpe ainsi), aucun
 * bloc `DO $$`. Le comportement sur une vraie base est dans `mouvements.integration.test.ts`.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'

const sql = readFileSync(path.join(process.cwd(), 'prisma/migrations/20261222090000_causes_mouvements_semences/migration.sql'), 'utf8')
const instructions = sql
  .replace(/^\s*--.*$/gm, '')
  .split(/\n\s*\n/)
  .map((b) => b.trim())
  .filter(Boolean)

describe('migration 20261222090000_causes_mouvements_semences', () => {
  it('aucun bloc DO $$, chaque instruction finit par un point-virgule et n\'en contient qu\'un', () => {
    expect(sql).not.toMatch(/DO\s+\$\$/)
    for (const i of instructions) {
      expect(i.endsWith(';')).toBe(true)
      expect(i.split(';').length).toBe(2)
    }
  })
  it('colonnes ajoutées sans risque de rejeu, lot_id nullable, clé en SET NULL', () => {
    expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS "cause" TEXT/)
    expect(sql).toMatch(/ADD COLUMN IF NOT EXISTS "lot_numero" TEXT/)
    expect(sql).toMatch(/ALTER COLUMN "lot_id" DROP NOT NULL/)
    expect(sql).toMatch(/DROP CONSTRAINT IF EXISTS "mouvements_semences_lot_fk"/)
    expect(sql).toMatch(/ADD CONSTRAINT "mouvements_semences_lot_fk"[^;]*ON DELETE SET NULL/)
    expect(sql).not.toMatch(/ON DELETE RESTRICT/)
  })
  it('chaque reprise de données ne touche que les lignes sans cause', () => {
    const maj = instructions.filter((i) => /^UPDATE/.test(i))
    expect(maj.length).toBeGreaterThanOrEqual(7)
    for (const i of maj.filter((m) => /SET "cause"/.test(m))) expect(i).toMatch(/"cause" IS NULL/)
    for (const i of maj.filter((m) => /SET "lot_numero"/.test(m))) expect(i).toMatch(/"lot_numero" IS NULL/)
  })
})
