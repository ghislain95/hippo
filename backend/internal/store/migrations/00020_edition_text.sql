-- +goose Up
-- E8-02 (change news-writing): what the AI wrote of the events of an edition, with the articles
-- each sentence comes from (RG-114, RG-117 to RG-119; design D11). Three columns on the events and
-- two new tables; no row is touched. Not synced: no change_seq, no tombstone, and this migration
-- advances no sequence.

-- All NULL for an edition made without the AI (RG-116).
ALTER TABLE edition_stories ADD COLUMN title TEXT CHECK (length(title) BETWEEN 1 AND 120);             -- NULL: show the first article's
ALTER TABLE edition_stories ADD COLUMN importance TEXT CHECK (importance IN ('info', 'notable', 'important', 'major')); -- RG-117
ALTER TABLE edition_stories ADD COLUMN topic TEXT CHECK (topic IS NULL OR length(topic) BETWEEN 1 AND 40);              -- RG-118

-- The sentences of an event, the most important first.
CREATE TABLE edition_sentences (
    user_id  TEXT    NOT NULL,
    story_id INTEGER NOT NULL,
    position INTEGER NOT NULL CHECK (position >= 1),
    text     TEXT    NOT NULL CHECK (length(text) BETWEEN 1 AND 300),
    PRIMARY KEY (story_id, position),
    FOREIGN KEY (story_id, user_id) REFERENCES edition_stories (id, user_id) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;

-- The articles a sentence comes from. The key to edition_articles makes the database itself refuse
-- an article of another event (RG-119); the one to edition_stories ties the row to its user (RG-90).
CREATE TABLE edition_sentence_sources (
    user_id  TEXT    NOT NULL,
    story_id INTEGER NOT NULL,
    sentence INTEGER NOT NULL,                             -- position of the sentence in its event
    article  INTEGER NOT NULL,                             -- position of the article in its event
    PRIMARY KEY (story_id, sentence, article),
    FOREIGN KEY (story_id, user_id) REFERENCES edition_stories (id, user_id) ON DELETE CASCADE,
    FOREIGN KEY (story_id, sentence) REFERENCES edition_sentences (story_id, position) ON DELETE CASCADE,
    FOREIGN KEY (story_id, article) REFERENCES edition_articles (story_id, position) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;
