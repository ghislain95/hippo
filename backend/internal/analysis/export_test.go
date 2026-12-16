package analysis

import (
	"context"

	"github.com/ghislain95/hippo/backend/internal/store"
)

// SegmentFileSize is the size of the segment file of r: the requests kept, nothing more.
func SegmentFileSize(r *Requests) (int64, error) {
	info, err := r.segW.Stat()
	if err != nil {
		return 0, err
	}
	return info.Size(), nil
}

// WithSelected makes the pass hand the request building the queue selected returns instead of
// the selection, as if the selection had let it through (RG-12 tests).
func WithSelected(cfg *PassConfig, selected func(userID string, queue []store.AnalysisQueueItem) []store.AnalysisQueueItem) {
	cfg.selected = selected
}

// WithBeforeSubmit runs hook after the requests are written and before the submission
// transaction (RG-12 tests).
func WithBeforeSubmit(cfg *PassConfig, hook func(ctx context.Context, userID string, ids []string)) {
	cfg.beforeSubmit = hook
}

// Match is the decision of the reconciliation for one pending batch.
type Match = match

// MatchPending is the matching rule of the reconciliation (design.md D8).
func MatchPending(pending []store.Batch, listed []BatchInfo, recorded map[string]bool) []Match {
	return matchPending(pending, listed, recorded)
}

// WithAfterSubmit runs hook right after the submission transaction, before the body is sent
// (RG-12 and D7 tests).
func WithAfterSubmit(cfg *PassConfig, hook func(ctx context.Context, userID, batchID string)) {
	cfg.afterSubmit = hook
}

// WithBeforeRewrite runs hook before each rewrite of the body after items made private were
// left out; its error fails the rewrite (RG-12 and D7 tests).
func WithBeforeRewrite(cfg *PassConfig, hook func(ctx context.Context, userID, batchID string) error) {
	cfg.beforeRewrite = hook
}

// FollowReport is what following one batch did (results.go).
type FollowReport = followReport

// ItemReport is the outcome of one line of a batch's results.
type ItemReport = itemReport

// FollowBatch follows the batch b of userID once with p, holding the pass mutex as Pass.Follow
// will (apply-batch-results design D1).
func FollowBatch(ctx context.Context, p *Pass, userID string, b store.Batch) FollowReport {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.followBatch(ctx, userID, b)
}

// WithBeforeSend runs hook between the request building of an immediate analysis and its last
// privacy check before the call (RG-12 tests, analyze-and-retry design D12).
func WithBeforeSend(cfg *PassConfig, hook func(ctx context.Context, userID, itemID string)) {
	cfg.beforeSend = hook
}

// SetAfterLock runs hook in Analyze right after the pass lock is taken, before the checks
// under it (tests of a shutdown starting in that window).
func SetAfterLock(p *Pass, hook func()) { p.afterLock = hook }

// WithBeforeSecond runs hook between the first fiche of an item, written and checked, and the
// last checks before its second call (RG-12 and RG-39 tests, haiku-5-5 design D7).
func WithBeforeSecond(cfg *PassConfig, hook func(ctx context.Context, userID, itemID string)) {
	cfg.beforeSecond = hook
}
