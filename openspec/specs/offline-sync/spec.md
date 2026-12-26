# offline-sync Specification

## Purpose
Describes what the app pulls into its offline cache through `GET /api/sync`: a full sync of the user's live items with their links to one another, categories, content types and tags, then incremental syncs of what changed since a sync token, deletions as tombstones, page by page, the date of the last review on every page, and when a token or cursor is refused so that the app drops its cache and syncs everything again, including a token older than a purged tombstone.

Terms used below: **the user** is the authenticated user, **another user** a second user of the same database; a **row** is an item, a category, a content type or a tag; a **tombstone** is the `{id, deleted_at}` of a deleted row (a content type by its key); a **full sync** is a sync without `sync_token`, an **incremental sync** one with it; the **modification sequence** is the database-wide counter every write of a row advances (ADR-0035). Every scenario runs on a real SQLite database with every migration applied, in a temporary folder; deleted rows, renamed tags and content types, and the dates of tokens are written by test fixtures or set by a fake clock.

Unless a scenario says « a user just created » or « a new user », its users have the former starting tree: the 24 categories of two levels `docs/metier.md` § 6 held before 16 December 2026, which the only user in production has.

## Requirements

### Requirement: A full sync returns every live row of the user
`GET /api/sync` without `sync_token` SHALL answer, across its pages, every live item, category and tag of the user, private items included, and every live content type, and no tombstone. Other users' items, categories and tags MUST NOT be answered (RG-11, RG-79, RG-90, RG-97, ADR-0018, ADR-0035).

#### Scenario: A first sync returns every live row of the user
- **GIVEN** a user with two items, their 24 starting categories, a tag, and the 7 starting content types
- **WHEN** the user sends `GET /api/sync` with `limit=100`
- **THEN** the answer is `200` with the two items, the 24 categories, the tag and the 7 content types, every `deleted` array empty, `next_cursor` null and a `sync_token`

#### Scenario: A full sync carries no tombstone
- **GIVEN** a user with a live item, a deleted item, a deleted category and a deleted tag
- **WHEN** the user sends a full sync
- **THEN** the live item is answered, none of the deleted rows is answered, and every `deleted` array is empty

#### Scenario: A private item is synced
- **GIVEN** a private item of the user
- **WHEN** the user sends a full sync
- **THEN** the item is answered with `is_private` true and its capture note

#### Scenario: Another user's rows are never synced
- **GIVEN** another user with an item, a private item, a proposed category and a tag
- **WHEN** the user sends a full sync, then an incremental sync after the other user's rows changed again
- **THEN** no answer holds an item, a category or a tag of the other user, nor their ids among the tombstones

### Requirement: A synced item never carries its extracted content
Every item a sync answers SHALL be the complete `Item` the detail answers: fiche, content type key, category id, tag ids in ascending order and assets; it MUST NOT carry `content_text` (RG-79, ADR-0018, ADR-0035).

#### Scenario: A synced item carries its fiche and never its extracted content
- **GIVEN** an analysed link of the user whose extracted content holds the word `zanzibar`, with a fiche, a category and two tags
- **WHEN** the user sends a full sync
- **THEN** the item is answered as `GET /api/items/{item_id}` answers it, with no `content_text` member, and no part of the body holds `zanzibar`

#### Scenario: An item whose stored fiche is unreadable fails the sync
- **GIVEN** an item of the user whose stored fiche does not decode into a fiche of a known template
- **WHEN** the user sends a full sync
- **THEN** the answer is `500` with a generic `detail`, and the log line names the item id and holds nothing of the fiche

### Requirement: Content types are shared, their counts are the user's
Every live content type SHALL be answered to every user, a proposed type's `proposal_reason` included, even when it was written for another user's item: the only data of another user a sync answers, accepted as a V1 limit. A content type's `item_count` SHALL count the user's live items only, private ones included (RG-57, RG-90, ADR-0022).

#### Scenario: A type proposed for another user is synced with its reason
- **GIVEN** a content type `wine` proposed by the analysis of another user's item, with a `proposal_reason`
- **WHEN** the user sends a full sync
- **THEN** the type `wine` is answered with `status` `proposed` and its `proposal_reason`, and `item_count` 0

#### Scenario: A content type counts the user's items only
- **GIVEN** the user with a public `recipe` item, a private `recipe` item and a deleted `recipe` item, and another user with three `recipe` items
- **WHEN** the user sends a full sync
- **THEN** the type `recipe` is answered with `item_count` 2

### Requirement: Categories and tags carry their counts and colours
A category's `item_count` SHALL count the user's live items in it, as their main category or another one, and in every category below it, each item once; a tag's `item_count` the user's live items carrying it. A category's `display_color` SHALL be its own colour, else that of the nearest category above it that has one, else the default category colour `#3F71D3`, the Dev blue of the category palette (RG-50, RG-51, RG-58, RG-59, ADR-0035).

#### Scenario: A category counts the items of its subcategories
- **GIVEN** a root category with one live item, its subcategory with two live items and one deleted item
- **WHEN** the user sends a full sync
- **THEN** the root is answered with `item_count` 3 and the subcategory with `item_count` 2

#### Scenario: A tag counts the user's live items
- **GIVEN** a tag carried by two live items and one deleted item of the user
- **WHEN** the user sends a full sync
- **THEN** the tag is answered with `item_count` 2

#### Scenario: A subcategory inherits the colour of its root
- **GIVEN** a root category with colour `#3A7D44`, a subcategory without colour and a subcategory with colour `#AA0000`
- **WHEN** the user sends a full sync
- **THEN** the first subcategory has `color` null and `display_color` `#3A7D44`, the second `display_color` `#AA0000`

#### Scenario: A category without any colour takes the default colour
- **GIVEN** a root category without colour and its subcategory without colour
- **WHEN** the user sends a full sync
- **THEN** both have `color` null and `display_color` `#3F71D3`

#### Scenario: A category counts the items of every level below
- **GIVEN** a root, a category under it and one under that one, with one live item in each
- **WHEN** the user sends a full sync
- **THEN** they are answered, from the root down, with `item_count` 3, 2 and 1

#### Scenario: A category inherits from the nearest category above that has a colour
- **GIVEN** a root coloured `#3A7D44`, a category without colour under it, and one without colour under that one
- **WHEN** the user sends a full sync
- **THEN** the last is answered with `color` null and `display_color` `#3A7D44`

#### Scenario: An item in several categories counts once in each and above them
- **GIVEN** « Tech » holding « Dev » and « IA », « Cuisine », and one live item in « Dev », and in « IA » and « Cuisine » as other categories
- **WHEN** the user sends a full sync
- **THEN** « Tech », « Dev », « IA » and « Cuisine » are each answered with `item_count` 1

### Requirement: An incremental sync returns what changed since its token
With `sync_token`, a sync SHALL answer every row of the user, and every content type, written since the sync that returned the token: live rows complete, deleted rows as tombstones `{id, deleted_at}` without any other member (a content type by its key). Nothing changed SHALL answer one empty last page with a new token (RG-79, RG-97, ADR-0035).

#### Scenario: An incremental sync returns only what changed since the token
- **GIVEN** a full sync done, then an item made private, a new item captured and a new tag created
- **WHEN** the user sends a sync with the token of the full sync
- **THEN** the answer holds the two items and the tag, and no other row

#### Scenario: Nothing changed returns an empty page with a new token
- **GIVEN** a full sync done, and nothing written since
- **WHEN** the user sends a sync with its token
- **THEN** the answer is `200` with every array empty, `next_cursor` null and a `sync_token`

#### Scenario: Deleted rows come as tombstones without content
- **GIVEN** a full sync done, then an item, a category and a tag of the user deleted, and a content type merged into another
- **WHEN** the user sends a sync with the token of the full sync
- **THEN** `deleted.items`, `deleted.categories` and `deleted.tags` hold the id and `deleted_at` of each row and no other member, `deleted.content_types` holds the key of the merged type and its `deleted_at`, and none of these rows is in the live arrays

#### Scenario: A row written twice since the token comes once
- **GIVEN** a full sync done, then an item made private and then public again
- **WHEN** the user sends a sync with the token of the full sync
- **THEN** the item is answered once, public

### Requirement: Rows come page by page in modification order
A sync SHALL answer its rows and tombstones in the order of the modification sequence across the four tables, at most `limit` of them per page (default 50, from 1 to 100, rows and tombstones of every table counted together). Only the last page, with `next_cursor` null, SHALL carry the `sync_token` (ADR-0035).

#### Scenario: Rows come in modification order across tables
- **GIVEN** a full sync done, then in this order: an item captured, a tag created, a category deleted, another item changed
- **WHEN** the user sends a sync with the token and `limit=1`, following `next_cursor` until it is null
- **THEN** the four pages hold, in this order, the first item, the tag, the category's tombstone and the second item

#### Scenario: limit counts rows and tombstones of every table
- **GIVEN** a full sync done, then two items captured, a tag created and a category deleted
- **WHEN** the user sends a sync with the token and `limit=3`
- **THEN** the first page holds three entries in total, across `items`, `tags` and `deleted`, and a `next_cursor`; the second page holds the fourth and `next_cursor` null

#### Scenario: Only the last page carries the token
- **GIVEN** a user whose full sync holds 60 rows (the 24 starting categories, the 7 content types and 29 items)
- **WHEN** the user sends a full sync without `limit`, then follows `next_cursor`
- **THEN** the first page holds 50 rows, a `next_cursor` and `sync_token` null; the second holds the rest, `next_cursor` null and a `sync_token`

#### Scenario: A sync limit out of bounds is refused
- **WHEN** the user sends a sync with `limit=0`, then with `limit=101`
- **THEN** both answers are `400` with type `about:blank`

### Requirement: A write during the pages of a sync comes in the next sync
The first page of a sync SHALL fix the upper bound of the modification sequence for every page of that sync: a row written after the first page MUST NOT be answered by the following pages, and SHALL be answered by the next sync, so that no write is ever missed nor answered twice by one sync (RG-97, ADR-0035).

#### Scenario: A write between two pages arrives at the next sync
- **GIVEN** a user with three items, and a full sync with `limit=1` read up to the page that holds the first item
- **WHEN** a new item is captured and the second item is made private, then the user follows `next_cursor` to the last page, then sends a sync with the token of that last page
- **THEN** the items answered by the full sync are the first and the third only, and the next sync answers the new item and the second item, made private

#### Scenario: A row deleted during the pages of a full sync comes as a tombstone next time
- **GIVEN** a user with two items, and a full sync with `limit=1` read up to the page that holds the first item
- **WHEN** the first item is deleted, then the user finishes the full sync, then sends a sync with its token
- **THEN** the next sync holds the tombstone of the first item

### Requirement: A token or cursor that no longer matches the database is refused with 410
A `sync_token` or sync `cursor` whose bound was fixed more than 30 days ago, issued by another database epoch (another database, a restored backup), ahead of the database's modification sequence, or of an unknown format version MUST answer `410` with type `urn:hippo:problem:sync-expired`; the app then drops its cache and syncs everything (RG-97, RG-98, ADR-0035).

#### Scenario: A token older than 30 days answers 410
- **GIVEN** a token returned by a sync 31 days ago
- **WHEN** the user sends a sync with it
- **THEN** the answer is `410` with type `urn:hippo:problem:sync-expired`

#### Scenario: A token younger than 30 days is accepted
- **GIVEN** a token returned by a sync 29 days ago
- **WHEN** the user sends a sync with it
- **THEN** the answer is `200`

#### Scenario: A token from another database answers 410
- **GIVEN** a token returned by a sync of another database
- **WHEN** the user sends a sync with it
- **THEN** the answer is `410` with type `urn:hippo:problem:sync-expired`

#### Scenario: A token ahead of the database answers 410
- **GIVEN** a copy of the database made by hand with the service stopped, then an item written and a sync done on the database, then the copy put back in its place
- **WHEN** the service starts on it and the user sends a sync with the token of that sync
- **THEN** the answer is `410` with type `urn:hippo:problem:sync-expired`

#### Scenario: A token of an unknown version answers 410
- **GIVEN** a token in the format of a version the server does not know
- **WHEN** the user sends a sync with it
- **THEN** the answer is `410` with type `urn:hippo:problem:sync-expired`

#### Scenario: A cursor older than 30 days answers 410
- **GIVEN** a `next_cursor` of a sync whose first page was read 31 days ago
- **WHEN** the user follows it
- **THEN** the answer is `410` with type `urn:hippo:problem:sync-expired`

#### Scenario: A cursor from another database answers 410
- **GIVEN** a `next_cursor` of a sync of another database
- **WHEN** the user follows it
- **THEN** the answer is `410` with type `urn:hippo:problem:sync-expired`

#### Scenario: A cursor ahead of the database answers 410
- **GIVEN** a copy of the database made by hand with the service stopped, then an item written and the first page of a full sync read on the database, then the copy put back in its place
- **WHEN** the service starts on it and the user follows the `next_cursor` of that first page
- **THEN** the answer is `410` with type `urn:hippo:problem:sync-expired`

#### Scenario: A cursor of an unknown version answers 410
- **GIVEN** a sync cursor in the format of a version the server does not know
- **WHEN** the user follows it
- **THEN** the answer is `410` with type `urn:hippo:problem:sync-expired`

#### Scenario: A token survives a restart of the service
- **GIVEN** a token returned by a sync
- **WHEN** the service restarts on the same database and the user sends a sync with the token
- **THEN** the answer is `200`

### Requirement: An unreadable token or cursor is refused with 400
A `sync_token` or `cursor` that cannot be read, a list cursor, or a `cursor` sent with another `sync_token` than the request that issued it MUST answer `400` with type `about:blank` (ADR-0017, ADR-0035).

#### Scenario: An unreadable token is refused
- **WHEN** the user sends a sync with `sync_token=garbage`
- **THEN** the answer is `400` with type `about:blank`

#### Scenario: An unreadable sync cursor is refused
- **WHEN** the user sends a sync with `cursor=garbage`
- **THEN** the answer is `400` with type `about:blank`

#### Scenario: A list cursor is refused by the sync
- **GIVEN** a `next_cursor` returned by `GET /api/items`
- **WHEN** the user sends it to `GET /api/sync`
- **THEN** the answer is `400` with type `about:blank`

#### Scenario: A cursor sent with another sync token is refused
- **GIVEN** a `next_cursor` of an incremental sync started with a token `T1`, and another valid token `T2`
- **WHEN** the user follows the cursor with `T2`, then without any `sync_token`
- **THEN** both answers are `400` with type `about:blank`

#### Scenario: A cursor of a full sync sent with a token is refused
- **GIVEN** a `next_cursor` of a full sync, and a valid token
- **WHEN** the user follows the cursor with that token
- **THEN** the answer is `400` with type `about:blank`

### Requirement: A token or cursor never reveals another user's rows
A token or cursor carries no user: used by another user, it SHALL answer only that other user's rows, filtered as if they had issued it themselves, content types excepted (RG-90, ADR-0022).

#### Scenario: A token used by another user returns only that user's rows
- **GIVEN** the user's token, then an item written by the user and an item written by another user
- **WHEN** the other user sends a sync with the user's token
- **THEN** the answer holds the other user's item and no row of the user

#### Scenario: A cursor used by another user returns only that user's rows
- **GIVEN** a `next_cursor` of a full sync of the user, both users having items
- **WHEN** the other user follows it
- **THEN** every page answered holds only rows of the other user, and content types

### Requirement: Neither the token nor the cursor is logged
No log line SHALL hold a `sync_token`, a sync `cursor` nor any item content, on success, refusal or failure (ADR-0027, ADR-0035).

#### Scenario: A sync logs neither its token nor its cursor
- **GIVEN** an item titled « Tarte tatin », a token and a `next_cursor`
- **WHEN** the user sends a sync with the token, then with the cursor, then with a token from another database
- **THEN** the answers are `200`, `200` and `410`, and no log line holds the token, the cursor nor `Tarte tatin`

### Requirement: A token older than a purged tombstone is refused with 410
A `sync_token` or sync `cursor` whose bound is below the modification sequence of a tombstone already purged MUST answer `410` with type `urn:hippo:problem:sync-expired`, even when it is younger than 30 days, so that the app never keeps a deleted row it could no longer learn about (RG-79, RG-97, ADR-0035).

#### Scenario: A token issued before a purged deletion answers 410
- **GIVEN** a token returned by a sync, then an item of the user deleted, then that tombstone purged
- **WHEN** the user sends a sync with the token
- **THEN** the answer is `410` with type `urn:hippo:problem:sync-expired`

#### Scenario: A token issued after the purged deletion is accepted
- **GIVEN** an item of the user deleted, then a sync that returned a token, then that tombstone purged
- **WHEN** the user sends a sync with the token
- **THEN** the answer is `200`

#### Scenario: A cursor issued before a purged deletion answers 410
- **GIVEN** the first page of a full sync with `limit=1` read, then an item of the user deleted and its tombstone purged
- **WHEN** the user follows the `next_cursor` of that first page
- **THEN** the answer is `410` with type `urn:hippo:problem:sync-expired`

### Requirement: Every page carries the date of the last review
Every page of a sync SHALL carry `last_review_at`, the date of the authenticated user's last review as read with the page, null before any review. The date MUST NOT advance the modification sequence nor count as an entry of the page. The date of another user MUST NOT be answered (RG-70, RG-71, RG-90, RG-97, ADR-0018, ADR-0035).

#### Scenario: A sync before any review carries a null date
- **GIVEN** a user who never completed a review
- **WHEN** the user sends a full sync
- **THEN** every page is answered with `last_review_at` null

#### Scenario: Every page of a sync carries the date of the last review
- **GIVEN** a user with three items and a review completed
- **WHEN** the user sends a full sync with `limit=1` and follows `next_cursor` to the last page
- **THEN** every page carries `last_review_at`, the date the completion answered

#### Scenario: A completed review comes with an empty incremental page
- **GIVEN** a full sync done, then a review completed and nothing else written
- **WHEN** the user sends a sync with the token of the full sync
- **THEN** the answer is one last page with every array empty and `last_review_at` the date the completion answered

#### Scenario: A review completed between two pages shows on the next page
- **GIVEN** a user with three items, a first review completed, and the first page of a full sync with `limit=1` read
- **WHEN** a later review is completed, then the user follows `next_cursor`
- **THEN** the first page carried the first date and the next page carries the later one

#### Scenario: A sync carries the date of its own user
- **GIVEN** another user who completed a review, and the user who never did
- **WHEN** the user sends a full sync, then a sync with a token the other user's sync returned
- **THEN** both answers carry `last_review_at` null

#### Scenario: A database put back answers its own review date
- **GIVEN** a review completed, a copy of the database made with the service stopped, then a later review completed on the database, then the copy put back in its place
- **WHEN** the service starts on it and the user sends a full sync
- **THEN** every page carries the date of the first review

### Requirement: A change of the categories comes with the rows it changes
An incremental sync SHALL answer every category created, edited, accepted, moved or given another position, every item whose main or other categories a merge changed, and the tombstone of every category deleted or merged since its token; it MUST NOT answer a category for a change of its `item_count` only, nor for an edit that changed nothing (RG-72, RG-74, RG-97, ADR-0018, ADR-0035).

#### Scenario: A created, an edited and a deleted category come
- **GIVEN** a full sync done, then a category created, one renamed, one deleted, and one edited with its current values
- **WHEN** the user sends a sync with the token
- **THEN** the answer holds the first two, the tombstone of the third, and no other row

#### Scenario: A merge comes with its items, its subcategories and its tombstones
- **GIVEN** a full sync done, then « Photo », with one item, « Argentique » and « Outils », merged into « Dev », which has « Outils »; one item in the « Outils » of « Photo »
- **WHEN** the user sends a sync with the token
- **THEN** the answer holds the two items in « Dev » and its « Outils », « Argentique » under « Dev », the tombstones of « Photo » and its « Outils », and no other row

#### Scenario: A target made active comes
- **GIVEN** a proposed root, a full sync done, then an active category merged into the root
- **WHEN** the user sends a sync with the token
- **THEN** the answer holds the root, `active`

#### Scenario: A merge comes with the items it is another category of
- **GIVEN** an item in « IA », and in « K8s » as another category, a full sync done, then « K8s » merged into « Kubernetes »
- **WHEN** the user sends a sync with the token
- **THEN** the answer holds the item with « Kubernetes » among its other categories, the tombstone of « K8s », and no other row

### Requirement: A merge is answered after what left the category
The rows a merge moves or makes active SHALL come, in the order of a sync, before the tombstones it leaves, the tombstone of a category before that of the one it was under, so that a copy that applied some pages only does not lack the category of a row it holds, as long as nothing wrote these rows again since the merge (RG-97, ADR-0035).

#### Scenario: The tombstones of a merge come last
- **GIVEN** a full sync done, then a root with two items, a subcategory moved and one reunited, with an item, merged into a proposed root
- **WHEN** the user sends a sync with the token and `limit=1`, following `next_cursor` until it is null
- **THEN** the pages hold the target, then the moved subcategory, then the items, then the tombstone of the reunited subcategory, then that of the root

#### Scenario: The tombstones of a merge reunited on two levels come deepest first
- **GIVEN** a full sync done, then « Photo » holding « Outils », which holds « Tests », merged into « Dev », which holds both names, with one item in each of the six
- **WHEN** the user sends a sync with the token and `limit=1`, following `next_cursor` until it is null
- **THEN** the last three pages hold the tombstones of the « Tests », the « Outils » and « Photo », in that order

### Requirement: A category whose displayed colour changes comes with it
When the displayed colour of a category changes, the category SHALL be answered by the next incremental sync with the new `display_color` and a later `updated_at`: a category recoloured, uncoloured, moved or given another parent by a merge, with every live category below it that inherits its colour, at any level, each after the one above it, and, when a database is migrated from version 13 to the category palette, every live category without colour whose root had none either, each user's, active or proposed. A category whose displayed colour does not change MUST NOT be answered for it: a category with its own colour and those that inherit from it, one under a root coloured by the user, a tombstone. The migration advances the modification sequence by one value per category it changes, in the order of their ids, and writes nothing else. A copy does not need them: it derives the colour from the categories it holds (RG-59, RG-90, ADR-0032, ADR-0035).

#### Scenario: A recoloured root comes with the subcategories that inherit
- **GIVEN** a root with a subcategory without colour, one coloured `#AA0000` and a deleted one, and a full sync done
- **WHEN** the user recolours the root `#3A7D44`, then sends a sync with the token
- **THEN** the answer holds the root, then the first subcategory with `color` null and `display_color` `#3A7D44`, and no other row

#### Scenario: A root that loses its colour comes with the subcategories that inherit
- **GIVEN** a root coloured `#3A7D44` with a subcategory without colour, and a full sync done
- **WHEN** the user edits the root with the colour null, then sends a sync with the token
- **THEN** the answer holds both with `display_color` `#3F71D3`

#### Scenario: A colour that displays the same brings the root only
- **GIVEN** a root without colour with a subcategory without colour, and a full sync done
- **WHEN** the user edits the root with the colour `#3F71D3`, then sends a sync with the token
- **THEN** the answer holds the root only

#### Scenario: A subcategory moved under a coloured root comes with its colour
- **GIVEN** a subcategory without colour, another root coloured `#3A7D44`, and a full sync done
- **WHEN** the user moves the subcategory under that root, then sends a sync with the token
- **THEN** the answer holds the subcategory with `display_color` `#3A7D44`, and no other row

#### Scenario: The palette comes with every category whose displayed colour changes
- **GIVEN** a database at version 13 where the user's starting tree has « Infra & DevOps » coloured `#AA0000`, « Modèles » coloured `#123456`, « Jeux vidéo » merged and a category deleted by hand, plus a root of the user with its subcategory and a proposed root
- **WHEN** the migration of the palette alone is applied, to version 14
- **THEN** the rows past the sequence the database had before are every live category of the user without colour whose root had none, the roots of the palette with their colour, and neither « Infra & DevOps », its subcategories, « Modèles », a tombstone, nor any item, type or tag; and once every migration is applied, an incremental sync from that sequence answers them, the roots of the palette with their colour and the others without a coloured root with `display_color` `#3F71D3`

#### Scenario: The palette advances the sequence once per category it changes
- **GIVEN** the same database at version 13, with a second user holding its starting root « Cuisine » and a root of its own
- **WHEN** the migration of the palette alone is applied, to version 14
- **THEN** the categories changed, both users', take the values following the previous sequence, one each, strictly increasing in the order of their ids; the sequence advanced by their count; the epoch and the purge horizon are unchanged; and every other row of every table, and every other member of these categories, is as before

#### Scenario: Another user's palette never comes
- **GIVEN** the same database at version 13 with a second user
- **WHEN** the backend migrates it and the user sends an incremental sync from the sequence the database had before
- **THEN** none of the second user's categories is answered

#### Scenario: A database without categories migrates without writing
- **GIVEN** a database at version 13 without any category
- **WHEN** the backend applies every migration before that of the starting descriptions
- **THEN** the sequence is unchanged and no row is written

#### Scenario: A recoloured category comes with every level that inherits from it
- **GIVEN** a root, a category without colour under it and one without colour under that one; another under the root coloured `#AA0000`, with one without colour under it; and a full sync done
- **WHEN** the user recolours the root `#3A7D44`, then sends a sync with the token
- **THEN** the answer holds the root, then the two that inherit from it, the upper one first, with `display_color` `#3A7D44`, and no other row

#### Scenario: A moved category brings the levels below whose colour changes
- **GIVEN** a category without colour holding one without colour and one coloured `#AA0000`, a root coloured `#3A7D44`, and a full sync done
- **WHEN** the user moves the first under that root, then sends a sync with the token
- **THEN** the answer holds the category, then the one without colour under it, both with `display_color` `#3A7D44`, and no other row, item included

#### Scenario: A category moved with its own colour comes alone
- **GIVEN** a coloured « Dev » with its subcategories and their items, a root « Tech », and a full sync done
- **WHEN** the user moves « Dev » under « Tech », then sends a sync with the token
- **THEN** the answer holds « Dev » only

#### Scenario: A merge brings the levels below whose colour changes
- **GIVEN** « Photo » coloured `#AA0000`, « Argentique » without colour under it and « Labo » without colour under « Argentique », and a full sync done
- **WHEN** the user merges « Photo » into « Dev », then sends a sync with the token
- **THEN** the answer holds « Argentique » and « Labo » with the `display_color` of « Dev », the tombstone of « Photo », and no other row

### Requirement: A change of the types and tags comes with the rows it changes
An incremental sync SHALL answer every type created, accepted, renamed or described, to every user, every tag of the user renamed or merged, every item of the user a merge moved, and the tombstone of every merged or deleted type and merged tag since its token. It MUST NOT answer an item for a tag rename, a row for a change of its `item_count` only, nor anything for an edit that changed nothing (RG-72, RG-74, RG-97, ADR-0018, ADR-0035).

#### Scenario: An accepted and a renamed type come to every user
- **GIVEN** a full sync done by the user, then another user accepting the proposed `podcast` and renaming `tip`
- **WHEN** the user sends a sync with the token
- **THEN** the answer holds `podcast` `active` and `tip` with its new name, and no other row

#### Scenario: A type merge comes with the user's moved items and its tombstone
- **GIVEN** a full sync done, then `podcast`, with a public and a private item of the user and an item of another user, merged into `resource`
- **WHEN** the user sends a sync with the token
- **THEN** the answer holds the user's two items with the type `resource`, the tombstone of `podcast` by its key, and no other row

#### Scenario: A tag rename comes alone
- **GIVEN** a full sync done, then the tag `golang`, carried by two items, renamed `go`
- **WHEN** the user sends a sync with the token
- **THEN** the answer holds the tag `go` with its id and `item_count` 2, and no item

#### Scenario: A tag merge comes with its items and its tombstone
- **GIVEN** a full sync done, then `golang`, carried by a public and a private item, merged into `go`
- **WHEN** the user sends a sync with the token
- **THEN** the answer holds both items with the id of `go` among their `tag_ids`, the tombstone of `golang`, and neither the tag `go` nor any other row

#### Scenario: Another user's tag changes never come
- **GIVEN** a full sync done, then another user renaming a tag and merging another
- **WHEN** the user sends a sync with the token
- **THEN** the answer is an empty last page

#### Scenario: An edit that changes nothing does not come
- **GIVEN** a full sync done, then `tip` edited with its current name and the tag `go` renamed « Go »
- **WHEN** the user sends a sync with the token
- **THEN** the answer is an empty last page

#### Scenario: A created type comes to every user with its description
- **GIVEN** a full sync done by the user, then another user creating « Podcast » with a description
- **WHEN** the user sends a sync with the token
- **THEN** the answer holds `podcast` `active` with its description and `item_count` 0, and no other row

#### Scenario: A type deleted then created again comes alive only
- **GIVEN** a full sync done holding `podcast`, then `podcast` deleted, a second sync, then « Podcast » created again
- **WHEN** the user sends a sync with the first token, then with the second
- **THEN** the second sync held the tombstone of `podcast` only, and each of these two answers holds `podcast` live and no tombstone

### Requirement: A type or tag merge is answered after what left it
The items a type or tag merge moves SHALL come, in the order of a sync, before the tombstone it leaves, so that a copy that applied some pages only does not lack the type or tag of an item it holds, as long as nothing wrote these items again since the merge (RG-97, ADR-0035).

#### Scenario: The tombstone of a type merge comes last
- **GIVEN** a full sync done, then `podcast`, with two items of the user, merged into `resource`
- **WHEN** the user sends a sync with the token and `limit=1`, following `next_cursor` until it is null
- **THEN** the pages hold the two items, then the tombstone of `podcast`

#### Scenario: The tombstone of a tag merge comes last
- **GIVEN** a full sync done, then `golang`, carried by two items, merged into `go`
- **WHEN** the user sends a sync with the token and `limit=1`, following `next_cursor` until it is null
- **THEN** the pages hold the two items, then the tombstone of `golang`

#### Scenario: A type key used again after the purge comes as a new type
- **GIVEN** a token of a sync done before `podcast` was merged into `resource`, the tombstone of `podcast` purged 31 days later, then a new type `podcast` proposed by the analysis of an item of the user
- **WHEN** the user sends a sync with that token, then a full sync
- **THEN** the first answer is `410 sync-expired`, and the full sync holds the new `podcast`, `proposed`, with `item_count` 1

### Requirement: A category whose displayed icon changes comes with it
When the displayed icon of a category changes, the category SHALL be answered by the next incremental sync with the new `display_icon` and a later `updated_at`: a category given another icon, or none, moved, or given another parent by a merge, with every live category below it whose displayed icon changes, at any level, each after the one above it; a category whose displayed icon and colour both change is answered once. A category whose displayed icon and colour do not change MUST NOT be answered for it. When a database is migrated from version 15, every live category of each user that then displays another icon than `folder`, its own or inherited, SHALL be answered, and no other row but those the starting descriptions change (RG-52): the migration of the icons advances the modification sequence by one value per such category, in the order of their ids (RG-90, RG-130, ADR-0032, ADR-0035).

#### Scenario: A new icon comes with every level that inherits it
- **GIVEN** a root, a category without icon under it and one without icon under that one; another under the root with the icon `film`, with one without icon under it; and a full sync done
- **WHEN** the user gives the root the icon `book`, then sends a sync with the token
- **THEN** the answer holds the root, then the two that inherit from it, the upper one first, with `display_icon` `book`, and no other row

#### Scenario: An icon that displays the same brings the category only
- **GIVEN** a root without icon with a subcategory without icon, and a full sync done
- **WHEN** the user gives the root the icon `folder`, then sends a sync with the token
- **THEN** the answer holds the root only

#### Scenario: A moved category brings the levels below whose icon changes
- **GIVEN** a category without icon holding one without icon and one with the icon `film`, a root with the icon `book`, all displayed in the same colour, and a full sync done
- **WHEN** the user moves the first under that root, then sends a sync with the token
- **THEN** the answer holds the category, then the one without icon under it, both with `display_icon` `book`, and no other row, item included

#### Scenario: A merge brings the levels below whose icon changes
- **GIVEN** « Photo » with the icon `camera`, « Argentique » without icon under it and « Labo » without icon under « Argentique », « Cuisine » with the icon `cutlery`, all displayed in the same colour, and a full sync done
- **WHEN** the user merges « Photo » into « Cuisine », then sends a sync with the token
- **THEN** the answer holds « Argentique » and « Labo » with `display_icon` `cutlery`, the tombstone of « Photo », and no other row

#### Scenario: A category whose icon and colour change comes once
- **GIVEN** a root with a subcategory that has neither icon nor colour, and a full sync done
- **WHEN** the user gives the root an icon and a colour in one edit, then sends a sync with the token
- **THEN** the answer holds the root, then the subcategory, once each, with both

#### Scenario: The starting icons come at the update
- **GIVEN** a database at version 15 where the user created « Desserts » under « Cuisine », a root « Tech » and « Cloud » under it, and merged « Jeux vidéo »
- **WHEN** the backend migrates it and the user sends an incremental sync from the sequence the database had before
- **THEN** the answer holds each starting category still live with its icon and « Desserts » with the `display_icon` of « Cuisine », the seven starting types with their description, and neither « Tech », the « Cloud » under it, a tombstone, nor any item, other type or tag

#### Scenario: The starting icons advance the sequence once per category
- **GIVEN** the same database at version 15, with a second user holding its starting « Cuisine » and a root of its own
- **WHEN** the backend applies every migration before that of the starting descriptions
- **THEN** the categories that display an icon other than the folder, both users', take the values following the previous sequence, one each, in the order of their ids; the sequence advanced by their count; the epoch and the purge horizon are unchanged; and every other row of every table, and every other member of these categories, is as before

#### Scenario: The starting icons end on a loop of categories
- **GIVEN** a database at version 15 where a starting category and another one were each written under the other by a test fixture
- **WHEN** the backend migrates it
- **THEN** the backend starts, and both are answered once by the next incremental sync

#### Scenario: A database without categories gets its icons without writing
- **GIVEN** a database at version 15 without any category
- **WHEN** the backend applies every migration before that of the starting descriptions
- **THEN** the sequence is unchanged and no row is written

### Requirement: An arrangement comes with the categories it changes, from the top down
The next incremental sync SHALL answer each category whose parent, position or displayed colour or icon an arrangement changed, once, with its `position` and a later `updated_at`, and no other row. In the final tree, a category SHALL come after the one above it, so that a copy that applied some pages only holds no loop the arrangement did not find there, as long as nothing wrote these rows again since (RG-59, RG-97, RG-130, RG-132, ADR-0035).

#### Scenario: An arrangement brings only what it changes
- **GIVEN** three roots arranged, the last two never holding anything, and a full sync done
- **WHEN** the user orders them with the last two swapped, then sends a sync with the token
- **THEN** the answer holds these two with their new positions, and no other row

#### Scenario: A category moved by an arrangement brings the levels below whose display changes
- **GIVEN** a category without colour holding one without colour and one coloured `#AA0000`, a root coloured `#3A7D44`, and a full sync done
- **WHEN** the user moves the first under that root by an arrangement, then sends a sync with the token
- **THEN** the answer holds the category, then the one without colour under it, both with `display_color` `#3A7D44`, and no other row

#### Scenario: An arrangement cut between two pages holds no loop
- **GIVEN** « Tech » holding « Dev », which holds « Java & Spring », a full sync done, then an arrangement that makes « Java & Spring » a root, with « Tech » under it and « Dev » still under « Tech »
- **WHEN** the user sends a sync with the token and `limit=1`, following `next_cursor` until it is null
- **THEN** « Java & Spring » comes before « Tech », and after each page the parents applied so far make no loop

### Requirement: A cost alone brings its item again
An item whose cost changes SHALL be answered by the next incremental sync, even when nothing else of it changes; the update that brings the cost MUST NOT bring any item again (RG-97, RG-105, ADR-0035).

#### Scenario: A dropped second pass brings its item again
- **GIVEN** an item synced with its first fiche while its second pass waits for the AI service
- **WHEN** the second answer is dropped, then the user sends a sync with the last token
- **THEN** the sync answers the item, with the first fiche and the cost of both answers

#### Scenario: The update brings no item again
- **GIVEN** a database of before the update with analysed items, and a token of its last sync
- **WHEN** the backend starts with the update and the user sends a sync with that token
- **THEN** the sync answers no item

### Requirement: A listening brings its item again
An item whose voice outcome changes SHALL be answered by the next incremental sync with its `reel_sources`, even when its analysis changes nothing yet; the update that brings the transcripts MUST NOT bring any item again (RG-97, RG-106, ADR-0035).

#### Scenario: A transcript comes with the next sync
- **GIVEN** a reel synced before its analysis, then listened to by a night whose batch is still in progress
- **WHEN** the user sends a sync with the last token
- **THEN** the sync answers the item `submitted`, with its transcript

#### Scenario: The update of the voices brings no item again
- **GIVEN** a database of before the update with analysed reels, and a token of its last sync
- **WHEN** the backend starts with the update and the user sends a sync with that token
- **THEN** the sync answers no item

### Requirement: A screen reading brings its item again
An item whose screen outcome changes SHALL be answered by the next incremental sync with its `reel_sources`, even when its analysis changes nothing yet; the update that brings the screen texts MUST NOT bring any item again (RG-97, RG-107, ADR-0035).

#### Scenario: A screen text comes with the next sync
- **GIVEN** a reel synced before its analysis, then looked at by a night whose batch is still in progress
- **WHEN** the user sends a sync with the last token
- **THEN** the sync answers the item `submitted`, with its screen text

#### Scenario: The update of the screens brings no item again
- **GIVEN** a database of before the update with analysed reels and their transcripts, and a token of its last sync
- **WHEN** the backend starts with the update and the user sends a sync with that token
- **THEN** the sync answers no item

#### Scenario: A copy synced before the update reads its reels without screen
- **GIVEN** a copy in the app that holds a reel synced before the update, without the screen members
- **WHEN** its fiche is opened offline
- **THEN** the fiche shows its sources as before, and no screen

### Requirement: A link brings its two items again
Making, replacing or removing a link SHALL bring both its items in the next incremental sync, with their `related`, even when nothing else of them changes; a comparison without link SHALL bring only the item whose cost it raised. The update that brings the links MUST NOT bring any item again (RG-97, RG-144, ADR-0035).

#### Scenario: A new link comes with the next sync
- **GIVEN** an old item synced long ago, and a newer one synced after its analysis
- **WHEN** they are linked, then the user sends a sync with the last token
- **THEN** the sync answers both items with their link

#### Scenario: A comparison without link does not bring the older item
- **GIVEN** two items synced after their analysis
- **WHEN** a comparison does not link them, then the user sends a sync with the last token
- **THEN** the sync answers the item analysed last, with its new cost, and not the other

#### Scenario: The update of the links brings no item again
- **GIVEN** a database of before the update with analysed items, and a token of its last sync
- **WHEN** the backend starts with the update and the user sends a sync with that token
- **THEN** the sync answers no item

### Requirement: A supplement brings its item again
Writing, replacing or removing a supplement SHALL bring its item in the next incremental sync, with its `web_supplement`, even when nothing else of it changes. The update that brings the supplements MUST NOT bring any item again (RG-97, RG-143, ADR-0035).

#### Scenario: A supplement comes with the next sync
- **GIVEN** an item synced after its analysis
- **WHEN** it gets a supplement, then the user sends a sync with the last token
- **THEN** the sync answers the item with its supplement

#### Scenario: The update of the supplements brings no item again
- **GIVEN** a database of before the update with analysed items, and a token of its last sync
- **WHEN** the backend starts with the update and the user sends a sync with that token
- **THEN** the sync answers no item

### Requirement: The two texts of the note come with their item
The sync SHALL answer an item with its `note_left_out` and its `note_added`, as they are after its last analysis. The update that brings them MUST NOT bring any item again (RG-97, RG-155, ADR-0035).

#### Scenario: The two texts come with the next sync
- **GIVEN** an item synced before its analysis
- **WHEN** its analysis gives both texts, then the user sends a sync with the last token
- **THEN** the sync answers the item with both texts

#### Scenario: The update of the capture notes brings no item again
- **GIVEN** a database of before the update with analysed items that have a capture note, and a token of its last sync
- **WHEN** the backend starts with the update and the user sends a sync with that token
- **THEN** the sync answers no item

### Requirement: A request brings its item again
Each change of a request SHALL bring its item in the next incremental sync, with its `requests`, even when nothing else of it changes: kept, postponed, answered, answered by nothing, cancelled, removed, or a compared fiche taken away. The update that brings the requests MUST NOT bring any item again (RG-97, RG-158, ADR-0035).

#### Scenario: A search that finds nothing comes with the next sync
- **GIVEN** an item synced while its request waits
- **WHEN** its search finds nothing sure, then the user sends a sync with the last token
- **THEN** the sync answers the item with its request `nothing` and its date

#### Scenario: A postponed request comes with the next sync, once
- **GIVEN** an item synced while its request waits, and the cap of the web reached
- **WHEN** the analyses are followed twice, with a sync after each
- **THEN** the first sync answers the item with its request `postponed`, and the second answers no item

#### Scenario: The update of the requests brings no item again
- **GIVEN** a database of before the update with analysed items that have a note, and a token of its last sync
- **WHEN** the backend starts with the update and the user sends a sync with that token
- **THEN** the sync answers no item
