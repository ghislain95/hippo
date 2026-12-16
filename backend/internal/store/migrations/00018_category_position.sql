-- +goose Up
-- The position of a category among its siblings, the roots or the categories directly under one
-- same category (change category-order, RG-132): 1, 2, 3 and so on as the user arranged them, NULL
-- when it has none. Siblings with a position come first, then the others by name.
--
-- No row is written: every category starts without a position, which is the alphabetical order of
-- before. Neither a change_seq, nor the sequence, nor the database epoch moves (design D1).
ALTER TABLE categories ADD COLUMN position INTEGER CHECK (position IS NULL OR position >= 1);
