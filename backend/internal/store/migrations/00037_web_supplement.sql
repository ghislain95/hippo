-- +goose Up
-- E9-12 (change web-supplement, design D10 and D11, ADR-0055): what the AI finds on the web about a public
-- link, apart from its fiche, and what its web searches cost (RG-143). Seven empty columns and an empty
-- table; no row is rewritten and no sequence advances, so that no item is synced again.

-- {"sentences":[{"text":…,"sources":[{"site":…,"url":…}]}]}, NULL without any. One per item at most.
ALTER TABLE items ADD COLUMN web_supplement     TEXT CHECK (web_supplement IS NULL OR json_valid(web_supplement));
ALTER TABLE items ADD COLUMN web_text           TEXT NOT NULL DEFAULT ''; -- its sentences, for the search only
ALTER TABLE items ADD COLUMN web_searched_at    TEXT;
ALTER TABLE items ADD COLUMN web_model          TEXT;
ALTER TABLE items ADD COLUMN web_prompt_version INTEGER;
-- The analyzed_at whose search is over, NULL before any. Not synced: it draws no change_seq.
ALTER TABLE items ADD COLUMN web_analyzed_at    TEXT;
-- 1 once the user removed the supplement: the item is never searched again.
ALTER TABLE items ADD COLUMN web_removed        INTEGER NOT NULL DEFAULT 0 CHECK (web_removed IN (0, 1));

-- What each web search cost, the price of its searches included, at its highest possible cost until its
-- answer (RG-81).
CREATE TABLE web_calls (
    id            INTEGER PRIMARY KEY,
    user_id       TEXT    NOT NULL REFERENCES users (id),
    item_id       TEXT    NOT NULL,       -- no key: the cost outlives the item
    analyzed_at   TEXT    NOT NULL,       -- the analysis of this item that the search follows
    model         TEXT    NOT NULL,
    searches      INTEGER,                -- NULL until answered
    input_tokens  INTEGER,
    output_tokens INTEGER,
    cost_usd      REAL    NOT NULL CHECK (cost_usd >= 0),
    created_at    TEXT    NOT NULL
) STRICT;
CREATE INDEX web_calls_month ON web_calls (user_id, created_at);

-- The search finds the sentences of a supplement with the weight of the fiche: the six triggers of
-- 00008_reading.sql that index search_text are written again, and index web_text after it, in the same
-- column of items_fts. Nothing else of them changes, and items.search_text does not either. The index is
-- not rebuilt: every web_text is empty here.

DROP TRIGGER items_fts_ai;
-- +goose StatementBegin
CREATE TRIGGER items_fts_ai AFTER INSERT ON items
BEGIN
    INSERT INTO items_fts_rowids (item_id) VALUES (NEW.id);
    INSERT INTO items_fts (rowid, title, search_text, user_note, annotations, tags)
    SELECT m.fts_rowid, NEW.title, NEW.search_text || ' ' || NEW.web_text, NEW.user_note, NEW.annotations,
           (SELECT group_concat(t.name, ' ') FROM item_tags it
              JOIN tags t ON t.id = it.tag_id AND t.user_id = it.user_id
             WHERE it.item_id = NEW.id AND it.user_id = NEW.user_id AND t.deleted_at IS NULL)
      FROM items_fts_rowids m
     WHERE m.item_id = NEW.id AND NEW.deleted_at IS NULL;
END;
-- +goose StatementEnd

DROP TRIGGER items_fts_au;
-- +goose StatementBegin
CREATE TRIGGER items_fts_au AFTER UPDATE OF title, search_text, web_text, user_note, annotations, deleted_at ON items
WHEN OLD.title IS NOT NEW.title
  OR OLD.search_text IS NOT NEW.search_text
  OR OLD.web_text IS NOT NEW.web_text
  OR OLD.user_note IS NOT NEW.user_note
  OR OLD.annotations IS NOT NEW.annotations
  OR (OLD.deleted_at IS NULL) <> (NEW.deleted_at IS NULL)
BEGIN
    DELETE FROM items_fts
     WHERE OLD.deleted_at IS NULL
       AND rowid = (SELECT fts_rowid FROM items_fts_rowids WHERE item_id = OLD.id);
    INSERT INTO items_fts (rowid, title, search_text, user_note, annotations, tags)
    SELECT m.fts_rowid, NEW.title, NEW.search_text || ' ' || NEW.web_text, NEW.user_note, NEW.annotations,
           (SELECT group_concat(t.name, ' ') FROM item_tags it
              JOIN tags t ON t.id = it.tag_id AND t.user_id = it.user_id
             WHERE it.item_id = NEW.id AND it.user_id = NEW.user_id AND t.deleted_at IS NULL)
      FROM items_fts_rowids m
     WHERE m.item_id = NEW.id AND NEW.deleted_at IS NULL;
END;
-- +goose StatementEnd

DROP TRIGGER items_fts_tag_ai;
-- +goose StatementBegin
CREATE TRIGGER items_fts_tag_ai AFTER INSERT ON item_tags
BEGIN
    DELETE FROM items_fts
     WHERE rowid IN (SELECT m.fts_rowid FROM items_fts_rowids m JOIN items i ON i.id = m.item_id
                      WHERE m.item_id = NEW.item_id AND i.user_id = NEW.user_id AND i.deleted_at IS NULL);
    INSERT INTO items_fts (rowid, title, search_text, user_note, annotations, tags)
    SELECT m.fts_rowid, i.title, i.search_text || ' ' || i.web_text, i.user_note, i.annotations,
           (SELECT group_concat(t.name, ' ') FROM item_tags it
              JOIN tags t ON t.id = it.tag_id AND t.user_id = it.user_id
             WHERE it.item_id = i.id AND it.user_id = i.user_id AND t.deleted_at IS NULL)
      FROM items i JOIN items_fts_rowids m ON m.item_id = i.id
     WHERE i.id = NEW.item_id AND i.user_id = NEW.user_id AND i.deleted_at IS NULL;
END;
-- +goose StatementEnd

DROP TRIGGER items_fts_tag_ad;
-- +goose StatementBegin
CREATE TRIGGER items_fts_tag_ad AFTER DELETE ON item_tags
BEGIN
    DELETE FROM items_fts
     WHERE rowid IN (SELECT m.fts_rowid FROM items_fts_rowids m JOIN items i ON i.id = m.item_id
                      WHERE m.item_id = OLD.item_id AND i.user_id = OLD.user_id AND i.deleted_at IS NULL);
    INSERT INTO items_fts (rowid, title, search_text, user_note, annotations, tags)
    SELECT m.fts_rowid, i.title, i.search_text || ' ' || i.web_text, i.user_note, i.annotations,
           (SELECT group_concat(t.name, ' ') FROM item_tags it
              JOIN tags t ON t.id = it.tag_id AND t.user_id = it.user_id
             WHERE it.item_id = i.id AND it.user_id = i.user_id AND t.deleted_at IS NULL)
      FROM items i JOIN items_fts_rowids m ON m.item_id = i.id
     WHERE i.id = OLD.item_id AND i.user_id = OLD.user_id AND i.deleted_at IS NULL;
END;
-- +goose StatementEnd

DROP TRIGGER items_fts_tag_au;
-- +goose StatementBegin
CREATE TRIGGER items_fts_tag_au AFTER UPDATE ON item_tags
BEGIN
    DELETE FROM items_fts
     WHERE rowid IN (SELECT m.fts_rowid FROM items_fts_rowids m JOIN items i ON i.id = m.item_id
                      WHERE i.deleted_at IS NULL
                        AND ((m.item_id = OLD.item_id AND i.user_id = OLD.user_id)
                          OR (m.item_id = NEW.item_id AND i.user_id = NEW.user_id)));
    INSERT INTO items_fts (rowid, title, search_text, user_note, annotations, tags)
    SELECT m.fts_rowid, i.title, i.search_text || ' ' || i.web_text, i.user_note, i.annotations,
           (SELECT group_concat(t.name, ' ') FROM item_tags it
              JOIN tags t ON t.id = it.tag_id AND t.user_id = it.user_id
             WHERE it.item_id = i.id AND it.user_id = i.user_id AND t.deleted_at IS NULL)
      FROM items i JOIN items_fts_rowids m ON m.item_id = i.id
     WHERE i.deleted_at IS NULL
       AND ((i.id = OLD.item_id AND i.user_id = OLD.user_id)
         OR (i.id = NEW.item_id AND i.user_id = NEW.user_id));
END;
-- +goose StatementEnd

DROP TRIGGER items_fts_tags_au;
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
    SELECT m.fts_rowid, i.title, i.search_text || ' ' || i.web_text, i.user_note, i.annotations,
           (SELECT group_concat(t.name, ' ') FROM item_tags it2
              JOIN tags t ON t.id = it2.tag_id AND t.user_id = it2.user_id
             WHERE it2.item_id = i.id AND it2.user_id = i.user_id AND t.deleted_at IS NULL)
      FROM item_tags it
      JOIN items i ON i.id = it.item_id AND i.user_id = it.user_id
      JOIN items_fts_rowids m ON m.item_id = i.id
     WHERE it.tag_id = NEW.id AND it.user_id = NEW.user_id AND i.deleted_at IS NULL;
END;
-- +goose StatementEnd
