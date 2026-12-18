-- +goose Up
-- E8-06 (change news-follow): the followed events of the editions and their threads (RG-128,
-- RG-129; ADR-0048; design D2, D10, D11). Three new tables and two columns; no row is touched. Not
-- synced: no change_seq, no tombstone, and this migration advances no sequence.

-- An event of an edition the user follows (RG-128). Not an item: no key to items, and nothing of it
-- is in the search, the sync, the export or the nightly batch. Deleted 30 days after its stop,
-- after the editions that link it.
CREATE TABLE follows (
    seq             INTEGER PRIMARY KEY,
    id              TEXT    NOT NULL,                                -- ULID chosen by the app (design D1)
    user_id         TEXT    NOT NULL REFERENCES users (id),
    -- The event followed, as the app named it (design D3). No key to editions: the follow outlives
    -- the edition (RG-124).
    origin_date     TEXT    NOT NULL,                                -- Paris date, YYYY-MM-DD
    origin_made_at  TEXT    NOT NULL,                                -- ISO 8601 UTC; another value is another edition
    origin_section  TEXT    NOT NULL CHECK (origin_section IN ('general', 'tech')),
    origin_position INTEGER NOT NULL CHECK (origin_position >= 1),  -- in the array of its section
    title           TEXT    NOT NULL CHECK (length(title) >= 1),     -- shown title of its last step
    created_at      TEXT    NOT NULL,                                -- ISO 8601 UTC
    last_step_date  TEXT    NOT NULL,                                -- Paris date of its last step
    steps           INTEGER NOT NULL CHECK (steps >= 1),             -- the steps of its thread
    quiet_mornings  INTEGER NOT NULL DEFAULT 0 CHECK (quiet_mornings BETWEEN 0 AND 14),
    stopped_at      TEXT,                                            -- ISO 8601 UTC; NULL while active
    stopped_by      TEXT    CHECK (stopped_by IN ('user', 'quiet')),
    CHECK ((stopped_at IS NULL) = (stopped_by IS NULL)),
    UNIQUE (user_id, id),                                            -- the same id of another user is another follow (RG-90)
    UNIQUE (user_id, origin_date, origin_made_at, origin_section, origin_position), -- an event is followed once
    UNIQUE (seq, user_id)                                            -- target of the composite keys
) STRICT;

-- The thread of a follow: one copy of the event a morning it moved, written once, read whole, never
-- searched nor changed (ADR-0048). The key ties a step to the user of its follow (RG-90).
CREATE TABLE follow_steps (
    user_id    TEXT    NOT NULL,
    follow_seq INTEGER NOT NULL,
    date       TEXT    NOT NULL,                                     -- Paris date of its edition
    body       TEXT    NOT NULL CHECK (json_valid(body)),            -- the event as its edition told it
    PRIMARY KEY (follow_seq, date),                                  -- one step a morning
    FOREIGN KEY (follow_seq, user_id) REFERENCES follows (seq, user_id) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;

-- The next step of a follow in an edition (RG-129): deleted with its event, and the database refuses
-- to delete a follow an edition still links (NO ACTION). Both keys carry the user (RG-90).
CREATE TABLE edition_story_follows (
    story_id   INTEGER PRIMARY KEY,
    user_id    TEXT    NOT NULL,
    follow_seq INTEGER NOT NULL,
    FOREIGN KEY (story_id, user_id) REFERENCES edition_stories (id, user_id) ON DELETE CASCADE,
    FOREIGN KEY (follow_seq, user_id) REFERENCES follows (seq, user_id)
) STRICT;
CREATE INDEX edition_story_follows_follow ON edition_story_follows (follow_seq);

-- A sentence of a next step may tell what the media do not say alike (RG-129). Those already kept
-- are facts.
ALTER TABLE edition_sentences ADD COLUMN kind TEXT NOT NULL DEFAULT 'fact' CHECK (kind IN ('fact', 'disagreement'));

-- How many followed events had no next step that morning; NULL when the AI could not look for all
-- of them (RG-116, RG-129). The editions already kept followed nothing: 0.
ALTER TABLE editions ADD COLUMN followed_quiet INTEGER DEFAULT 0 CHECK (followed_quiet >= 0);
