-- +goose Up
-- E4-08 (change manage-types-and-tags): where a merged content type or tag went, and the former
-- names of the tags (docs/spec-v1.md, "Modèle de données"; design D1, D2). Null for every
-- existing row, and an empty table. This migration advances no sequence: nothing synced is
-- written.

-- The type a merged type went to (RG-57, RG-72): written once, by the merge, on the row it
-- deletes, and never changed after. Content types are shared (ADR-0022): no user. The purge keeps
-- a tombstone another one points at.
ALTER TABLE content_types ADD COLUMN merged_into_id INTEGER REFERENCES content_types (id)
    CHECK (merged_into_id IS NULL OR (deleted_at IS NOT NULL AND merged_into_id <> id));

-- The tag a merged tag went to (RG-74), for the replay of a merge only. The store writes a tag
-- read for the same user (RG-90): ALTER TABLE adds no composite foreign key.
ALTER TABLE tags ADD COLUMN merged_into_id INTEGER REFERENCES tags (id)
    CHECK (merged_into_id IS NULL OR (deleted_at IS NOT NULL AND merged_into_id <> id));

-- Former names of a user's tags, renamed or merged, followed by the answers of the AI for 30
-- days (RG-74). Not synced. tag_id is always a live tag: a merge moves the rows of its source.
-- The composite foreign key ties the name and its tag to the same user (RG-90), through the
-- unique index tags_id_user.
CREATE TABLE tag_former_names (
    user_id     TEXT    NOT NULL REFERENCES users (id),
    name        TEXT    NOT NULL CHECK (length(name) BETWEEN 1 AND 40),   -- normalised (RG-58)
    tag_id      INTEGER NOT NULL,
    recorded_at TEXT    NOT NULL,                                          -- ISO 8601 UTC
    PRIMARY KEY (user_id, name),
    FOREIGN KEY (tag_id, user_id) REFERENCES tags (id, user_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX tag_former_names_tag ON tag_former_names (tag_id);
