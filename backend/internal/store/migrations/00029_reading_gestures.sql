-- +goose Up
-- E9-07 (change reading-gestures): the swipe setting of « À lire » (RG-137; design D2). One new
-- table; no row is touched. Not synced: no change_seq, no tombstone, and this migration advances no
-- sequence.

-- The action of each side of a swipe on a card of « À lire » (RG-137), one row for a user who
-- changed it; no row is the defaults (read, pin). Apart from edition_gestures: the actions differ
-- (RG-134). The columns avoid the keywords RIGHT and LEFT.
CREATE TABLE item_gestures (
    user_id      TEXT PRIMARY KEY REFERENCES users (id),
    right_action TEXT NOT NULL CHECK (right_action IN ('read', 'pin', 'annotate', 'correct', 'none')),
    left_action  TEXT NOT NULL CHECK (left_action IN ('read', 'pin', 'annotate', 'correct', 'none'))
) STRICT, WITHOUT ROWID;
