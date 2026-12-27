package store

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"time"
)

// This file keeps the cover of an item: the reduced copy of the image its page gives for a link, of the
// captured image for an image, of its shared preview for a post (RG-147, RG-154, item-covers design D1,
// image-covers design D1, link-preview design D5). It has a table of its own, apart from assets, which the
// analysis and the export read whole: no reader of an item gets the path of its cover, so that none can
// open its file (RG-12). The path leaves the store by ServedImage for its owner, by DeleteItem and by
// AssetPaths.

// Outcomes of a look for a cover (item_covers.outcome).
const (
	CoverKept  = "kept"
	CoverNone  = "none"  // final: never looked for again
	CoverLater = "later" // the network, the site or the disk was out of reach: another night
)

// MaxCoverTries is how many times the cover of an item is looked for at most.
const MaxCoverTries = 3

// Cover is the cover of an item, without the path of its file.
type Cover struct {
	ID            string
	Width, Height int // in pixels
}

// NewCover is a cover whose file is already on disk at Path, relative to the assets directory: a row
// never points to a missing file (ADR-0004).
type NewCover struct {
	ID            string // from NewID, chosen before the file is renamed
	Path          string // <user_id>/<id>.jpg, built from server identifiers only
	Width, Height int
	SizeBytes     int64
}

// coverable is the condition on an item i that may get a cover: a live item already extracted, a captured
// image or a link whose site does not refuse the AI (RG-125, RG-147).
const coverable = `(i.kind = 'image' OR (i.kind = 'link' AND i.link_only = 0)) AND i.status <> 'queued' AND i.deleted_at IS NULL`

// uncovered is the condition on the row c of an item whose cover is still to be looked for in a night, whose
// start is its argument: never looked for, or to try again and not tried since.
const uncovered = `(c.item_id IS NULL OR (c.outcome = 'later' AND c.looked_at < ?))`

// firstImage joins, as a, the image of an item i that its fiche shows, the first by id: a capture or a
// share preview makes one, the tables admit several. An item without image is left out.
const firstImage = `JOIN assets a ON a.id = (SELECT min(f.id) FROM assets f WHERE f.user_id = i.user_id AND f.item_id = i.id)`

// withoutImage is the condition on an item i that holds no image.
const withoutImage = `NOT EXISTS (SELECT 1 FROM assets a WHERE a.user_id = i.user_id AND a.item_id = i.id)`

// KeepCover records the cover c of the item itemID of userID, in one write transaction with a new
// revision of the item, so that the next sync answers it with its cover (ADR-0035). Nothing is
// written, no sequence is drawn and kept is false for an item that may not have one: deleted
// meanwhile, another user's (RG-90), a note, in link alone, or whose cover was already settled.
// The caller then removes the file.
func (s *Store) KeepCover(ctx context.Context, userID, itemID string, c NewCover) (kept bool, err error) {
	tx, err := s.db.BeginTx(ctx, nil)
	if err != nil {
		return false, fmt.Errorf("keep cover: %w", err)
	}
	defer func() { _ = tx.Rollback() }() // no-op after Commit

	date := s.now().UTC().Format(TimeLayout)
	// The WHERE of the SELECT is also what SQLite needs to parse INSERT … SELECT … ON CONFLICT.
	result, err := tx.ExecContext(ctx,
		`INSERT INTO item_covers (item_id, user_id, outcome, tries, looked_at, id, path, width, height, size_bytes)
		 SELECT i.id, i.user_id, 'kept', 1, ?, ?, ?, ?, ?, ? FROM items i WHERE i.user_id = ? AND i.id = ? AND `+coverable+`
		 ON CONFLICT (item_id) DO UPDATE SET outcome = 'kept', tries = item_covers.tries + 1, looked_at = excluded.looked_at,
		   id = excluded.id, path = excluded.path, width = excluded.width, height = excluded.height, size_bytes = excluded.size_bytes
		 WHERE item_covers.user_id = excluded.user_id AND item_covers.outcome = 'later'`,
		date, c.ID, c.Path, c.Width, c.Height, c.SizeBytes, userID, itemID)
	if err != nil {
		return false, fmt.Errorf("keep cover: %w", err)
	}
	if n, err := result.RowsAffected(); err != nil {
		return false, fmt.Errorf("keep cover: %w", err)
	} else if n == 0 {
		return false, nil
	}
	seq, err := nextChangeSeq(ctx, tx)
	if err != nil {
		return false, fmt.Errorf("keep cover: %w", err)
	}
	if _, err := tx.ExecContext(ctx, `UPDATE items SET updated_at = ?, change_seq = ? WHERE user_id = ? AND id = ?`,
		date, seq, userID, itemID); err != nil {
		return false, fmt.Errorf("keep cover: %w", err)
	}
	if err := tx.Commit(); err != nil {
		return false, fmt.Errorf("keep cover: %w", err)
	}
	return true, nil
}

// WriteNoCover records that a look for the cover of the item itemID of userID gave none, and returns
// the outcome written: CoverLater when later asks for another try and MaxCoverTries is not reached,
// CoverNone otherwise. ofImage tells a look at the image of the item from a look at its page. It
// changes nothing an Item answers, so it draws no sequence. Nothing is written, and outcome is "", for
// an item that KeepCover would refuse, and for a look at the page of a link that holds an image: its
// preview came meanwhile, and its cover, to be made from it, would never be (RG-154).
func (s *Store) WriteNoCover(ctx context.Context, userID, itemID string, ofImage, later bool) (outcome string, err error) {
	first := CoverNone
	if later {
		first = CoverLater
	}
	err = s.db.QueryRowContext(ctx,
		`INSERT INTO item_covers (item_id, user_id, outcome, tries, looked_at)
		 SELECT i.id, i.user_id, ?, 1, ? FROM items i WHERE i.user_id = ? AND i.id = ? AND `+coverable+` AND (? OR `+withoutImage+`)
		 ON CONFLICT (item_id) DO UPDATE SET tries = item_covers.tries + 1, looked_at = excluded.looked_at,
		   outcome = CASE WHEN item_covers.tries + 1 < ? THEN excluded.outcome ELSE 'none' END
		 WHERE item_covers.user_id = excluded.user_id AND item_covers.outcome = 'later'
		 RETURNING outcome`,
		first, s.now().UTC().Format(TimeLayout), userID, itemID, boolInt(ofImage), MaxCoverTries).Scan(&outcome)
	if errors.Is(err, sql.ErrNoRows) {
		return "", nil
	}
	if err != nil {
		return "", fmt.Errorf("write no cover: %w", err)
	}
	return outcome, nil
}

// LinkWithoutCover is a link whose cover is still to be looked for.
type LinkWithoutCover struct {
	ItemID string
	URL    string
	Tries  int // how many times it was looked for already
}

// LinksWithoutCover returns at most limit links of userID whose cover is still to be looked for, after
// the link after, nil for the first ones: those never looked at, newest first, then those to try
// again, the least tried first (item-covers design D7). A link looked at since the start of the night
// waits for another one; a link still queued is left to its extraction; an article kept from an
// edition is never among them, since its page may be loaded only after the robots.txt of its site
// (RG-125), nor a link that holds an image, whose cover is a copy of it (RG-154).
func (s *Store) LinksWithoutCover(ctx context.Context, userID string, night time.Time, after *LinkWithoutCover, limit int) ([]LinkWithoutCover, error) {
	query := `SELECT i.id, i.url, COALESCE(c.tries, 0) AS tries
		FROM items i LEFT JOIN item_covers c ON c.item_id = i.id AND c.user_id = i.user_id
		WHERE i.user_id = ? AND ` + coverable + ` AND i.kind = 'link' AND i.source <> 'rss' AND i.url IS NOT NULL
		  AND ` + withoutImage + ` AND ` + uncovered
	args := []any{userID, night.UTC().Format(TimeLayout)}
	if after != nil {
		query += ` AND (COALESCE(c.tries, 0) > ? OR (COALESCE(c.tries, 0) = ? AND i.id < ?))`
		args = append(args, after.Tries, after.Tries, after.ItemID)
	}
	rows, err := s.db.QueryContext(ctx, query+` ORDER BY tries, i.id DESC LIMIT ?`, append(args, limit)...)
	if err != nil {
		return nil, fmt.Errorf("list links without cover: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	var links []LinkWithoutCover
	for rows.Next() {
		var link LinkWithoutCover
		if err := rows.Scan(&link.ItemID, &link.URL, &link.Tries); err != nil {
			return nil, fmt.Errorf("list links without cover: %w", err)
		}
		links = append(links, link)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list links without cover: %w", err)
	}
	return links, nil
}

// ImageToCopy returns the path, relative to the assets directory, of the image that the cover of the item
// itemID of userID is a copy of: the captured one its fiche shows. It is ErrNotFound for an item that
// KeepCover would refuse, deleted meanwhile or another user's (RG-90), and for a link, whose preview
// NextPreviewWithoutCover gives.
func (s *Store) ImageToCopy(ctx context.Context, userID, itemID string) (path string, err error) {
	err = s.db.QueryRowContext(ctx,
		`SELECT a.path FROM items i `+firstImage+` WHERE i.user_id = ? AND i.id = ? AND i.kind = 'image' AND `+coverable,
		userID, itemID).Scan(&path)
	if errors.Is(err, sql.ErrNoRows) {
		return "", ErrNotFound
	}
	if err != nil {
		return "", fmt.Errorf("read image to copy: %w", err)
	}
	return path, nil
}

// ImageWithoutCover is an image, captured or shared as a preview, whose cover is still to be made.
type ImageWithoutCover struct {
	ItemID string
	Path   string // of the image to copy, the first of the item
	Tries  int    // how many times it was looked at
}

// NextImageWithoutCover returns the image of userID to copy after the image after, nil for the first, in
// the night that started at night, nil without any: the newest of those never looked at, then of those to
// try again, the least tried first (image-covers design D5). A shared preview is among them (RG-154). An
// image looked at since the start of the night waits for another one, and one whose look could not be
// written is behind after.
func (s *Store) NextImageWithoutCover(ctx context.Context, userID string, night time.Time, after *ImageWithoutCover) (*ImageWithoutCover, error) {
	return s.nextImage(ctx, userID, after, uncovered, night.UTC().Format(TimeLayout))
}

// NextPreviewWithoutCover returns the shared preview of userID to copy after the one after, nil for the
// first, nil without any: the newest of those never looked at (link-preview design D5). One to try again
// is left to the night, and so is a captured image.
func (s *Store) NextPreviewWithoutCover(ctx context.Context, userID string, after *ImageWithoutCover) (*ImageWithoutCover, error) {
	return s.nextImage(ctx, userID, after, `i.kind = 'link' AND c.item_id IS NULL`)
}

// nextImage returns the first image of userID that may get a cover and meets condition, on an item i and
// the row c of its cover, after the image after.
func (s *Store) nextImage(ctx context.Context, userID string, after *ImageWithoutCover, condition string, args ...any) (*ImageWithoutCover, error) {
	query := `SELECT i.id, a.path, COALESCE(c.tries, 0) FROM items i ` + firstImage + `
		LEFT JOIN item_covers c ON c.item_id = i.id AND c.user_id = i.user_id
		WHERE i.user_id = ? AND ` + coverable + ` AND ` + condition
	args = append([]any{userID}, args...)
	if after != nil {
		query += ` AND (COALESCE(c.tries, 0) > ? OR (COALESCE(c.tries, 0) = ? AND i.id < ?))`
		args = append(args, after.Tries, after.Tries, after.ItemID)
	}
	var image ImageWithoutCover
	err := s.db.QueryRowContext(ctx, query+` ORDER BY COALESCE(c.tries, 0), i.id DESC LIMIT 1`, args...).
		Scan(&image.ItemID, &image.Path, &image.Tries)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("next image without cover: %w", err)
	}
	return &image, nil
}

// WaitingLinks returns the addresses of the links of userID that wait for their extraction or for the
// nightly batch.
func (s *Store) WaitingLinks(ctx context.Context, userID string) ([]string, error) {
	rows, err := s.db.QueryContext(ctx,
		`SELECT url FROM items WHERE user_id = ? AND kind = 'link' AND url IS NOT NULL
		   AND ((status = 'queued' AND deleted_at IS NULL) OR (`+waitingForAnalysis+`))`, userID)
	if err != nil {
		return nil, fmt.Errorf("list waiting links: %w", err)
	}
	defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
	var links []string
	for rows.Next() {
		var link string
		if err := rows.Scan(&link); err != nil {
			return nil, fmt.Errorf("list waiting links: %w", err)
		}
		links = append(links, link)
	}
	if err := rows.Err(); err != nil {
		return nil, fmt.Errorf("list waiting links: %w", err)
	}
	return links, nil
}

// ServedImage is an image file served to its owner: an asset of an item, or its cover.
type ServedImage struct {
	ID       string
	Path     string // relative to the assets directory
	MimeType string
}

// ServedImage returns the asset or the cover id of userID, or ErrNotFound, for an unknown one as for
// another user's (RG-90).
func (s *Store) ServedImage(ctx context.Context, userID, id string) (ServedImage, error) {
	image := ServedImage{ID: id}
	err := s.db.QueryRowContext(ctx,
		`SELECT path, mime_type FROM assets WHERE user_id = ? AND id = ?
		 UNION ALL
		 SELECT path, 'image/jpeg' FROM item_covers WHERE user_id = ? AND id = ?`,
		userID, id, userID, id).Scan(&image.Path, &image.MimeType)
	if errors.Is(err, sql.ErrNoRows) {
		return ServedImage{}, ErrNotFound
	}
	if err != nil {
		return ServedImage{}, fmt.Errorf("read served image: %w", err)
	}
	return image, nil
}

// loadCovers reads the covers of items in bulk, a query per bulkChunk ids, and sets them on each
// item; every query is filtered by userID (RG-90).
func loadCovers(ctx context.Context, db querier, userID string, items []Item) error {
	return inChunks(userID, items, func(in string, args []any, index map[string]int) error {
		rows, err := db.QueryContext(ctx,
			`SELECT item_id, id, width, height FROM item_covers WHERE user_id = ? AND item_id IN `+in+` AND outcome = 'kept'`, args...)
		if err != nil {
			return fmt.Errorf("list covers: %w", err)
		}
		defer func() { _ = rows.Close() }() // read only: rows.Err below reports what matters
		for rows.Next() {
			var (
				itemID string
				cover  Cover
			)
			if err := rows.Scan(&itemID, &cover.ID, &cover.Width, &cover.Height); err != nil {
				return fmt.Errorf("list covers: %w", err)
			}
			items[index[itemID]].Cover = &cover
		}
		if err := rows.Err(); err != nil {
			return fmt.Errorf("list covers: %w", err)
		}
		return nil
	})
}

// coverFile returns the id and the path of the cover of the item itemID of userID, nil without one,
// for the deletion of its file.
func coverFile(ctx context.Context, db querier, userID, itemID string) (*DeletedCover, error) {
	var file DeletedCover
	err := db.QueryRowContext(ctx,
		`SELECT id, path FROM item_covers WHERE user_id = ? AND item_id = ? AND outcome = 'kept'`, userID, itemID).Scan(&file.ID, &file.Path)
	if errors.Is(err, sql.ErrNoRows) {
		return nil, nil
	}
	if err != nil {
		return nil, fmt.Errorf("read cover: %w", err)
	}
	return &file, nil
}
