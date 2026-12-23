-- +goose Up
-- E9-11 (change related-items, design D3, ADR-0053): the links between two items whose fiches speak of
-- the same precise thing, and what comparing them costs (RG-144). Two empty tables and an empty
-- column; no row is rewritten and no sequence advances, so that no item is synced again.

-- One row per pair compared. An id is a ULID drawn by the server at the capture, so older_id < newer_id
-- is the order of capture. A link has its sentence, and a pair without link has none. The composite
-- foreign keys tie both items to the same user (RG-90). Not synced on its own: the links travel inside
-- their two items (Item.related).
CREATE TABLE related_items (
    user_id        TEXT    NOT NULL,
    older_id       TEXT    NOT NULL,
    newer_id       TEXT    NOT NULL,
    state          TEXT    NOT NULL CHECK (state IN ('linked', 'none', 'removed')),
    adds           TEXT,                  -- the sentence, for a link only
    prompt_version INTEGER NOT NULL,
    model          TEXT    NOT NULL,
    decided_at     TEXT    NOT NULL,      -- never before the analyses of the two fiches compared
    PRIMARY KEY (older_id, newer_id),
    CHECK (older_id < newer_id),
    CHECK ((state = 'linked') = (adds IS NOT NULL)),
    FOREIGN KEY (older_id, user_id) REFERENCES items (id, user_id),
    FOREIGN KEY (newer_id, user_id) REFERENCES items (id, user_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX related_items_newer ON related_items (newer_id);

-- What each comparison cost, at its highest possible cost until its answer (RG-81).
CREATE TABLE comparison_calls (
    id            INTEGER PRIMARY KEY,
    user_id       TEXT    NOT NULL REFERENCES users (id),
    item_id       TEXT    NOT NULL,       -- the item compared, which pays; no key: the cost outlives it
    analyzed_at   TEXT    NOT NULL,       -- the analysis of this item that the comparison follows
    other_id      TEXT    NOT NULL,
    model         TEXT    NOT NULL,
    input_tokens  INTEGER,                -- NULL until answered
    output_tokens INTEGER,
    cost_usd      REAL    NOT NULL CHECK (cost_usd >= 0),
    created_at    TEXT    NOT NULL
) STRICT;
CREATE INDEX comparison_calls_month ON comparison_calls (user_id, created_at);

-- The analyzed_at whose comparisons are over, NULL before any. Not synced: it draws no change_seq.
ALTER TABLE items ADD COLUMN related_analyzed_at TEXT;
