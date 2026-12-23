package main

import (
	"context"
	"log/slog"
	"time"

	"github.com/ghislain95/hippo/backend/internal/assetfs"
	"github.com/ghislain95/hippo/backend/internal/store"
)

// The maintenance of the data at start-up and before the nightly backup (edit-and-delete
// design D8, D9; news-collect design D10; news-edition design D8; news-follow design D11). All run across every user, as
// the migrations do: they read no content and answer no client, the documented exception to
// RG-90. Their logs hold counts only, never a file name nor the content of an item, of an article,
// of an edition or of a followed event.

// purgeTombstones removes the tombstones deleted more than 30 days before now (RG-79). A failure
// is logged at error level and stops nothing: neither the start-up nor the backup that follows.
func purgeTombstones(ctx context.Context, st *store.Store, now time.Time, logger *slog.Logger) {
	counts, err := st.PurgeTombstones(ctx, now.Add(-store.TombstoneRetention))
	if err != nil {
		// The store's errors name tables and statements, never a value of a row.
		logger.ErrorContext(ctx, "purge tombstones", slog.String("error", err.Error()))
		return
	}
	logger.InfoContext(ctx, "purge tombstones",
		slog.Int("items", counts.Items), slog.Int("categories", counts.Categories),
		slog.Int("content_types", counts.ContentTypes), slog.Int("tags", counts.Tags),
		slog.Int("former_tag_names", counts.FormerTagNames), slog.Int64("purged_through", counts.PurgedThrough))
}

// purgeNewsArticles deletes the watch articles collected more than 30 days before now (RG-113),
// whether the reading of the sources is on or not. A failure is logged at error level and stops
// nothing, as for the tombstones.
func purgeNewsArticles(ctx context.Context, st *store.Store, now time.Time, logger *slog.Logger) {
	count, err := st.PurgeFeedEntries(ctx, now.Add(-store.FeedEntryRetention))
	if err != nil {
		// The store's errors name tables and statements, never a value of a row.
		logger.ErrorContext(ctx, "purge news articles", slog.String("error", err.Error()))
		return
	}
	logger.InfoContext(ctx, "purge news articles", slog.Int("count", count))
}

// purgeNewsEditions deletes the morning editions made more than 30 days before now (RG-114),
// with all they hold, whether the reading of the sources is on or not. A failure is logged at
// error level and stops nothing, as for the tombstones.
func purgeNewsEditions(ctx context.Context, st *store.Store, now time.Time, logger *slog.Logger) {
	count, err := st.PurgeEditions(ctx, now.Add(-store.EditionRetention))
	if err != nil {
		// The store's errors name tables and statements, never a value of a row.
		logger.ErrorContext(ctx, "purge news editions", slog.String("error", err.Error()))
		return
	}
	logger.InfoContext(ctx, "purge news editions", slog.Int("count", count))
}

// purgeFollows deletes the followed events stopped more than 30 days before now, with their
// threads (RG-128, news-follow design D11). It runs right after purgeNewsEditions: a follow that an
// edition still kept links waits for it. A failure is logged at error level and stops nothing, as for
// the tombstones. The log holds a count, never a title nor an identifier of a follow.
func purgeFollows(ctx context.Context, st *store.Store, now time.Time, logger *slog.Logger) {
	count, err := st.PurgeFollows(ctx, now.Add(-store.FollowRetention))
	if err != nil {
		// The store's errors name tables and statements, never a value of a row.
		logger.ErrorContext(ctx, "purge follows", slog.String("error", err.Error()))
		return
	}
	logger.InfoContext(ctx, "purge follows", slog.Int("count", count))
}

// removeOrphanImages removes the image files no asset nor cover references: a crash between the
// rename of the file of a capture or of a cover and its commit, or a deletion whose file could not be
// removed (RG-79, RG-147, ADR-0004). It runs at start-up only, before the server accepts captures and
// the extraction starts, so that no file under way is ever seen. Only the files named as an asset are
// considered (assetfs.Dir.AssetFiles). When the database holds no asset nor cover at all while such
// files exist, it removes nothing and warns: a new or wrong database must never empty the folder. A
// failure is logged and stops nothing.
func removeOrphanImages(ctx context.Context, st *store.Store, assets *assetfs.Dir, logger *slog.Logger) {
	files, err := assets.AssetFiles()
	if err != nil {
		logger.ErrorContext(ctx, "orphan scan failed", slog.String("error", err.Error())) // assetfs errors name no file
		return
	}
	if len(files) == 0 {
		return
	}
	referenced, err := st.AssetPaths(ctx)
	if err != nil {
		logger.ErrorContext(ctx, "orphan scan failed", slog.String("error", err.Error()))
		return
	}
	if len(referenced) == 0 {
		logger.WarnContext(ctx, "orphan scan skipped", slog.String("reason", "no asset in the database"),
			slog.Int("files", len(files)))
		return
	}
	removed, notRemoved := 0, 0
	var lastErr error
	for _, rel := range files {
		if referenced[rel] {
			continue
		}
		if err := assets.Remove(rel); err != nil {
			notRemoved++
			lastErr = err
			continue
		}
		removed++
	}
	if removed > 0 {
		logger.InfoContext(ctx, "removed orphan images", slog.Int("count", removed))
	}
	if notRemoved > 0 {
		logger.WarnContext(ctx, "orphan images not removed", slog.Int("count", notRemoved),
			slog.String("error", lastErr.Error()))
	}
}
