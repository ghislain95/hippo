-- +goose Up
-- E4-03 to E4-05 (change edit-and-delete): the purge horizon of the sync and the date of the
-- last reading write (docs/spec-v1.md, "Modèle de données"; design D5, D8). No backfill:
-- nothing is purged yet, and no reading date was ever recorded. This migration advances no
-- sequence: nothing synced changes.

-- The highest change_seq of a tombstone already purged (ADR-0035): a sync token or cursor whose
-- bound is below it may have missed that deletion and answers 410 sync-expired. Raised only by
-- the purge, in the transaction that deletes the rows.
ALTER TABLE sync_sequence ADD COLUMN purged_through INTEGER NOT NULL DEFAULT 0;

-- ISO 8601 UTC, the last write of the reading position or status by PUT /progress (RG-75,
-- RG-76); NULL until then, and again after « non lu ».
ALTER TABLE items ADD COLUMN read_progress_at TEXT;
