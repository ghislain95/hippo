-- +goose Up
-- E10-17 (change hundredth-item, design D4): the hundreds of filed items reached before this update count
-- as celebrated (RG-153), so that the first review after it is silent. A new key of settings,
-- celebrated_hundred: the last hundred celebrated, then a space and the name of the completion it was
-- answered to (Completion-Id), left out here since none was; no row before a first hundred. No item is
-- rewritten and no sequence advances: nothing is synced again.
INSERT INTO settings (user_id, key, value)
SELECT user_id, 'celebrated_hundred', CAST(COUNT(*) / 100 * 100 AS TEXT)
  FROM items
 WHERE category_id IS NOT NULL AND deleted_at IS NULL
 GROUP BY user_id
HAVING COUNT(*) >= 100;
