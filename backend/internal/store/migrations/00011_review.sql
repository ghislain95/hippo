-- +goose Up
-- E4-06 (change morning-review): the settings of a user and the index of the analysis dates
-- (docs/spec-v1.md, "Modèle de données"; design D1). Nothing existing is rewritten. This
-- migration advances no sequence: settings is not synced.

-- Settings of a user, a text per key. Key known so far: last_review_at, the date up to which the
-- user has seen the analysed items (RG-71), ISO 8601 UTC; no row before any review. Not synced:
-- no updated_at, no change_seq.
CREATE TABLE settings (
    user_id TEXT NOT NULL REFERENCES users (id),
    key     TEXT NOT NULL,
    value   TEXT NOT NULL,
    PRIMARY KEY (user_id, key)
) STRICT;

-- The items analysed since a date, latest first (RG-70), and the latest analysis date of a user,
-- tombstones included.
CREATE INDEX items_user_analyzed ON items (user_id, analyzed_at, id) WHERE analyzed_at IS NOT NULL;
