-- +goose Up
-- E7-03 (change analysis-cost): what the analyses of an item have cost since this migration, in
-- millionths of a US dollar (RG-105; design D1, D5). Past costs are not added: no row is written
-- and no sequence advances, so that no item is synced again.
ALTER TABLE items ADD COLUMN analysis_cost_micro_usd INTEGER CHECK (analysis_cost_micro_usd > 0); -- NULL: nothing counted
