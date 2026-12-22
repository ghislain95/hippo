-- +goose Up
-- E10-04 (change item-covers): the cover of a link, the reduced copy of the image its page gives
-- (RG-147; design D1). One new table, no row written and no sequence advanced, so that no item is
-- synced again.

-- One row per link whose cover was looked for; no row: never looked at, the nightly catch-up takes it.
-- Apart from assets, which the analysis and the export read whole: a cover never goes to the AI
-- (RG-12) nor into an export (RG-91). Not a synced table: the cover travels inside its item, and
-- keeping one advances the change_seq of the item in the same transaction.
CREATE TABLE item_covers (
    item_id    TEXT    NOT NULL PRIMARY KEY,
    user_id    TEXT    NOT NULL,
    outcome    TEXT    NOT NULL CHECK (outcome IN ('kept', 'none', 'later')), -- none is final, later is tried again
    tries      INTEGER NOT NULL CHECK (tries BETWEEN 1 AND 3),               -- how many times it was looked for
    looked_at  TEXT    NOT NULL,                                             -- ISO 8601 UTC, the last time
    -- The file, a JPEG: set together, for a cover kept and nothing else.
    id         TEXT UNIQUE CHECK ((id IS NOT NULL) = (outcome = 'kept')),          -- ULID, served as the one of an asset
    path       TEXT CHECK ((path IS NOT NULL) = (outcome = 'kept')),               -- <user_id>/<id>.jpg, relative to DATA_DIR/assets
    width      INTEGER CHECK ((width IS NOT NULL) = (outcome = 'kept') AND width > 0),   -- pixels
    height     INTEGER CHECK ((height IS NOT NULL) = (outcome = 'kept') AND height > 0),
    size_bytes INTEGER CHECK ((size_bytes IS NOT NULL) = (outcome = 'kept') AND size_bytes > 0),
    CHECK (outcome <> 'later' OR tries < 3),                                 -- the third try is the last one
    FOREIGN KEY (item_id, user_id) REFERENCES items (id, user_id)            -- the item of the same user (RG-90)
) STRICT;
