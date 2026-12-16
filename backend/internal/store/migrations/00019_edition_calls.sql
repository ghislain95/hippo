-- +goose Up
-- E8-02 (change news-writing): the calls to the AI that write the morning editions, for their own
-- cap and for the month's spend (RG-80, RG-81, RG-121; design D4). One row for each request,
-- inserted before it leaves with its highest possible cost. No key to the edition: the cost of a
-- month outlives its editions. Not synced: no updated_at, no change_seq.
CREATE TABLE edition_calls (
    id            INTEGER PRIMARY KEY,
    user_id       TEXT    NOT NULL REFERENCES users (id),
    date          TEXT    NOT NULL,                           -- Paris date of the edition, YYYY-MM-DD
    step          TEXT    NOT NULL CHECK (step IN ('sort_general', 'sort_tech', 'write_general', 'write_tech')),
    input_tokens  INTEGER,                                    -- NULL until the answer
    output_tokens INTEGER,
    cost_usd      REAL    NOT NULL CHECK (cost_usd >= 0),     -- the highest possible cost, then the real one
    created_at    TEXT    NOT NULL                            -- ISO 8601 UTC, when it left
) STRICT;

CREATE INDEX edition_calls_user_created ON edition_calls (user_id, created_at);
