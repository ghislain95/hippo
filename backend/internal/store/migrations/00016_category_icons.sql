-- +goose Up
-- The icon of a category (change category-icons, RG-130): a key of CategoryIcon in
-- api/openapi.yaml, NULL when the category shows the one it inherits. No CHECK on the list: it
-- would be a second copy of the enum, to migrate at each key added; the server checks a key before
-- it writes it (design D2, D3).
--
-- Each starting category of before 16 December 2026 that is still live, active, bearing exactly its
-- starting name and seeded with the starting tree (created_at = its user's categories_seeded_at)
-- gets its icon, wherever the user moved it (design D4). A category renamed (case included),
-- deleted, merged, or created later under a starting name gets none. Nothing is renamed nor moved.
--
-- Database-wide, like the other migrations: every user's categories. Each join between rows ties
-- the user (the seeding date by u.id = categories.user_id, a category below by s.user_id =
-- shown.user_id), so that no user's rows give another's an icon or advance them (RG-90).
--
-- Exception to "only nextChangeSeq writes sync_sequence" (internal/store/sequence.go), as in
-- 00006_analysis.sql and 00014_category_palette.sql: a migration is SQL only (ADR-0032), so the
-- sequence advances here, one value per category that now displays an icon, after its current value
-- and in the order of the ids, then sync_sequence by their count; the next incremental sync answers
-- them (ADR-0035). They are the categories above and every live category below them, at any depth:
-- before, every category displayed the folder. Nothing else is written: not purged_through, not the
-- database epoch, no other column, no other table.
ALTER TABLE categories ADD COLUMN icon TEXT;

CREATE TEMP TABLE category_icons (name TEXT PRIMARY KEY, icon TEXT NOT NULL) STRICT;
INSERT INTO category_icons (name, icon) VALUES
    ('Dev', 'code'), ('Java & Spring', 'cup'), ('Bases de données', 'database'),
    ('Front & mobile', 'smartphone'), ('Architecture & pratiques', 'layers'),
    ('IA', 'sparkles'), ('Outils & agents', 'magic_wand'), ('Modèles', 'brain'),
    ('Usages au quotidien', 'person'),
    ('Infra & DevOps', 'server'), ('Conteneurs & orchestration', 'package'), ('CI/CD', 'cycle'),
    ('Cloud', 'cloud'), ('Auto-hébergement', 'hard_drive'),
    ('Actu tech', 'newspaper'),
    ('Maison & quotidien', 'house'), ('Ménage', 'bubbles'), ('Bricolage', 'hammer'),
    ('Astuces pratiques', 'light_bulb'),
    ('Cuisine', 'cutlery'), ('Plantes', 'leaf'), ('Jeux vidéo', 'game_controller'),
    ('Voyages & sorties', 'airplane'), ('Lille', 'map_pin');

UPDATE categories
   SET icon = (SELECT i.icon FROM category_icons i WHERE i.name = categories.name)
 WHERE deleted_at IS NULL AND status = 'active'
   AND name IN (SELECT name FROM category_icons)
   AND created_at = (SELECT u.categories_seeded_at FROM users u WHERE u.id = categories.user_id);

-- The categories that now display an icon, their own or one they inherit; seq_offset = 1..N in id
-- order. UNION without a column for the depth: a row already seen is dropped, so a loop ends.
CREATE TEMP TABLE category_icon_changes (id INTEGER PRIMARY KEY, seq_offset INTEGER NOT NULL UNIQUE) STRICT;
INSERT INTO category_icon_changes (id, seq_offset)
WITH RECURSIVE shown(id, user_id) AS (
    SELECT id, user_id FROM categories WHERE icon IS NOT NULL
    UNION
    SELECT s.id, s.user_id
      FROM shown JOIN categories s ON s.parent_id = shown.id AND s.user_id = shown.user_id
     WHERE s.deleted_at IS NULL)
SELECT id, ROW_NUMBER() OVER (ORDER BY id) FROM shown;

-- One value per changed row, after the current sequence, then the sequence itself.
UPDATE categories
   SET change_seq = (SELECT value FROM sync_sequence WHERE id = 1)
                  + (SELECT x.seq_offset FROM category_icon_changes x WHERE x.id = categories.id),
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE id IN (SELECT id FROM category_icon_changes);
UPDATE sync_sequence SET value = value + (SELECT COUNT(*) FROM category_icon_changes)
 WHERE id = 1 AND EXISTS (SELECT 1 FROM category_icon_changes);

DROP TABLE category_icon_changes;
DROP TABLE category_icons;
