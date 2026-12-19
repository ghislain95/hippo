-- +goose Up
-- E8-09 (change dismiss-learns): the dismissals that weigh, the events close to a dismissal and the
-- weight of a followed topic (RG-133, RG-140, RG-141; design D4, D5, D6). Three columns, one
-- backfill of a new column and two new tables. Not synced: no change_seq, no tombstone, and this
-- migration advances no sequence.

-- The followed topic of an event of Ta veille that morning (D6), which the key « theme-N » of a
-- created topic cannot name for long: it is renumbered when another topic is forgotten. No key to
-- topics: the id of a topic forgotten is never given again (AUTOINCREMENT), and the edition outlives
-- it. The events already kept get the id of a topic of the catalogue, of their own user; those of a
-- created topic get none.
ALTER TABLE edition_stories ADD COLUMN topic_id INTEGER CHECK (topic_id >= 1);
UPDATE edition_stories SET topic_id = (SELECT t.id FROM topics t
                                        WHERE t.user_id = edition_stories.user_id AND t.key = edition_stories.topic)
 WHERE topic IS NOT NULL AND topic NOT LIKE 'theme-%';

-- The weight of a followed topic (RG-141): 3, 2 or 1 of the places of Ta veille. A topic followed
-- again is a new row: it starts at normal, without refusal.
ALTER TABLE topics ADD COLUMN weight TEXT NOT NULL DEFAULT 'normal' CHECK (weight IN ('more', 'normal', 'less'));
ALTER TABLE topics ADD COLUMN less_declined_at TEXT;                   -- ISO 8601 UTC; NULL: never declined (RG-141)

-- The events of an edition the AI set aside as close to a dismissal (RG-140), apart from its events:
-- no state, no place, no reading time (D4). The dismissed event is referenced, not copied: an edition
-- deleted leaves nothing of what it told (RG-124), so its title, day and making are read through the
-- key, and the key is set to null when that event is deleted (its edition deleted, or made again).
-- A composite key with user_id cannot be set to null without nulling user_id: the key is the id
-- alone, and the reading joins on user_id too (RG-90).
CREATE TABLE edition_close_stories (
    id                 INTEGER PRIMARY KEY,
    user_id            TEXT    NOT NULL,
    edition_id         INTEGER NOT NULL,
    section            TEXT    NOT NULL CHECK (section IN ('general', 'tech')),
    position           INTEGER NOT NULL CHECK (position BETWEEN 1 AND 10),     -- in the order of the answer; 10 at most a section
    dismissed_story_id INTEGER REFERENCES edition_stories (id) ON DELETE SET NULL, -- NULL: the dismissed event is deleted
    UNIQUE (edition_id, section, position),
    UNIQUE (id, user_id),                                                        -- target of the key of edition_close_articles
    FOREIGN KEY (edition_id, user_id) REFERENCES editions (id, user_id) ON DELETE CASCADE
) STRICT;
CREATE INDEX edition_close_stories_dismissed ON edition_close_stories (dismissed_story_id); -- for the SET NULL

-- The articles of a close event, copied as those of edition_articles. Their pages are given by the
-- edition (RG-114, RG-140): the candidates of the next editions leave them out.
CREATE TABLE edition_close_articles (
    user_id        TEXT    NOT NULL,
    close_story_id INTEGER NOT NULL,
    position       INTEGER NOT NULL CHECK (position >= 1),                 -- the first published first
    source         TEXT    NOT NULL,                                       -- name of the source that morning
    media          TEXT    NOT NULL,
    title          TEXT    NOT NULL,
    url            TEXT    NOT NULL,
    normalized_url TEXT    NOT NULL,                                       -- RG-05; a page given is not given again (RG-114)
    published_at   TEXT    NOT NULL,                                       -- ISO 8601 UTC
    link_only      INTEGER NOT NULL CHECK (link_only IN (0, 1)),           -- RG-112, RG-121
    PRIMARY KEY (close_story_id, position),
    FOREIGN KEY (close_story_id, user_id) REFERENCES edition_close_stories (id, user_id) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;
