-- Journal de semences, lot B3 : causes structurées des ajustements et des pertes,
-- et mouvements conservés quand leur lot est supprimé. Additive et idempotente :
-- deux colonnes nullables, lot_id devient nullable, la clé étrangère du lot passe
-- de RESTRICT à SET NULL. Chaque instruction est rejouable (les UPDATE ne touchent
-- que les lignes sans cause ou sans numéro). L'image précédente ignore les
-- nouvelles colonnes ; elle ne supprime plus de lot avec historique (retour arrière compatible).
-- Aujourd'hui le motif choisi d'un ajustement est stocké en toutes lettres dans
-- `motif` (« Recomptage », « Perte ou moisissure », « Germination ratée »,
-- « Erreur de saisie », « Autre ») et la précision libre dans `notes`.

-- AlterTable
ALTER TABLE "mouvements_semences" ADD COLUMN IF NOT EXISTS "cause" TEXT;

-- AlterTable
ALTER TABLE "mouvements_semences" ADD COLUMN IF NOT EXISTS "lot_numero" TEXT;

-- AlterTable
ALTER TABLE "mouvements_semences" ALTER COLUMN "lot_id" DROP NOT NULL;

-- DropForeignKey
ALTER TABLE "mouvements_semences" DROP CONSTRAINT IF EXISTS "mouvements_semences_lot_fk";

-- AddForeignKey
ALTER TABLE "mouvements_semences" ADD CONSTRAINT "mouvements_semences_lot_fk" FOREIGN KEY ("lot_id") REFERENCES "lots_semences"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Reprise : numéro du lot recopié pour l'affichage après suppression du lot
UPDATE "mouvements_semences" m SET "lot_numero" = l."numero_lot" FROM "lots_semences" l WHERE m."lot_id" = l."id" AND m."lot_numero" IS NULL AND l."numero_lot" IS NOT NULL;

-- Reprise : motifs choisis dans l'ancienne liste. Le libellé devient la cause et
-- n'est pas gardé dans le champ libre (il serait affiché deux fois) ; la précision reste dans `notes`.
UPDATE "mouvements_semences" SET "cause" = 'recomptage', "motif" = NULL WHERE "cause" IS NULL AND "type" = 'ajustement' AND "motif" = 'Recomptage';

UPDATE "mouvements_semences" SET "cause" = 'moisissure_humidite', "motif" = NULL WHERE "cause" IS NULL AND "type" = 'ajustement' AND "motif" = 'Perte ou moisissure';

UPDATE "mouvements_semences" SET "cause" = 'germination_ratee', "motif" = NULL WHERE "cause" IS NULL AND "type" = 'ajustement' AND "motif" = 'Germination ratée';

UPDATE "mouvements_semences" SET "cause" = 'erreur_saisie', "motif" = NULL WHERE "cause" IS NULL AND "type" = 'ajustement' AND "motif" = 'Erreur de saisie';

UPDATE "mouvements_semences" SET "cause" = 'autre', "motif" = NULL WHERE "cause" IS NULL AND "type" = 'ajustement' AND "motif" = 'Autre';

-- Reprise : tout autre ajustement ou perte (texte libre, ou sans motif) devient « autre », le texte reste dans `motif`
UPDATE "mouvements_semences" SET "cause" = 'autre' WHERE "cause" IS NULL AND "type" IN ('ajustement', 'perte');
