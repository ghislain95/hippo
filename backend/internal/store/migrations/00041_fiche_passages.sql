-- +goose Up
-- E7-08 (change fiche-passages, design D1 and D5, ADR-0062): what a user changes, annotates, adds and
-- removes in a fiche, beside the one of Hippo, which never changes (RG-164). Two empty columns; no row is
-- rewritten and no sequence advances, so that no item is synced again.

-- [{"id":…,"change":…,"analyzed_at":…,"path":…,"hippo_text":…,"hippo_quantity":…,"text":…,"quantity":…}], in
-- the order of their last write, NULL without any.
ALTER TABLE items ADD COLUMN passages   TEXT CHECK (passages IS NULL OR json_valid(passages));
-- The flat text of the fiche as its user reads it, NULL without passages: for the search only. It holds the
-- words of the user: nothing that prepares what leaves for an AI service or the web reads it (RG-12).
ALTER TABLE items ADD COLUMN shown_text TEXT;

-- The search reads the version of the user: the six triggers of 00037_web_supplement.sql are written again,
-- and index shown_text instead of search_text for an item that has one, in the same column of items_fts.
-- Nothing else of them changes. The index is not rebuilt: every shown_text is NULL here.

DROP TRIGGER items_fts_ai;
-- +goose StatementBegin
CREATE TRIGGER items_fts_ai AFTER INSERT ON items
BEGIN
    INSERT INTO items_fts_rowids (item_id) VALUES (NEW.id);
    INSERT INTO items_fts (rowid, title, search_text, user_note, annotations, tags)
    SELECT m.fts_rowid, NEW.title, COALESCE(NEW.shown_text, NEW.search_text) || ' ' || NEW.web_text, NEW.user_note, NEW.annotations,
           (SELECT group_concat(t.name, ' ') FROM item_tags it
              JOIN tags t ON t.id = it.tag_id AND t.user_id = it.user_id
             WHERE it.item_id = NEW.id AND it.user_id = NEW.user_id AND t.deleted_at IS NULL)
      FROM items_fts_rowids m
     WHERE m.item_id = NEW.id AND NEW.deleted_at IS NULL;
END;
-- +goose StatementEnd

DROP TRIGGER items_fts_au;
-- +goose StatementBegin
CREATE TRIGGER items_fts_au AFTER UPDATE OF title, search_text, shown_text, web_text, user_note, annotations, deleted_at ON items
WHEN OLD.title IS NOT NEW.title
  OR OLD.search_text IS NOT NEW.search_text
  OR OLD.shown_text IS NOT NEW.shown_text
  OR OLD.web_text IS NOT NEW.web_text
  OR OLD.user_note IS NOT NEW.user_note
  OR OLD.annotations IS NOT NEW.annotations
  OR (OLD.deleted_at IS NULL) <> (NEW.deleted_at IS NULL)
BEGIN
    DELETE FROM items_fts
     WHERE OLD.deleted_at IS NULL
       AND rowid = (SELECT fts_rowid FROM items_fts_rowids WHERE item_id = OLD.id);
    INSERT INTO items_fts (rowid, title, search_text, user_note, annotations, tags)
    SELECT m.fts_rowid, NEW.title, COALESCE(NEW.shown_text, NEW.search_text) || ' ' || NEW.web_text, NEW.user_note, NEW.annotations,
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
    SELECT m.fts_rowid, i.title, COALESCE(i.shown_text, i.search_text) || ' ' || i.web_text, i.user_note, i.annotations,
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
    SELECT m.fts_rowid, i.title, COALESCE(i.shown_text, i.search_text) || ' ' || i.web_text, i.user_note, i.annotations,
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
    SELECT m.fts_rowid, i.title, COALESCE(i.shown_text, i.search_text) || ' ' || i.web_text, i.user_note, i.annotations,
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
    SELECT m.fts_rowid, i.title, COALESCE(i.shown_text, i.search_text) || ' ' || i.web_text, i.user_note, i.annotations,
           (SELECT group_concat(t.name, ' ') FROM item_tags it2
              JOIN tags t ON t.id = it2.tag_id AND t.user_id = it2.user_id
             WHERE it2.item_id = i.id AND it2.user_id = i.user_id AND t.deleted_at IS NULL)
      FROM item_tags it
      JOIN items i ON i.id = it.item_id AND i.user_id = it.user_id
      JOIN items_fts_rowids m ON m.item_id = i.id
     WHERE it.tag_id = NEW.id AND it.user_id = NEW.user_id AND i.deleted_at IS NULL;
END;
-- +goose StatementEnd
