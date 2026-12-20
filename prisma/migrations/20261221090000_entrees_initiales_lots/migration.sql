-- Journal de semences, brique B2d : ligne « Entrée initiale » de chaque lot.
-- Données seulement : `mouvements_semences.type` est une colonne TEXT (aucun enum),
-- donc aucune modification de schéma. Idempotente : un lot qui a déjà sa ligne
-- `entree:<id>` est ignoré (index unique user_id + cle). created_at reprend celui
-- du lot pour que l'entrée reste le mouvement le plus ancien du lot.
-- Retour arrière compatible : l'image précédente ignore le type `entree`.

INSERT INTO "mouvements_semences" ("id", "user_id", "lot_id", "variete_id", "date", "type", "variation", "reste_apres", "cle", "created_at")
SELECT gen_random_uuid()::text, l."user_id", l."id", l."variete_id", l."date_entree", 'entree', l."quantite_initiale", l."quantite_initiale", 'entree:' || l."id", l."created_at"
FROM "lots_semences" l
ON CONFLICT ("user_id", "cle") DO NOTHING;
