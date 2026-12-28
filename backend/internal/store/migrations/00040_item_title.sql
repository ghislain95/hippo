-- +goose Up
-- E7-08 (change item-title, design D1, ADR-0060): the title that Hippo gave to an item whose user wrote
-- their own (RG-163), kept up to date by the extraction, the analysis and a changed note; NULL while the
-- title is Hippo's. items.title stays the title shown, that the lists, the search, the sync and the export
-- read. given_title is not NULL if and only if user_edited holds "title". What leaves for the AI reads
-- COALESCE(given_title, title), never title alone (hippoTitle in internal/store). One empty column: no row
-- is rewritten, no trigger changes and no sequence advances, so that no item is synced again.
ALTER TABLE items ADD COLUMN given_title TEXT;
