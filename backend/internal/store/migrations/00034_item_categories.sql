-- +goose Up
-- E9-09 (change secondary-categories, design D1): the other categories of an item. The table starts
-- empty and no row is rewritten; this migration advances no sequence, so that nothing is synced again.

-- The other categories of an item (RG-50, ADR-0052). The main one is items.category_id, never in
-- here; an item without a main category has no row. Both composite foreign keys tie the item and the
-- category to the same user (RG-90). Not synced on its own: the other categories travel inside their
-- item (secondary_category_ids).
CREATE TABLE item_categories (
    item_id     TEXT    NOT NULL,
    category_id INTEGER NOT NULL,
    user_id     TEXT    NOT NULL,
    PRIMARY KEY (item_id, category_id),
    FOREIGN KEY (item_id, user_id) REFERENCES items (id, user_id),
    FOREIGN KEY (category_id, user_id) REFERENCES categories (id, user_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX item_categories_category ON item_categories (user_id, category_id);
