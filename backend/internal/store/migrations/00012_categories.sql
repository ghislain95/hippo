-- +goose Up
-- E4-07 (change manage-categories): where a merged category went (docs/spec-v1.md, "Modèle de
-- données"; design D1, D2). Null for every existing row. This migration advances no sequence:
-- the column is not synced.

-- The category the row was merged into (RG-74): written once, by the merge, on the row it
-- deletes, and never changed after. Null for a live category and for one deleted by hand. The
-- purge keeps a tombstone another one points at. ALTER TABLE adds no composite foreign key: the
-- store only ever writes a category it read for the same user (RG-90).
ALTER TABLE categories ADD COLUMN merged_into_id INTEGER REFERENCES categories (id)
    CHECK (merged_into_id IS NULL OR (deleted_at IS NOT NULL AND merged_into_id <> id));
