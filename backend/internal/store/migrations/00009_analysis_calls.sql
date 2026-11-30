-- +goose Up
-- E3-06 to E3-08 (change analyze-and-retry): the immediate analyses, for the month's spend
-- (RG-80, RG-81, ADR-0021; design D7). One row per direct call answered with a message, its
-- cost written once with the row. Not synced: no updated_at, no change_seq. item_id keeps an
-- id only, never content (RG-79, ADR-0027).
CREATE TABLE analysis_calls (
    id                          TEXT PRIMARY KEY,               -- ULID (ADR-0035)
    user_id                     TEXT NOT NULL REFERENCES users (id),
    item_id                     TEXT NOT NULL,                  -- no foreign key: the item may be purged (RG-79)
    model                       TEXT NOT NULL,
    prompt_version              INTEGER NOT NULL,
    envelope_version            INTEGER NOT NULL,
    input_tokens                INTEGER NOT NULL,
    output_tokens               INTEGER NOT NULL,
    cache_creation_input_tokens INTEGER NOT NULL,               -- 5-minute and 1-hour writes summed
    cache_read_input_tokens     INTEGER NOT NULL,
    cost_usd                    REAL NOT NULL,
    created_at                  TEXT NOT NULL                   -- ISO 8601 UTC, when the call was sent
) STRICT;

CREATE INDEX analysis_calls_user_created ON analysis_calls (user_id, created_at);
