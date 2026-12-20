-- Journal de semences, brique B : mouvements de stock. Additive et idempotente :
-- une table nouvelle, aucune colonne existante modifiée ni supprimée. L'image
-- précédente ne lit pas cette table : retour arrière compatible.

-- CreateTable
CREATE TABLE IF NOT EXISTS "mouvements_semences" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "lot_id" TEXT NOT NULL,
    "variete_id" TEXT NOT NULL,
    "date" DATE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "type" TEXT NOT NULL,
    "variation" INTEGER NOT NULL,
    "reste_apres" INTEGER NOT NULL,
    "motif" TEXT,
    "notes" TEXT,
    "cle" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mouvements_semences_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "mouvements_semences_user_cle_key" ON "mouvements_semences"("user_id", "cle");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "mouvements_semences_user_date_idx" ON "mouvements_semences"("user_id", "date");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "mouvements_semences_lot_idx" ON "mouvements_semences"("lot_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "mouvements_semences_user_variete_idx" ON "mouvements_semences"("user_id", "variete_id");

-- AddForeignKey
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mouvements_semences_user_fk' AND conrelid = 'mouvements_semences'::regclass) THEN
  ALTER TABLE "mouvements_semences" ADD CONSTRAINT "mouvements_semences_user_fk" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
END IF; END $$;

-- AddForeignKey
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'mouvements_semences_lot_fk' AND conrelid = 'mouvements_semences'::regclass) THEN
  ALTER TABLE "mouvements_semences" ADD CONSTRAINT "mouvements_semences_lot_fk" FOREIGN KEY ("lot_id") REFERENCES "lots_semences"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
END IF; END $$;
