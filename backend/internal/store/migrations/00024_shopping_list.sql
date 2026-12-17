-- +goose Up
-- E7-05 (change shopping-list): the shopping list of a user (RG-109; docs/spec-v1.md, "Modèle de
-- données"; design D1). Two new tables; no row is touched. None is synced: the list is answered
-- whole, with no change_seq nor tombstone, and this migration advances no sequence.

-- What one recipe, or the user by hand, asks to buy. A line removed is deleted at once.
CREATE TABLE shopping_lines (
    seq          INTEGER PRIMARY KEY AUTOINCREMENT,         -- order of arrival, kept by an update
    id           TEXT    NOT NULL,                          -- ULID chosen by the app
    user_id      TEXT    NOT NULL REFERENCES users (id),
    -- The recipe of the line. No key to items: the line outlives its recipe (RG-79), whose title is
    -- copied, and must not block the purge of its tombstone.
    item_id      TEXT,
    recipe_title TEXT,
    portions     INTEGER CHECK (portions >= 1),             -- NULL: the fiche gives no single number (RG-108)
    factor       REAL    CHECK (factor > 0),                -- what the quantities of the fiche are multiplied by
    name         TEXT    NOT NULL,
    quantity     TEXT,                                      -- as the fiche gives it, before factor
    ticked       INTEGER NOT NULL CHECK (ticked IN (0, 1)),
    UNIQUE (user_id, id),                                   -- the same id of another user is another line (RG-90)
    -- A line typed by hand has no recipe at all.
    CHECK ((item_id IS NULL) = (recipe_title IS NULL) AND (item_id IS NULL) = (factor IS NULL)
        AND (item_id IS NOT NULL OR (portions IS NULL AND quantity IS NULL)))
) STRICT;

-- The changes applied in the last 30 days: one sent again is skipped (RG-102).
CREATE TABLE shopping_change_ids (
    user_id    TEXT NOT NULL REFERENCES users (id),
    id         TEXT NOT NULL,                               -- ULID chosen by the app
    applied_at TEXT NOT NULL,                               -- ISO 8601 UTC
    PRIMARY KEY (user_id, id)
) STRICT, WITHOUT ROWID;
