-- +goose Up
-- E8-05 (change news-sources): what the user chooses in the watch (docs/spec-v1.md, "Modèle de
-- données"; design D2). Four columns on the sources, two new tables and the name of its topic on
-- each event of an edition. No article nor edition is deleted. None is synced: no change_seq, no
-- tombstone, and this migration advances no sequence.

-- The name, media, site and language of a source of the catalogue follow it (news.Catalogue): the
-- new columns are filled at the next start.
ALTER TABLE feeds ADD COLUMN site TEXT NOT NULL DEFAULT '';            -- host shown, « thenewstack.io »
ALTER TABLE feeds ADD COLUMN language TEXT;                            -- « fr », « en »; NULL: not said
ALTER TABLE feeds ADD COLUMN own_address INTEGER NOT NULL DEFAULT 0 CHECK (own_address IN (0, 1)); -- changed by the user
ALTER TABLE feeds ADD COLUMN last_article_at TEXT;                     -- ISO 8601 UTC, the latest entry ever announced; NULL: not known

-- A quiet site would answer « nothing changed » for ever, and last_article_at stay empty: the next
-- reading of each source asks for the whole feed, once.
UPDATE feeds SET etag = NULL, last_modified = NULL;

CREATE UNIQUE INDEX feeds_id_user ON feeds (id, user_id);              -- target of the key of feed_topics

-- The topics a user follows (RG-126): a row is a followed topic, deleted when it is no longer.
-- The id of a topic deleted is never given again: an old request about it must not reach another one.
CREATE TABLE topics (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,
    user_id    TEXT    NOT NULL REFERENCES users (id),
    key        TEXT,                                                   -- in the catalogue; NULL: created by the user
    name       TEXT    NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
    name_key   TEXT    NOT NULL,                                       -- name without case nor accents (RG-54)
    text       TEXT    NOT NULL CHECK (length(text) BETWEEN 1 AND 500),
    created_at TEXT    NOT NULL,                                       -- ISO 8601 UTC
    UNIQUE (user_id, key),
    UNIQUE (user_id, name_key),
    UNIQUE (id, user_id)                                               -- target of the key of feed_topics
) STRICT;

-- The sources each topic uses (RG-127). Both keys hold the user: no link crosses two of them (RG-90).
CREATE TABLE feed_topics (
    user_id  TEXT    NOT NULL,
    topic_id INTEGER NOT NULL,
    feed_id  INTEGER NOT NULL,
    PRIMARY KEY (topic_id, feed_id),
    FOREIGN KEY (topic_id, user_id) REFERENCES topics (id, user_id) ON DELETE CASCADE,
    FOREIGN KEY (feed_id, user_id) REFERENCES feeds (id, user_id)
) STRICT, WITHOUT ROWID;

CREATE INDEX feed_topics_feed ON feed_topics (feed_id);

-- The name its topic had that morning, copied as the titles are (RG-114): a topic renamed or
-- stopped changes no past edition. Until now the code named the five topics it knew.
ALTER TABLE edition_stories ADD COLUMN topic_name TEXT CHECK (topic_name IS NULL OR length(topic_name) BETWEEN 1 AND 40);
UPDATE edition_stories SET topic_name = CASE topic
    WHEN 'java' THEN 'Java et JVM'
    WHEN 'ai' THEN 'IA pour le dev'
    WHEN 'infra' THEN 'Infra et DevOps'
    WHEN 'databases' THEN 'Bases de données'
    WHEN 'companies' THEN 'Entreprises et innovations'
    END WHERE topic IS NOT NULL;
