-- +goose Up
-- E8-01 (change news-collect): the sources of the watch and the articles they announce, kept
-- apart from the items (docs/spec-v1.md, "Modèle de données"; design D2). Two new tables,
-- nothing existing is rewritten. Neither is synced: no change_seq, no tombstone, and this
-- migration advances no sequence.

-- Sources of a user (RG-110), written over from the starting list at each start
-- (news.StartingSources), and the facts about their last readings (RG-111).
CREATE TABLE feeds (
    id              INTEGER PRIMARY KEY,
    user_id         TEXT    NOT NULL REFERENCES users (id),
    key             TEXT    NOT NULL,                              -- the source in the starting list
    name            TEXT    NOT NULL,
    section         TEXT    NOT NULL CHECK (section IN ('general', 'tech')),   -- RG-110
    url             TEXT    NOT NULL,
    link_only       INTEGER NOT NULL CHECK (link_only IN (0, 1)),              -- RG-112
    active          INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    etag            TEXT,                                          -- validators of the last complete reading
    last_modified   TEXT,
    last_attempt_at TEXT,                                          -- ISO 8601 UTC; NULL: to read at once
    last_success_at TEXT,
    failing_since   TEXT,
    failure_reason  TEXT,                                          -- class of the last failure, never its text
    UNIQUE (user_id, key),
    UNIQUE (id, user_id, link_only),                               -- target of the key of feed_entries
    CHECK ((failing_since IS NULL) = (failure_reason IS NULL))
) STRICT;

-- Watch articles (RG-113): never items. link_only is copied from the source, kept equal by the
-- composite key, so that the database itself refuses a summary of a link-only source (RG-112);
-- the same key ties an article and its source to one user (RG-90).
CREATE TABLE feed_entries (
    id             INTEGER PRIMARY KEY,
    user_id        TEXT    NOT NULL REFERENCES users (id),
    feed_id        INTEGER NOT NULL,
    link_only      INTEGER NOT NULL,
    url            TEXT    NOT NULL,
    normalized_url TEXT    NOT NULL,                               -- RG-05
    title          TEXT    NOT NULL CHECK (length(title) BETWEEN 1 AND 300),
    summary        TEXT    CHECK (length(summary) BETWEEN 1 AND 1000),
    published_at   TEXT    NOT NULL,                               -- ISO 8601 UTC, written once
    collected_at   TEXT    NOT NULL,                               -- ISO 8601 UTC, written once
    UNIQUE (user_id, feed_id, normalized_url),
    CHECK (link_only = 0 OR summary IS NULL),                      -- RG-112
    FOREIGN KEY (feed_id, user_id, link_only)
        REFERENCES feeds (id, user_id, link_only) ON UPDATE CASCADE
) STRICT;
