-- +goose Up
-- E8-03 (change news-today): when the user finished an edition (RG-123; design D3). One column; no
-- row is touched, no sequence advanced: the editions are not synced. The date is deleted with its
-- edition (RG-124).
ALTER TABLE editions ADD COLUMN read_at TEXT; -- ISO 8601 UTC; NULL: not finished. Not unread, which tells the sources
