-- +goose Up
-- E7-04 (change reel-voice): the voice of a reel, written by a transcription service (RG-106;
-- design D6). Four columns and one table; no sequence advances, so that no item is synced again.

-- How the voice was listened to. NULL: never. An item whose site refuses the AI never is.
ALTER TABLE items ADD COLUMN voice_outcome TEXT CHECK (voice_outcome IS NULL OR (link_only = 0 AND voice_outcome IN
  ('read', 'no_speech', 'no_video', 'too_long', 'too_large', 'unreadable', 'unavailable', 'budget')));
ALTER TABLE items ADD COLUMN voice_at TEXT;         -- when the outcome was written
ALTER TABLE items ADD COLUMN transcript TEXT CHECK (transcript IS NULL OR voice_outcome IS 'read');
ALTER TABLE items ADD COLUMN transcript_model TEXT; -- the model that wrote it (RG-64)

-- What each listening cost, at its highest possible cost until its answer (RG-81).
CREATE TABLE transcription_calls (
    id         INTEGER PRIMARY KEY,
    user_id    TEXT NOT NULL REFERENCES users (id),
    item_id    TEXT NOT NULL,                        -- its id only: the cost outlives the item
    model      TEXT NOT NULL,
    seconds    REAL CHECK (seconds >= 0),            -- heard; NULL until the answer
    cost_usd   REAL NOT NULL CHECK (cost_usd >= 0),  -- the highest possible, then the real one
    created_at TEXT NOT NULL
) STRICT;
CREATE INDEX transcription_calls_user_created ON transcription_calls (user_id, created_at);
