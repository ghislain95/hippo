package store

import (
	"context"
	"fmt"
)

// KeptArticle is what the watch of a user knows of a page they keep (RG-125, news-keep design D3).
type KeptArticle struct {
	// Media and Title are those of the article in the latest edition that holds the page, "" when
	// none does.
	Media, Title string
	// LinkOnly: an edition, or an article of the watch, marks the page as one the AI may not read.
	LinkOnly bool
}

// KeptArticle returns what the watch of userID knows of the page normalizedURL (RG-05), the zero
// value when it knows nothing. Another user's editions and articles never count (RG-90).
func (s *Store) KeptArticle(ctx context.Context, userID, normalizedURL string) (KeptArticle, error) {
	var kept KeptArticle
	if err := s.db.QueryRowContext(ctx,
		`SELECT COALESCE(latest.media, ''), COALESCE(latest.title, ''),
		   EXISTS (SELECT 1 FROM edition_articles WHERE user_id = ?1 AND normalized_url = ?2 AND link_only = 1)
		     OR EXISTS (SELECT 1 FROM feed_entries WHERE user_id = ?1 AND normalized_url = ?2 AND link_only = 1)
		 FROM (SELECT 1) LEFT JOIN (
		   SELECT a.media, a.title
		   FROM edition_articles a
		   JOIN edition_stories s ON s.id = a.story_id AND s.user_id = a.user_id
		   JOIN editions e ON e.id = s.edition_id AND e.user_id = s.user_id
		   WHERE a.user_id = ?1 AND a.normalized_url = ?2
		   ORDER BY e.date DESC, s.section, s.position, a.position LIMIT 1) latest ON TRUE`,
		userID, normalizedURL).Scan(&kept.Media, &kept.Title, &kept.LinkOnly); err != nil {
		return KeptArticle{}, fmt.Errorf("read kept article: %w", err)
	}
	return kept, nil
}
