-- +goose Up
-- E7-04 (change reel-images): the screen of a reel, read by the analysis model from frames of its
-- video (RG-107; design D6). Six columns and one table; no sequence advances, so that no item is
-- synced again.

-- How the screen was read. NULL: never looked at. An item whose site refuses the AI never is.
ALTER TABLE items ADD COLUMN screen_outcome TEXT CHECK (screen_outcome IS NULL OR (link_only = 0 AND screen_outcome IN
  ('read', 'cover', 'blank', 'no_video', 'too_long', 'too_large', 'unreadable', 'unavailable', 'budget')));
ALTER TABLE items ADD COLUMN screen_at TEXT;                -- when the outcome was written
-- IS, not IN: a CHECK accepts NULL, and NULL IN (…) is NULL.
ALTER TABLE items ADD COLUMN screen_text TEXT CHECK (screen_text IS NULL OR screen_outcome IS 'read' OR screen_outcome IS 'cover');
ALTER TABLE items ADD COLUMN screen_shown TEXT CHECK (screen_shown IS NULL OR screen_outcome IS 'read' OR screen_outcome IS 'cover');
ALTER TABLE items ADD COLUMN screen_model TEXT;             -- the model that answered the reading (RG-64)
ALTER TABLE items ADD COLUMN screen_prompt_version INTEGER; -- the version of the reading prompts, with it

-- What each call of the screen cost, at its highest possible cost until its answer (RG-81).
CREATE TABLE screen_calls (
    id            INTEGER PRIMARY KEY,
    user_id       TEXT NOT NULL REFERENCES users (id),
    item_id       TEXT NOT NULL,                        -- its id only: the cost outlives the item
    step          TEXT NOT NULL CHECK (step IN ('choose', 'read')),
    model         TEXT NOT NULL,
    input_tokens  INTEGER CHECK (input_tokens >= 0),    -- NULL until the answer
    output_tokens INTEGER CHECK (output_tokens >= 0),
    cost_usd      REAL NOT NULL CHECK (cost_usd >= 0),  -- the highest possible, then the real one
    created_at    TEXT NOT NULL
) STRICT;
CREATE INDEX screen_calls_user_created ON screen_calls (user_id, created_at);
