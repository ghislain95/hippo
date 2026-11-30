-- +goose Up
-- The search index, the database epoch and the read indexes of the library (docs/spec-v1.md,
-- "Modèle de données"). Stories E4-01, E4-02 and E4-09, change read-api (design D1, D2, D3,
-- D7, D14).
--
-- The triggers below are the only triggers of the schema. They keep the search index exact
-- inside the transaction of every write, and never read nor write sync_sequence or change_seq:
-- the index is not synced, so a write of the index is no change for the app, and the sequence
-- keeps a single writer, internal/store/sequence.go. This migration advances no sequence:
-- nothing synced changes.

-- One row per item, live or deleted, created with the item and removed with it. Its INTEGER
-- PRIMARY KEY is the rowid of the item's row in items_fts. VACUUM, VACUUM INTO (every backup)
-- and a table rebuild keep an explicit INTEGER PRIMARY KEY, not the implicit rowid of items,
-- whose primary key is TEXT. No user_id: an index structure of items, never read alone.
CREATE TABLE items_fts_rowids (
    fts_rowid INTEGER PRIMARY KEY,
    item_id   TEXT NOT NULL UNIQUE
) STRICT;

-- Contentless: the index keeps the tokens and the sizes bm25 needs, not a second copy of the
-- text, and rows are deleted by rowid (contentless_delete). One row exactly per live item.
-- Case and accents are folded for the index and the query alike (RG-95, ADR-0024).
CREATE VIRTUAL TABLE items_fts USING fts5(
    title, search_text, user_note, annotations, tags,
    content = '', contentless_delete = 1,
    tokenize = 'unicode61 remove_diacritics 2'
);

-- Fill from the existing rows, before the triggers exist, so that nothing is indexed twice.
INSERT INTO items_fts_rowids (item_id) SELECT id FROM items ORDER BY id;

INSERT INTO items_fts (rowid, title, search_text, user_note, annotations, tags)
SELECT m.fts_rowid, i.title, i.search_text, i.user_note, i.annotations,
       (SELECT group_concat(t.name, ' ') FROM item_tags it
          JOIN tags t ON t.id = it.tag_id AND t.user_id = it.user_id
         WHERE it.item_id = i.id AND it.user_id = i.user_id AND t.deleted_at IS NULL)
  FROM items i JOIN items_fts_rowids m ON m.item_id = i.id
 WHERE i.deleted_at IS NULL;

-- A new item gets its map row, and its index row when it is live.
-- +goose StatementBegin
CREATE TRIGGER items_fts_ai AFTER INSERT ON items
BEGIN
    INSERT INTO items_fts_rowids (item_id) VALUES (NEW.id);
    INSERT INTO items_fts (rowid, title, search_text, user_note, annotations, tags)
    SELECT m.fts_rowid, NEW.title, NEW.search_text, NEW.user_note, NEW.annotations,
           (SELECT group_concat(t.name, ' ') FROM item_tags it
              JOIN tags t ON t.id = it.tag_id AND t.user_id = it.user_id
             WHERE it.item_id = NEW.id AND it.user_id = NEW.user_id AND t.deleted_at IS NULL)
      FROM items_fts_rowids m
     WHERE m.item_id = NEW.id AND NEW.deleted_at IS NULL;
END;
-- +goose StatementEnd

-- A write of a searched field, or a deletion, refreshes the item's row. The WHEN clause keeps a
-- write that changes nothing searched (status, privacy, read progress, dates) off the index:
-- the nightly batch and the follow-up write items often.
-- +goose StatementBegin
CREATE TRIGGER items_fts_au AFTER UPDATE OF title, search_text, user_note, annotations, deleted_at ON items
WHEN OLD.title IS NOT NEW.title
  OR OLD.search_text IS NOT NEW.search_text
  OR OLD.user_note IS NOT NEW.user_note
  OR OLD.annotations IS NOT NEW.annotations
  OR (OLD.deleted_at IS NULL) <> (NEW.deleted_at IS NULL)
BEGIN
    DELETE FROM items_fts
     WHERE OLD.deleted_at IS NULL
       AND rowid = (SELECT fts_rowid FROM items_fts_rowids WHERE item_id = OLD.id);
    INSERT INTO items_fts (rowid, title, search_text, user_note, annotations, tags)
    SELECT m.fts_rowid, NEW.title, NEW.search_text, NEW.user_note, NEW.annotations,
           (SELECT group_concat(t.name, ' ') FROM item_tags it
              JOIN tags t ON t.id = it.tag_id AND t.user_id = it.user_id
             WHERE it.item_id = NEW.id AND it.user_id = NEW.user_id AND t.deleted_at IS NULL)
      FROM items_fts_rowids m
     WHERE m.item_id = NEW.id AND NEW.deleted_at IS NULL;
END;
-- +goose StatementEnd

-- A purged item (E4-05) leaves the index and the map.
-- +goose StatementBegin
CREATE TRIGGER items_fts_ad AFTER DELETE ON items
BEGIN
    DELETE FROM items_fts
     WHERE OLD.deleted_at IS NULL
       AND rowid = (SELECT fts_rowid FROM items_fts_rowids WHERE item_id = OLD.id);
    DELETE FROM items_fts_rowids WHERE item_id = OLD.id;
END;
-- +goose StatementEnd

-- A tag attached to a live item refreshes its row.
-- +goose StatementBegin
CREATE TRIGGER items_fts_tag_ai AFTER INSERT ON item_tags
BEGIN
    DELETE FROM items_fts
     WHERE rowid IN (SELECT m.fts_rowid FROM items_fts_rowids m JOIN items i ON i.id = m.item_id
                      WHERE m.item_id = NEW.item_id AND i.user_id = NEW.user_id AND i.deleted_at IS NULL);
    INSERT INTO items_fts (rowid, title, search_text, user_note, annotations, tags)
    SELECT m.fts_rowid, i.title, i.search_text, i.user_note, i.annotations,
           (SELECT group_concat(t.name, ' ') FROM item_tags it
              JOIN tags t ON t.id = it.tag_id AND t.user_id = it.user_id
             WHERE it.item_id = i.id AND it.user_id = i.user_id AND t.deleted_at IS NULL)
      FROM items i JOIN items_fts_rowids m ON m.item_id = i.id
     WHERE i.id = NEW.item_id AND i.user_id = NEW.user_id AND i.deleted_at IS NULL;
END;
-- +goose StatementEnd

-- A tag detached from a live item refreshes its row.
-- +goose StatementBegin
CREATE TRIGGER items_fts_tag_ad AFTER DELETE ON item_tags
BEGIN
    DELETE FROM items_fts
     WHERE rowid IN (SELECT m.fts_rowid FROM items_fts_rowids m JOIN items i ON i.id = m.item_id
                      WHERE m.item_id = OLD.item_id AND i.user_id = OLD.user_id AND i.deleted_at IS NULL);
    INSERT INTO items_fts (rowid, title, search_text, user_note, annotations, tags)
    SELECT m.fts_rowid, i.title, i.search_text, i.user_note, i.annotations,
           (SELECT group_concat(t.name, ' ') FROM item_tags it
              JOIN tags t ON t.id = it.tag_id AND t.user_id = it.user_id
             WHERE it.item_id = i.id AND it.user_id = i.user_id AND t.deleted_at IS NULL)
      FROM items i JOIN items_fts_rowids m ON m.item_id = i.id
     WHERE i.id = OLD.item_id AND i.user_id = OLD.user_id AND i.deleted_at IS NULL;
END;
-- +goose StatementEnd

-- No writer updates item_tags today: an update refreshes the old and the new item, as
-- insurance.
-- +goose StatementBegin
CREATE TRIGGER items_fts_tag_au AFTER UPDATE ON item_tags
BEGIN
    DELETE FROM items_fts
     WHERE rowid IN (SELECT m.fts_rowid FROM items_fts_rowids m JOIN items i ON i.id = m.item_id
                      WHERE i.deleted_at IS NULL
                        AND ((m.item_id = OLD.item_id AND i.user_id = OLD.user_id)
                          OR (m.item_id = NEW.item_id AND i.user_id = NEW.user_id)));
    INSERT INTO items_fts (rowid, title, search_text, user_note, annotations, tags)
    SELECT m.fts_rowid, i.title, i.search_text, i.user_note, i.annotations,
           (SELECT group_concat(t.name, ' ') FROM item_tags it
              JOIN tags t ON t.id = it.tag_id AND t.user_id = it.user_id
             WHERE it.item_id = i.id AND it.user_id = i.user_id AND t.deleted_at IS NULL)
      FROM items i JOIN items_fts_rowids m ON m.item_id = i.id
     WHERE i.deleted_at IS NULL
       AND ((i.id = OLD.item_id AND i.user_id = OLD.user_id)
         OR (i.id = NEW.item_id AND i.user_id = NEW.user_id));
END;
-- +goose StatementEnd

-- A tag renamed, deleted or restored refreshes every live item carrying it, in one statement
-- each.
-- +goose StatementBegin
CREATE TRIGGER items_fts_tags_au AFTER UPDATE OF name, deleted_at ON tags
WHEN OLD.name IS NOT NEW.name
  OR (OLD.deleted_at IS NULL) <> (NEW.deleted_at IS NULL)
BEGIN
    DELETE FROM items_fts
     WHERE rowid IN (SELECT m.fts_rowid FROM item_tags it
                       JOIN items i ON i.id = it.item_id AND i.user_id = it.user_id
                       JOIN items_fts_rowids m ON m.item_id = i.id
                      WHERE it.tag_id = NEW.id AND it.user_id = NEW.user_id AND i.deleted_at IS NULL);
    INSERT INTO items_fts (rowid, title, search_text, user_note, annotations, tags)
    SELECT m.fts_rowid, i.title, i.search_text, i.user_note, i.annotations,
           (SELECT group_concat(t.name, ' ') FROM item_tags it2
              JOIN tags t ON t.id = it2.tag_id AND t.user_id = it2.user_id
             WHERE it2.item_id = i.id AND it2.user_id = i.user_id AND t.deleted_at IS NULL)
      FROM item_tags it
      JOIN items i ON i.id = it.item_id AND i.user_id = it.user_id
      JOIN items_fts_rowids m ON m.item_id = i.id
     WHERE it.tag_id = NEW.id AND it.user_id = NEW.user_id AND i.deleted_at IS NULL;
END;
-- +goose StatementEnd

-- The epoch names this life of the database: 128 random bits, never written again by the
-- service. Every backup writes a new one into its copy only, so that a restored database
-- refuses the sync tokens of the live one (RG-98). Database-wide like sync_sequence: no
-- user_id.
CREATE TABLE database_epoch (
    id    INTEGER PRIMARY KEY CHECK (id = 1),
    value TEXT NOT NULL
) STRICT;

INSERT INTO database_epoch (id, value) VALUES (1, lower(hex(randomblob(16))));

-- The library, newest first, and its keyset (partial: every list query reads live items only).
CREATE INDEX items_user_created ON items (user_id, created_at, id) WHERE deleted_at IS NULL;

-- The category filter of the library.
CREATE INDEX items_user_category ON items (user_id, category_id);
