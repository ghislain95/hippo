-- +goose Up
-- The category palette (change category-palette, design D3 to D5): each starting root that is
-- still live, a root, active, without a colour of its own, bearing exactly its starting name and
-- seeded with the starting tree (created_at = its user's categories_seeded_at) gets its palette
-- colour, the light colour of app/src/ui/categoryPalette.ts. A root renamed (case included),
-- moved, deleted, merged, coloured by the user, or created later under a starting name keeps its
-- colour. Data only: no table, column, index or constraint changes.
--
-- Database-wide, like the other migrations and fillCategoryKeys: every user's categories. Each
-- join between rows ties the user (the root by r.user_id = c.user_id, the seeding date by
-- u.id = categories.user_id), so that no user's rows colour or advance another's (RG-90).
--
-- Exception to "only nextChangeSeq writes sync_sequence" (internal/store/sequence.go), as in
-- 00006_analysis.sql: a migration is SQL only (ADR-0032), so the sequence advances here, one
-- value per category whose displayed colour changes, after its current value and in the order of
-- the ids, then sync_sequence by their count; the next incremental sync answers them (ADR-0035).
-- They are the live categories, of every user, without a colour of their own whose root has
-- none either (or a root): before, they displayed the old default #3A5BC7; after, a palette
-- colour or the new default #3F71D3. Read before any write. Nothing else is written: not
-- purged_through, not the database epoch, no other column, no other table.

CREATE TEMP TABLE category_palette (name TEXT PRIMARY KEY, color TEXT NOT NULL) STRICT;
INSERT INTO category_palette (name, color) VALUES
    ('Dev', '#3F71D3'), ('IA', '#895FC9'), ('Infra & DevOps', '#088187'),
    ('Actu tech', '#667789'), ('Maison & quotidien', '#946F04'), ('Cuisine', '#BC5805'),
    ('Plantes', '#32851B'), ('Jeux vidéo', '#AD52A7'), ('Voyages & sorties', '#C64955');

-- The categories whose displayed colour changes (design D4), on the state before any write;
-- seq_offset = 1..N in id order.
CREATE TEMP TABLE category_palette_changes (id INTEGER PRIMARY KEY, seq_offset INTEGER NOT NULL UNIQUE) STRICT;
INSERT INTO category_palette_changes (id, seq_offset)
SELECT c.id, ROW_NUMBER() OVER (ORDER BY c.id)
  FROM categories c LEFT JOIN categories r ON r.id = c.parent_id AND r.user_id = c.user_id
 WHERE c.deleted_at IS NULL AND c.color IS NULL AND r.color IS NULL;

-- The starting roots that get their colour (design D3).
UPDATE categories
   SET color = (SELECT p.color FROM category_palette p WHERE p.name = categories.name)
 WHERE deleted_at IS NULL AND parent_id IS NULL AND color IS NULL AND status = 'active'
   AND name IN (SELECT name FROM category_palette)
   AND created_at = (SELECT u.categories_seeded_at FROM users u WHERE u.id = categories.user_id);

-- One value per changed row, after the current sequence, then the sequence itself.
UPDATE categories
   SET change_seq = (SELECT value FROM sync_sequence WHERE id = 1)
                  + (SELECT x.seq_offset FROM category_palette_changes x WHERE x.id = categories.id),
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE id IN (SELECT id FROM category_palette_changes);
UPDATE sync_sequence SET value = value + (SELECT COUNT(*) FROM category_palette_changes)
 WHERE id = 1 AND EXISTS (SELECT 1 FROM category_palette_changes);

DROP TABLE category_palette_changes;
DROP TABLE category_palette;
