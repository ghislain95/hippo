-- +goose Up
-- E8-04 (change news-keep): keeping an article of the morning edition (RG-125; design D2, D4). Two
-- columns; no sequence advances, so that no item is synced again.

-- The AI may not read this article: its source is link-only, or its site refused that morning
-- (RG-112, RG-121). What a site answered for the editions already kept was not recorded: they get the
-- mark of their sources. IN and not EXISTS, which reads feed_entries whole for each article.
ALTER TABLE edition_articles ADD COLUMN link_only INTEGER NOT NULL DEFAULT 0 CHECK (link_only IN (0, 1));
UPDATE edition_articles SET link_only = 1
  WHERE (user_id, normalized_url) IN (SELECT user_id, normalized_url FROM feed_entries WHERE link_only = 1);

-- A kept article whose site refuses the AI: the database itself refuses its content, its fiche and
-- its submission, as it refuses the summary of a link-only source.
ALTER TABLE items ADD COLUMN link_only INTEGER NOT NULL DEFAULT 0
  CHECK (link_only = 0 OR (link_only = 1 AND content_text IS NULL AND fiche_json IS NULL AND status IN ('queued', 'extracted')));
