-- Journal de semences, brique A : lots d'entrée. Additive et idempotente : une
-- table nouvelle, aucune colonne existante modifiée ni supprimée. L'image
-- précédente ne lit pas cette table : retour arrière compatible.

-- CreateTable
CREATE TABLE IF NOT EXISTS "lots_semences" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "variete_id" TEXT NOT NULL,
    "fournisseur_id" TEXT,
    "origine" TEXT NOT NULL,
    "numero_lot" TEXT,
    "reference" TEXT,
    "date_entree" DATE NOT NULL,
    "quantite_initiale" INTEGER NOT NULL,
    "quantite_restante" INTEGER NOT NULL,
    "prix_total" DOUBLE PRECISION,
    "viabilite_mois" INTEGER,
    "date_limite" DATE,
    "bio" BOOLEAN NOT NULL DEFAULT false,
    "non_traite" BOOLEAN NOT NULL DEFAULT false,
    "enrobe" BOOLEAN NOT NULL DEFAULT false,
    "traitement" TEXT,
    "notes" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lots_semences_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "lots_semences_user_id_variete_id_idx" ON "lots_semences"("user_id", "variete_id");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "lots_semences_user_id_date_limite_idx" ON "lots_semences"("user_id", "date_limite");

-- AddForeignKey
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lots_semences_user_id_fkey' AND conrelid = 'lots_semences'::regclass) THEN
  ALTER TABLE "lots_semences" ADD CONSTRAINT "lots_semences_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
END IF; END $$;

-- AddForeignKey
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lots_semences_variete_id_fkey' AND conrelid = 'lots_semences'::regclass) THEN
  ALTER TABLE "lots_semences" ADD CONSTRAINT "lots_semences_variete_id_fkey" FOREIGN KEY ("variete_id") REFERENCES "varietes"("variete") ON DELETE CASCADE ON UPDATE CASCADE;
END IF; END $$;

-- AddForeignKey
DO $$ BEGIN IF NOT EXISTS (SELECT 1 FROM pg_constraint WHERE conname = 'lots_semences_fournisseur_id_fkey' AND conrelid = 'lots_semences'::regclass) THEN
  ALTER TABLE "lots_semences" ADD CONSTRAINT "lots_semences_fournisseur_id_fkey" FOREIGN KEY ("fournisseur_id") REFERENCES "fournisseurs"("fournisseur") ON DELETE SET NULL ON UPDATE CASCADE;
END IF; END $$;

-- Reprise : chaque nombre de graines déjà saisi devient un lot « reprise », une
-- seule fois. Identifiant déterministe (reprise_ + id de la ligne de stock) et
-- garde « aucun lot pour ce couple utilisateur/variété » : rejouée, elle
-- n'insère rien de plus. Le stock affiché n'est pas modifié (le lot reprend
-- exactement sa valeur).
INSERT INTO "lots_semences" (
    "id", "user_id", "variete_id", "origine", "date_entree",
    "quantite_initiale", "quantite_restante", "notes", "updated_at"
)
SELECT
    'reprise_' || usv."id"::text,
    usv."user_id",
    usv."variete_id",
    'reprise',
    COALESCE(usv."date_stock"::date, CURRENT_DATE),
    usv."stock_nb_graines",
    usv."stock_nb_graines",
    'Reprise du stock saisi avant les lots.',
    CURRENT_TIMESTAMP
FROM "user_stock_varietes" usv
WHERE usv."stock_nb_graines" > 0
  AND NOT EXISTS (
    SELECT 1 FROM "lots_semences" l
    WHERE l."user_id" = usv."user_id" AND l."variete_id" = usv."variete_id"
  )
ON CONFLICT ("id") DO NOTHING;
