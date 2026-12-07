# Design

## Context

- `display_color` is the category's `color`, else its root's (RG-59), else `store.DefaultCategoryColor`, today the provisional `#3A5BC7` (`backend/internal/store/sync.go:80-96`, change `read-api`, moved to the store by `morning-review`). The sync reads the root's colour with `LEFT JOIN categories r ON r.id = c.parent_id AND r.user_id = c.user_id`, tombstones not filtered (`sync.go:347`); a live subcategory never has a deleted root (« Only an empty category is deleted », a merge moves the subcategories first).
- The starting tree is written in Go (`startingTree`, `seedCategories`, `insertStartingCategory` in `internal/store/categories.go`): roots and subcategories without colour, one `nextChangeSeq` value per row, and `users.categories_seeded_at` set **to the same `date` string as every seeded row's `created_at`**, in the same transaction, since the first version (`aa3dbaf`, checked in `git log -S`). A user created before E3-01 is seeded at the next start by `EnsureSingleUser`, after the migrations (`store.Open` migrates, `EnsureSingleUser` runs later).
- A tombstone of a category has `name` and `name_key` empty and no colour (`category_edit.go:340`, RG-79). Test fixtures of migrations may keep the name (version 11 seed, id 904).
- The app already holds the nine light → dark pairs (`app/src/ui/categoryPalette.ts`, change `app-category-palette`); the light colours equal the proposal's, swatch by swatch. It draws a subcategory from the root it holds (offline-cache « A category's colour is its own, else its root's »), so the order of the rows in a sync does not matter for the colour.
- Migrations: goose v3.29.0 runs each SQL migration and its version row in one transaction on one `*sql.Conn` (`github.com/pressly/goose/v3@v3.29.0/provider_run.go:203-220`, `beginTx` at `:259-275`). The bundled SQLite is 3.54.1 (`modernc.org/sqlite@v1.63.0/lib/sqlite.go:4562`): window functions (3.25) and `strftime('%f')` (`SS.SSS`) are available.
- Precedent for the sequence in SQL: `00006_analysis.sql` (one value per seeded content type), allowed by the exception of `docs/dev/conventions-backend.md` « Stockage SQLite ».

## Goals / Non-Goals

Goals: the starting roots carry their palette colour, for a new user and for the existing database; the default becomes `#3F71D3`; every category whose `display_color` changes reaches the app's copy at the next incremental sync.

Non-goals: see the proposal (no colour given to a root created later, no palette in the API, nothing recoloured that the user coloured or renamed).

## Contract, migration, prompt

- **API contract**: none. `Category.color` and `display_color` already exist; no operation or schema changes, no `make generate` diff.
- **Migration**: yes, a new file `backend/internal/store/migrations/00014_category_palette.sql` (00013 is the last on `origin/main` at `b8a972a`; renumber if another migration lands first, re-checked at the merge). No existing migration is edited. Data only: no table, column, index or constraint changes.
- **Prompt and fiche schemas**: none. The référentiel sent to the AI carries no colour (RG-52; `internal/analysis` reads no colour).

## Packages touched

- `backend/internal/store`: `categories.go` (palette in `startingTree`, seeding with the root's colour), `sync.go` (`DefaultCategoryColor`), `migrations/00014_category_palette.sql`, tests (`categories_test.go`, `sync_test.go`, new `migrations_palette_test.go`).
- `backend/internal/httpapi`, `backend/internal/library`: tests only (starting tree listed with colours; the default value).
- No app folder, no `api/openapi.yaml` operation or schema.

## Decisions

### D1. The palette lives in `startingTree`

`startingRoot` gains a `color string` field, written next to each root's name and description in `startingTree` (`#RRGGBB` upper case, as RG-59 and the store write them). `seedCategories` passes `&root.color` for a root and `nil` for a subcategory: `insertStartingCategory` gains a `color *string` parameter and writes the column. One source for the seeding; the migration repeats the nine pairs in SQL, because a migration is SQL only (ADR-0032), and a test proves both agree (D7).

No exported palette: nothing outside the store reads it, and the app keeps its own pairs (option A).

### D2. The default constant

`DefaultCategoryColor = "#3F71D3"`, the Dev blue (proposal, Q1 A). Its comment says that it is the Dev blue of the palette, and that changing it changes the displayed colour of every category falling back to it, so that such a change needs a migration that advances them (this change's D4) — the constant alone advances nothing. Its callers are unchanged (`SyncCategory.DisplayColor`; tests in `httpapi`, `library`, `store` read the constant, except `store/sync_test.go:97,105`, which pin the value and are updated).

### D3. Which roots get their colour (matching rule)

A row of `categories` gets the palette colour of its name when all of these hold:

| Condition | SQL | Why |
| --- | --- | --- |
| live | `deleted_at IS NULL` | a tombstone keeps no colour (RG-79); deleted by hand and merged alike |
| root | `parent_id IS NULL` | a starting root moved under another root is a subcategory now |
| no colour of its own | `color IS NULL` | a colour the user chose is kept (proposal, Non-goals) |
| active | `status = 'active'` | a starting root is seeded active and never becomes proposed (RG-72); kept as a guard |
| exact starting name | `name = <palette name>` (binary) | a renamed root is left as it is, case included: « actu tech » is a rename. `name_key` is not used: it would colour « dev » and « Jeux video », which the user wrote |
| seeded with the starting tree | `created_at = (SELECT categories_seeded_at FROM users u WHERE u.id = categories.user_id)` | a root the user or the AI created later under a starting name (after deleting or renaming the starting one) is not a starting root (proposal, Non-goals) |

The last condition is what the proposal means by « its starting name »: a seeded category has `created_at` equal to its user's `categories_seeded_at`, byte for byte (Context); a creation by `CreateCategory` or `resolveProposedCategory` is stamped by the clock of a later request, after the seeding commit. A user not seeded yet (`categories_seeded_at` NULL) matches nothing and gets the coloured tree from Go at the next start.

Accepted edge case: a seeded category renamed to another starting root's name (e.g. « Cuisine » renamed « Plantes » after « Plantes » was deleted, or « Lille » moved to the top and renamed) gets that name's colour. The database keeps no former name; the colour then matches the name the user sees. A root renamed away and back to its own starting name gets its colour.

### D4. Which categories change their displayed colour (affected set)

Before the migration, a live category displays the old default `#3A5BC7` exactly when its own colour is NULL and its root's is NULL (or it is a root). After it, each of them displays either a palette colour (a root coloured by D3, or a subcategory of one) or the new default `#3F71D3`: all of them change, and no other live category does (its own or its root's colour is unchanged). So the affected set is computed on the state **before** any write:

```sql
c.deleted_at IS NULL AND c.color IS NULL AND r.color IS NULL
-- FROM categories c LEFT JOIN categories r ON r.id = c.parent_id AND r.user_id = c.user_id
```

the same join as the sync's root colour (`sync.go:347`), every user, active and proposed alike. It contains every root coloured by D3. It excludes tombstones (the sync answers them without colour; advancing them would also move them past a purge horizon for nothing), a subcategory coloured by the user, and the subcategories of a root the user coloured. A category coloured `#3A5BC7` by the user (an old provisional swatch) has a colour of its own: unaffected.

### D5. The migration, statement by statement

`00014_category_palette.sql`, one transaction (goose), header comment citing this change, the exception of the sequence (as `00006` does) and the database-wide scope (as the migrations and `fillCategoryKeys` already are, `conventions-backend.md` « Stockage SQLite »):

```sql
-- +goose Up
CREATE TEMP TABLE category_palette (name TEXT PRIMARY KEY, color TEXT NOT NULL) STRICT;
INSERT INTO category_palette (name, color) VALUES
    ('Dev', '#3F71D3'), ('IA', '#895FC9'), ('Infra & DevOps', '#088187'),
    ('Actu tech', '#667789'), ('Maison & quotidien', '#946F04'), ('Cuisine', '#BC5805'),
    ('Plantes', '#32851B'), ('Jeux vidéo', '#AD52A7'), ('Voyages & sorties', '#C64955');

-- D4, on the state before any write; seq_offset = 1..N in id order
CREATE TEMP TABLE category_palette_changes (id INTEGER PRIMARY KEY, seq_offset INTEGER NOT NULL UNIQUE) STRICT;
INSERT INTO category_palette_changes (id, seq_offset)
SELECT c.id, ROW_NUMBER() OVER (ORDER BY c.id)
  FROM categories c LEFT JOIN categories r ON r.id = c.parent_id AND r.user_id = c.user_id
 WHERE c.deleted_at IS NULL AND c.color IS NULL AND r.color IS NULL;

-- D3
UPDATE categories
   SET color = (SELECT p.color FROM category_palette p WHERE p.name = categories.name)
 WHERE deleted_at IS NULL AND parent_id IS NULL AND color IS NULL AND status = 'active'
   AND name IN (SELECT name FROM category_palette)
   AND created_at = (SELECT u.categories_seeded_at FROM users u WHERE u.id = categories.user_id);

-- one value per changed row, after the current sequence, then the sequence itself
UPDATE categories
   SET change_seq = (SELECT value FROM sync_sequence WHERE id = 1)
                  + (SELECT x.seq_offset FROM category_palette_changes x WHERE x.id = categories.id),
       updated_at = strftime('%Y-%m-%dT%H:%M:%fZ', 'now')
 WHERE id IN (SELECT id FROM category_palette_changes);
UPDATE sync_sequence SET value = value + (SELECT COUNT(*) FROM category_palette_changes) WHERE id = 1;

DROP TABLE category_palette_changes;
DROP TABLE category_palette;
```

Choices:

- **Temporary tables** rather than CTEs repeated in each statement: the affected set must be read before the colours are written, and a CTE re-read by an `UPDATE` of the same table would see a half-written state. They live on goose's connection, inside its transaction, and are dropped before the commit, so nothing outlives the migration on a pooled connection. Correlated subqueries rather than `UPDATE … FROM`: both work on 3.54.1; the subqueries keep the statements readable and need nothing past 3.25.
- **Dry run**: these statements were run on a scratch database with the `sqlite3` 3.54.0 CLI (a starting root, its subcategory, a user-coloured root and its subcategory, a tombstone bearing a starting name, a root created later under a starting name, a case-only rename, a second user's root): colours, `change_seq` 101 to 105 in id order and `sync_sequence` 105 as expected. Not a substitute for the tests of D7.
- **Sequence**: values `S+1 … S+N`, where `S` is `sync_sequence.value` read before the last statement raises it to `S+N`: exactly one value per changed row, strictly increasing in id order, none shared with another row, `MAX(change_seq)` never read. N = 0 writes nothing (an empty or not yet seeded database). Order by id is the order of `touchInheriting` and puts each starting root before its subcategories; the app's copy does not depend on it (Context).
- **`updated_at`**: `strftime('%Y-%m-%dT%H:%M:%fZ', 'now')` writes `2006-01-02T15:04:05.000Z`, the layout `store.TimeLayout` (`store.go:28`) parses, as `00006` already does; `'now'` is fixed within one statement (https://sqlite.org/lang_datefunc.html, « The 'now' argument … returns exactly the same value for multiple invocations within the same sqlite3_step() call »; current doc, not pinned to 3.54.1). UTC, so later than any `updated_at` the service wrote before, barring a clock set back.
- **Not written**: `sync_sequence.purged_through` (the horizon moves only with a purge, and no tombstone is touched), `database_epoch` (a token of the same database stays valid, so the copy syncs incrementally instead of starting over), `name`, `name_key`, `description`, `status`, `parent_id`, `created_at`, items, types, tags, users.
- **Once**: goose records version 14 in the same transaction; a failure rolls everything back and the start-up fails, as for any migration (RG-99: the update is then reported and the backup of before the update is there).

### D6. Guarantees on the paths touched

- **RG-90**: the migration is database-wide by nature (every user's categories), like `00006` and `fillCategoryKeys`. Every join between rows ties the user: the root by `r.user_id = c.user_id`, the seeding date by `u.id = categories.user_id`; a test with two users proves a user's palette never colours or advances the other's beyond its own rows (D7). The seeding stays inside `seedCategories`, per user.
- **RG-12**: no path to the AI; the colour is not in the référentiel. Nothing to test beyond the existing référentiel tests.
- **RG-81**: no AI call.
- **Logs**: the migration logs nothing; goose's start-up line names the version only.

### D7. Tests

All on real SQLite (`docs/dev/testing.md`); the migration tests seed version 13 in SQL, the only exception to « data through the store ».

- **Seeding** (`store/categories_test.go`): the test's own copy of the starting tree (an oracle independent of `startingTree`) gains the nine colours; `assertStartingTree` expects each root's colour and NULL for each subcategory; existing subtests (`CreateUser`, catch-up of a user created before the categories, two users) keep their assertions.
- **Default** (`store/sync_test.go`): the `DisplayColor` table and the pinned value become `#3F71D3`.
- **Migration** (`store/migrations_palette_test.go`, package `store_test`): `version13(t)` = `version12(t)`, `CreateAtVersion(t, path, 13)`, then SQL on top of the version-6 starting tree of the first user (`created_at` = `categories_seeded_at` = `2026-11-06T10:00:00.000Z`): « Actu tech » renamed « actu tech », « Plantes » renamed « Plantes vertes » and a user root « Plantes » created on `2026-11-20`, « Cuisine » moved under « Maison & quotidien », « Infra & DevOps » coloured `#AA0000`, « Modèles » coloured `#123456`, « Jeux vidéo » merged into « IA » keeping its name (`deleted_at`, `merged_into_id`); the second user gets a starting root « Cuisine » with `created_at` = its `categories_seeded_at`; existing rows 901 to 905 give a user root and its subcategory, a proposed root, a tombstone and the second user's own root. `name_key` is written for every row it adds or renames, distinct under each parent. Each subtest is named after its scenario and asserts, on the raw database and through `ListCategories` / `ReadSync` of a store opened on the migrated file:
  - colours: exactly « Dev », « IA », « Maison & quotidien », « Voyages & sorties » and the second user's « Cuisine » coloured, with the oracle's values; every other row's `color` as before;
  - display colours through `ListCategories` as in the scenarios;
  - the changed set equals D4 computed by the test on the version-13 rows (in Go, from the dump, not by re-running the SQL), their `change_seq` are `S+1 … S+N` in id order, `sync_sequence.value` = `S+N`, `purged_through` and the epoch unchanged, `updated_at` parses with `store.TimeLayout` and lies between the test's start and end;
  - nothing else written: `dumpRows` before and after, with the expected changes applied to the « before » lines, are equal (every table);
  - the incremental read `ReadSync(user, SyncWindow{From: S, Limit: 500})` answers exactly the user's changed categories (the « next incremental sync » with a token of bound `S`: the token's other checks read the epoch and the horizon, asserted unchanged), and none of the second user's;
  - untouched tree: on a version-13 base where nothing was edited, the nine roots take the oracle's colours, and the same colours as `CreateUser` gives a new user in the same test (the SQL palette and `startingTree` agree byte for byte, accents included);
  - once: open the migrated file, `UpdateCategory` « Cuisine » colour null and « Voyages & sorties » `#AA0000`, close, open again: both kept, version 14;
  - empty: `CreateAtVersion(13)` without data, then migrate: sequence and dump unchanged.
- **API and library** (`httpapi/categories_test.go` « The starting tree is listed », « The list gives the colour to display »; `httpapi/sync_test.go`, `sync_categories_test.go`; `library/sync_test.go`): the starting tree now carries colours, the default reads the constant. Every test that assumed a starting root without colour is updated to the oracle's value (git grep `defaultColor`, `"color": nil` on starting names, `display_color`).

### D8. Vocabulary

Terms used by this change, proposed to `docs/glossary.md` (task 1.5):

- **Palette des catégories** — `startingTree` (colour of each starting root, server), `CATEGORY_PALETTE` (app): the nine colours chosen on 7 December 2026, one per starting root, light on the server, light → dark pairs in the app.
- **Couleur affichée** — `display_color`, `SyncCategory.DisplayColor`: the category's colour, else its root's, else the default colour (RG-59).
- **Couleur par défaut** — `DefaultCategoryColor`: `#3F71D3`, the Dev blue, for a category with no colour of its own nor from its root.

No existing term changes meaning.

## Risks / Trade-offs

- [A root created by the user without colour looks like Dev] → chosen (Q1 A); the user recolours it with a swatch.
- [The migration writes Ghislain's real data] → decided with Ghislain (stop case « données réelles », 7 December 2026); data only, one transaction, the backup of RG-98/RG-99 is taken before the update; colours only on rows matching D3, the rest is `change_seq` and `updated_at` of live categories.
- [An NFD-encoded name in the SQL file would match nothing] → the « untouched tree » test compares with the Go seeding, accents included.
- [`created_at` = `categories_seeded_at` as the mark of a starting row] → true for every seeding since E3-01 (same `date` variable); a future change to the seeding that writes two different instants would break only a re-run, and goose never re-runs 00014 on a migrated database.
- [A token older than the update] → its bound is below `S+1`: the next incremental sync answers the changed categories (~24 for Ghislain, plus proposals and his own roots); one page at the default limit.
- [Default changed again later] → the comment of `DefaultCategoryColor` (D2) and `conventions-backend.md` say it needs a migration advancing the affected rows, as here.

## Migration Plan

1. Merge: the image is published; nothing runs until the NAS updates.
2. 4 am (RG-99): backup, then the new image starts, `store.Open` applies 00014 in one transaction, then the service listens. A failure leaves the database at version 13 and the update fails, reported in the NAS log.
3. The app's next incremental sync answers the changed categories; the copy replaces them by id (upsert), its subcategories derived from their root. No full resync, no app update.
4. Restoring a backup of before the update: the restored database is at version 13 and gets a new epoch (`store.Snapshot`), the app resyncs everything (RG-98), and the next start re-applies 00014 to it, with the same result on its rows.
5. Rollback: no down migration (ADR-0032); restoring the backup of before the update brings back the old colours with an older image (runbook NAS §8).

## Deviations from this design during the implementation

No decision changed (D1 to D6 as written; the SQL of D5 is the file, its header comment added). The tests of D7 go slightly further, and three existing tests had to follow the new migration:

- **Fixture** (`migrations_palette_test.go`): `version13Untouched` fills the `name_key` of the version-6 rows in Go (`naming.CategoryKey`), as `fillCategoryKeys` did on any database in service, and sets `sync_sequence` to 5000 and `purged_through` to 3 (non-zero, so that « unchanged » proves something). `version13` gives the second user a seeding date of its own (`2026-11-08T09:00:00.000Z`) and one more row, 908, a root « Dev » of the second user dated the **first** user's seeding: it must stay uncoloured, which proves the seeding date is read for the row's own user (D6). Ids 906 (the user's later « Plantes ») and 907 (the second user's starting « Cuisine ») are fixed.
- **Byte-for-byte palette**: besides the « untouched tree » comparison with `CreateUser`, a subtest reads the embedded `00014_category_palette.sql` and compares its nine `(name, color)` pairs, in order, with the Go `startingTree` (test-only helpers `store.StartingPaletteForTest`, `store.MigrationSQLForTest` in `export_test.go`).
- **Older binary**: « an older binary opens a version 14 base without applying anything », as each earlier migration has.
- **Existing tests that assumed no migration after them moves the sequence**: `TestMigrationEditAndDelete` « adds a zero purge horizon and keeps the sequence » now migrates up to 00010 only (its sibling subtest already does), and `TestCategoryKeysBackfill` expects `9 + 24 + 24` (00014 advances the 24 starting categories of the version-6 seed, the backfill none). Same assertions otherwise.
- **No-op edits**: `store` `TestUpdateCategory` « an edit that changes nothing writes nothing » and `httpapi` « An edit that changes nothing writes nothing » send « Cuisine »'s current colour (now its palette colour) instead of `null`, as the scenario says (« its current … colour »); the store variant also clears the colour of « Cloud », which has none, so that a cleared colour equal to none stays covered.
