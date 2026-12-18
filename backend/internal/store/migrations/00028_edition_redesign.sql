-- +goose Up
-- E8-07 (change edition-redesign): the state of each event of an edition, and the swipe setting of
-- the user (RG-123, RG-133, RG-134; design D2). Two columns and one table. Not synced: no
-- change_seq, no tombstone, and this migration advances no sequence.

-- Read and dismissed (« Pas pour moi »): a mask on the event, read by nothing of the making of the
-- next editions (RG-133). Deleted with its row when the edition is deleted (RG-124): no date kept.
ALTER TABLE edition_stories ADD COLUMN read INTEGER NOT NULL DEFAULT 0 CHECK (read IN (0, 1));
ALTER TABLE edition_stories ADD COLUMN dismissed INTEGER NOT NULL DEFAULT 0 CHECK (dismissed IN (0, 1));

-- An edition already finished has every event read (RG-123).
UPDATE edition_stories SET read = 1
 WHERE edition_id IN (SELECT id FROM editions WHERE read_at IS NOT NULL);

-- The action of each side of a swipe on an event (RG-134), one row for a user who changed it; no
-- row is the defaults (read, dismiss). The columns avoid the keywords RIGHT and LEFT.
CREATE TABLE edition_gestures (
    user_id      TEXT PRIMARY KEY REFERENCES users (id),
    right_action TEXT NOT NULL CHECK (right_action IN ('read', 'keep', 'follow', 'dismiss', 'none')),
    left_action  TEXT NOT NULL CHECK (left_action IN ('read', 'keep', 'follow', 'dismiss', 'none'))
) STRICT, WITHOUT ROWID;
