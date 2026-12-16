-- +goose Up
-- E8-02 (change news-edition): the media of each source and the morning editions
-- (docs/spec-v1.md, "Modèle de données"; design D6). A column on the sources and three new
-- tables; no other row is touched. None is synced: no change_seq, no tombstone, and this
-- migration advances no sequence.

-- The publisher of the source, what RG-115 counts: two sources of one media count for one. The
-- starting list writes it at the next start, like the name.
ALTER TABLE feeds ADD COLUMN media TEXT NOT NULL DEFAULT '';
UPDATE feeds SET media = name;

-- One edition a day for each user (RG-114), deleted whole after 30 days.
CREATE TABLE editions (
    id      INTEGER PRIMARY KEY,
    user_id TEXT    NOT NULL REFERENCES users (id),
    date    TEXT    NOT NULL,                              -- Paris date, YYYY-MM-DD
    made_at TEXT    NOT NULL,                              -- ISO 8601 UTC; what is collected later is new
    unread  INTEGER NOT NULL CHECK (unread IN (0, 1)),     -- the sources could not be read (RG-114)
    UNIQUE (user_id, date),
    UNIQUE (id, user_id)                                   -- target of the key of edition_stories
) STRICT;

-- The groups of an edition: the articles of one section about the same event (RG-115, RG-116).
CREATE TABLE edition_stories (
    id         INTEGER PRIMARY KEY,
    user_id    TEXT    NOT NULL,
    edition_id INTEGER NOT NULL,
    section    TEXT    NOT NULL CHECK (section IN ('general', 'tech')),
    position   INTEGER NOT NULL CHECK (position >= 1),     -- in its section
    UNIQUE (edition_id, section, position),
    UNIQUE (id, user_id),                                  -- target of the key of edition_articles
    FOREIGN KEY (edition_id, user_id) REFERENCES editions (id, user_id) ON DELETE CASCADE
) STRICT;

-- The articles of a group, copied as they were that morning: no key to feed_entries, whose rows
-- change and are deleted before the edition.
CREATE TABLE edition_articles (
    user_id        TEXT    NOT NULL,
    story_id       INTEGER NOT NULL,
    position       INTEGER NOT NULL CHECK (position >= 1), -- the first published first
    source         TEXT    NOT NULL,                       -- name of the source that morning
    media          TEXT    NOT NULL,
    title          TEXT    NOT NULL,
    url            TEXT    NOT NULL,
    normalized_url TEXT    NOT NULL,                       -- RG-05; a page given is not given again (RG-114)
    published_at   TEXT    NOT NULL,                       -- ISO 8601 UTC
    PRIMARY KEY (story_id, position),
    FOREIGN KEY (story_id, user_id) REFERENCES edition_stories (id, user_id) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;
