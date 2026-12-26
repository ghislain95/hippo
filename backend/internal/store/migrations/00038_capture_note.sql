-- +goose Up
-- E7-06 (change capture-note, design D8, ADR-0059): what the capture note of an item made its last
-- analysis leave out of the fiche, and what it adds to the content, each on one line, NULL for nothing
-- (RG-155). Synced and exported with the item, never sent to the AI but for the line left out in a second
-- pass (RG-39), and not searched: the note itself is. Then what this note asks Hippo to search on the web or
-- to compare with other fiches (design D15, ADR-0061, RG-158). Two empty columns, two empty tables, and a
-- mark on the calls to the AI, 0 for those of before; no row is rewritten, no trigger changes and no
-- sequence advances, so that no item is synced again.
ALTER TABLE items ADD COLUMN note_left_out TEXT;
ALTER TABLE items ADD COLUMN note_added    TEXT;

-- One request of each kind at most, apart from the columns web_*, whose rules are those of what Hippo looks
-- for by itself. The composite foreign key ties a request to an item of the same user (RG-90). Not synced
-- on its own: a request travels inside its item (Item.requests).
CREATE TABLE item_requests (
    user_id          TEXT    NOT NULL,
    item_id          TEXT    NOT NULL,
    kind             TEXT    NOT NULL CHECK (kind IN ('web', 'compare')),
    passage          TEXT,             -- the parts of the note that ask, one a line; NULL once it no longer asks
    asked            TEXT,             -- the question, or the words to compare with; NULL with passage
    state            TEXT    NOT NULL CHECK (state IN ('waiting', 'postponed', 'nothing', 'no_fiche', 'not_sent', 'answered', 'removed')),
    state_at         TEXT    NOT NULL,
    -- The last answer, kept until the user removes it or another replaces it; NULL without any.
    answered_passage TEXT,
    answered_asked   TEXT,
    answered_at      TEXT,
    model            TEXT,
    prompt_version   INTEGER,
    sentences        TEXT CHECK (sentences IS NULL OR json_valid(sentences)), -- as items.web_supplement, for 'web'
    PRIMARY KEY (item_id, kind),
    FOREIGN KEY (item_id, user_id) REFERENCES items (id, user_id)
) STRICT, WITHOUT ROWID;

-- The answer of a request of kind 'compare', a fiche a row: what each of the two says of the same points,
-- [{"aspect":…,"here":…,"other":…}]. It goes when the other item is made private or deleted (RG-12, RG-79).
CREATE TABLE compared_fiches (
    user_id  TEXT    NOT NULL,
    item_id  TEXT    NOT NULL,         -- the item whose note asks
    other_id TEXT    NOT NULL,
    position INTEGER NOT NULL,
    aspects  TEXT    NOT NULL CHECK (json_valid(aspects)),
    PRIMARY KEY (item_id, other_id),
    CHECK (item_id <> other_id),
    FOREIGN KEY (item_id, user_id) REFERENCES items (id, user_id),
    FOREIGN KEY (other_id, user_id) REFERENCES items (id, user_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX compared_fiches_other ON compared_fiches (other_id);

-- 1 for a call that a note asked for: it is out of what a day or an item may cost by itself, not of the month.
ALTER TABLE web_calls        ADD COLUMN asked INTEGER NOT NULL DEFAULT 0 CHECK (asked IN (0, 1));
ALTER TABLE comparison_calls ADD COLUMN asked INTEGER NOT NULL DEFAULT 0 CHECK (asked IN (0, 1));
