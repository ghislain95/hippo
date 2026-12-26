-- +goose Up
-- E7-06 (change capture-note, design D8, ADR-0059): what the capture note of an item made its last
-- analysis leave out of the fiche, and what it adds to the content, each on one line, NULL for nothing
-- (RG-155). Synced and exported with the item, never sent to the AI but for the line left out in a second
-- pass (RG-39), and not searched: the note itself is. Two empty columns; no row is rewritten, no trigger
-- changes and no sequence advances, so that no item is synced again.
ALTER TABLE items ADD COLUMN note_left_out TEXT;
ALTER TABLE items ADD COLUMN note_added    TEXT;
