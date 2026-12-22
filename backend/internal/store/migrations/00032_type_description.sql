-- +goose Up
-- E9-08 (change content-type-create, design D1): when to use a content type, in the words of the
-- user (RG-57). Null for every existing row; no sequence advances, so that nothing is synced again:
-- the app reads an absent description as null. Shared by every user, like its row (ADR-0022).
ALTER TABLE content_types ADD COLUMN description TEXT;   -- given to the AI (RG-52)
