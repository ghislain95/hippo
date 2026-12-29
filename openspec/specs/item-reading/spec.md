# item-reading Specification

## Purpose
Lets the user read their items through the API: the library list with its filters, the full-text search and its order, cursor pagination, and the detail of one item with its fiche and its links to other fiches (`related-items`), what its capture note left out and added, and the answers to what it asked (`note-requests`). It is the online way to find an item; the offline cache is filled by `offline-sync`.

Terms used below: **the user** is the authenticated user, **another user** a second user of the same database; a **live** item is one that is not deleted. Every scenario runs on a real SQLite database with every migration applied, in a temporary folder; deleted rows, renamed tags, pinned items, annotations and categories set on an item are written by test fixtures until the stories that write them exist.

## Requirements

### Requirement: The library lists the user's live items, newest first
`GET /api/items` without `q` nor `category` SHALL answer `200` with the user's live items, private ones included, newest capture first (`created_at`, then `id`, both descending). Deleted items and other users' items MUST NOT be listed. A duplicate capture keeps the item's first `created_at` (RG-04, RG-11, RG-79, RG-90, RG-96).

#### Scenario: Items are listed newest first
- **GIVEN** three items of the user captured at 10:00, 11:00 and 12:00
- **WHEN** the user sends `GET /api/items`
- **THEN** the answer is `200` with the three items in the order 12:00, 11:00, 10:00 and `next_cursor` null

#### Scenario: Items captured in the same millisecond are ordered by id
- **GIVEN** two items of the user with the same `created_at`
- **WHEN** the user lists the items
- **THEN** the item with the greater id comes first

#### Scenario: A private item is listed
- **GIVEN** a private item and a public item of the user
- **WHEN** the user lists the items
- **THEN** both items are in the page, the private one with `is_private` true

#### Scenario: A deleted item is not listed
- **GIVEN** two items of the user, one of them deleted
- **WHEN** the user lists the items
- **THEN** only the live item is in the page

#### Scenario: Another user's items are not listed
- **GIVEN** an item of the user and an item of another user
- **WHEN** the user lists the items
- **THEN** only the user's item is in the page

#### Scenario: A re-shared link keeps its place
- **GIVEN** a link captured at 10:00 and a note captured at 11:00
- **WHEN** the same link is captured again at 12:00, then the user lists the items
- **THEN** the note comes first and the link second, with its `created_at` of 10:00

### Requirement: Each listed entry is an item summary
Each entry of a page SHALL be an `ItemSummary`: the item's content type key, category id, the ids of its other categories and those of its live tags in ascending order, never its extracted content, fiche nor capture note (RG-79, ADR-0035).

#### Scenario: A listed item carries its classification
- **GIVEN** an analysed item of the user of type `tip`, in a category, with the tags `go` and `testing`, the second tag `golang` of the item being deleted
- **WHEN** the user lists the items
- **THEN** the entry has `content_type` `tip`, its `category_id`, `tag_ids` holding the ids of `go` and `testing` in ascending order, and no `fiche`, `user_note` nor `content_text` member

#### Scenario: An item not analysed yet is listed without classification
- **GIVEN** a queued item of the user
- **WHEN** the user lists the items
- **THEN** its entry has `content_type` null, `category_id` null, `secondary_category_ids` `[]` and `tag_ids` `[]`

### Requirement: Pages follow each other by cursor
A page SHALL hold at most `limit` entries (default 50); `next_cursor` SHALL be null on the last page only, and the next page SHALL start right after the last entry of the previous one, without gap nor repeat. Without `q`, an item captured between two pages MUST NOT shift the next page (RG-96, ADR-0035).

#### Scenario: Pages follow each other without gap nor repeat
- **GIVEN** five items of the user
- **WHEN** the user lists the items with `limit=2`, then follows `next_cursor` until it is null
- **THEN** the three pages hold 2, 2 and 1 items, every item exactly once, in the order of a single page, and only the last page has `next_cursor` null

#### Scenario: The default page holds 50 items
- **GIVEN** 51 items of the user
- **WHEN** the user lists the items without `limit`
- **THEN** the page holds 50 items and a `next_cursor`

#### Scenario: A page that ends exactly at the last item has no next cursor
- **GIVEN** two items of the user
- **WHEN** the user lists the items with `limit=2`
- **THEN** the page holds both items and `next_cursor` is null

#### Scenario: An item captured between two pages does not shift the next page
- **GIVEN** four items of the user, and the first page of two items read with `limit=2`
- **WHEN** a new item is captured, then the user follows `next_cursor`
- **THEN** the second page holds the two older items, and the new item is in none of the two pages

#### Scenario: The limit may change between pages
- **GIVEN** five items of the user, and the first page read with `limit=2`
- **WHEN** the user follows `next_cursor` with `limit=3`
- **THEN** the second page holds the next three items

### Requirement: A cursor is bound to the filters and the query it was issued for
A cursor SHALL be opaque. A cursor that cannot be read, or that is sent with other filters or another `q` than the request that issued it, MUST answer `400` with type `about:blank`; a sync cursor MUST NOT be accepted by the list (RG-96, ADR-0035).

#### Scenario: A malformed cursor is refused
- **WHEN** the user lists the items with `cursor=not-a-cursor`
- **THEN** the answer is `400` with type `about:blank`

#### Scenario: A cursor reused with other filters is refused
- **GIVEN** a `next_cursor` issued for `GET /api/items?pinned=true&limit=1`
- **WHEN** the user sends it with `GET /api/items?read_status=read`
- **THEN** the answer is `400` with type `about:blank`

#### Scenario: A cursor reused with another query is refused
- **GIVEN** a `next_cursor` issued for `q=kubernetes`
- **WHEN** the user sends it with `q=docker`
- **THEN** the answer is `400` with type `about:blank`

#### Scenario: A cursor is accepted with the same filters written differently
- **GIVEN** a `next_cursor` issued for `tag=3&tag=5&pinned=false`
- **WHEN** the user sends it with `tag=5&tag=3`
- **THEN** the answer is `200` with the next page

#### Scenario: A sync cursor is refused by the list
- **GIVEN** a `next_cursor` returned by `GET /api/sync`
- **WHEN** the user sends it to `GET /api/items`
- **THEN** the answer is `400` with type `about:blank`

### Requirement: Query parameters out of their bounds are refused
`limit` outside 1 to 100, an empty `q`, a `type` that is not a content type key, a `status` or `read_status` outside its values, or more than 20 distinct `tag` values MUST answer `400` with type `about:blank`; a repeated `tag` SHALL count once (RG-96, ADR-0017).

#### Scenario: A limit out of bounds is refused
- **WHEN** the user lists the items with `limit=0`, then with `limit=101`
- **THEN** both answers are `400` with type `about:blank`

#### Scenario: An empty query is refused
- **WHEN** the user lists the items with `q=`
- **THEN** the answer is `400` with type `about:blank`

#### Scenario: A malformed content type key is refused
- **WHEN** the user lists the items with `type=Recipe!`
- **THEN** the answer is `400` with type `about:blank`

#### Scenario: An unknown status is refused
- **WHEN** the user lists the items with `status=done`, then with `read_status=done`
- **THEN** both answers are `400` with type `about:blank`

#### Scenario: More than 20 tags are refused
- **WHEN** the user lists the items with 21 distinct `tag` values
- **THEN** the answer is `400` with type `about:blank`

#### Scenario: A repeated tag counts once
- **GIVEN** an item of the user with the tag `go`, and 20 other distinct tag ids
- **WHEN** the user lists the items with `tag` set to the id of `go` twice
- **THEN** the answer is `200` with the item

### Requirement: Filters select the user's items and combine
`type` (key), `category` (with every category below it, an item being in each of its categories, the main one and the others), `tag` (every one required), `status`, `read_status`, `pinned=true` and `unsorted=true` (no category, À trier) SHALL each restrict the page and SHALL combine with each other and with `q`. `pinned=false` and `unsorted=false` SHALL filter nothing (RG-13, RG-50, RG-77, RG-96).

#### Scenario: Filter by content type
- **GIVEN** an item of type `recipe` and an item of type `tip` of the user
- **WHEN** the user lists the items with `type=recipe`
- **THEN** only the `recipe` item is in the page

#### Scenario: Filter by category includes its subcategories
- **GIVEN** a root category `Cuisine` with a subcategory `Desserts`, an item in each, and an item in another category
- **WHEN** the user lists the items with `category` set to the id of `Cuisine`
- **THEN** the items of `Cuisine` and `Desserts` are in the page, not the third one

#### Scenario: Filter by a subcategory lists only its items
- **GIVEN** a root category `Cuisine` with a subcategory `Desserts`, an item in each
- **WHEN** the user lists the items with `category` set to the id of `Desserts`
- **THEN** only the item of `Desserts` is in the page

#### Scenario: Filter by several tags requires every tag
- **GIVEN** an item with the tags `go` and `testing`, and an item with the tag `go` only
- **WHEN** the user lists the items with `tag` set to the ids of `go` and `testing`
- **THEN** only the first item is in the page

#### Scenario: Filter by processing status
- **GIVEN** a `queued` item and an `analyzed` item of the user
- **WHEN** the user lists the items with `status=analyzed`
- **THEN** only the `analyzed` item is in the page

#### Scenario: Filter by reading status
- **GIVEN** an item `to_read` and an item `read` of the user
- **WHEN** the user lists the items with `read_status=read`
- **THEN** only the `read` item is in the page

#### Scenario: Pinned items only
- **GIVEN** a pinned item and an item not pinned of the user
- **WHEN** the user lists the items with `pinned=true`
- **THEN** only the pinned item is in the page

#### Scenario: pinned=false and unsorted=false filter nothing
- **GIVEN** a pinned item in a category and an item without category, not pinned
- **WHEN** the user lists the items with `pinned=false&unsorted=false`
- **THEN** both items are in the page

#### Scenario: À trier lists the items without category
- **GIVEN** an item in a category and a private item without category
- **WHEN** the user lists the items with `unsorted=true`
- **THEN** only the item without category is in the page

#### Scenario: À trier with a category answers an empty page
- **GIVEN** an item without category and an item in a category `C`
- **WHEN** the user lists the items with `unsorted=true` and `category` set to the id of `C`
- **THEN** the answer is `200` with no item and `next_cursor` null

#### Scenario: Filters combine with each other and with the search
- **GIVEN** in the category `Cuisine`: a pinned `recipe` item about a tarte, a pinned `tip` item about a tarte, a `recipe` item about a tarte not pinned, and a pinned `recipe` item about a soupe
- **WHEN** the user lists the items with `category` set to `Cuisine`, `type=recipe`, `pinned=true` and `q=tarte`
- **THEN** only the pinned `recipe` item about a tarte is in the page

#### Scenario: Filter by category includes every level below
- **GIVEN** « Tech » holding « Dev », which holds « Java & Spring », an item in each, and an item in « Cuisine »
- **WHEN** the user lists the items with `category` set to the id of « Tech », then of « Dev »
- **THEN** the first page holds the three items of « Tech », the second those of « Dev » and « Java & Spring » only

#### Scenario: Filter by category finds the items it is another category of
- **GIVEN** « Tech » holding « Infra », an item in « IA » and in « Infra » as another category, and an item in « IA » only
- **WHEN** the user lists the items with `category` set to « Infra », then « Tech », then « IA »
- **THEN** the first two pages hold the first item, once each, with `category_id` « IA », and the third holds both

### Requirement: A filter on what the user does not own answers an empty page
A `type`, `category` or `tag` that is unknown, deleted, or another user's SHALL answer `200` with an empty page and `next_cursor` null, never the items of another user; the subcategories of a category SHALL be the user's only (RG-90, RG-96).

#### Scenario: An unknown content type answers an empty page
- **GIVEN** an item of the user
- **WHEN** the user lists the items with `type=unknown_type`
- **THEN** the answer is `200` with no item

#### Scenario: An unknown or deleted category answers an empty page
- **GIVEN** an item of the user in a category that is then deleted
- **WHEN** the user lists the items with the deleted category's id, then with an id no category has
- **THEN** both answers are `200` with no item

#### Scenario: Another user's category answers an empty page
- **GIVEN** a category of another user holding an item of that user, and an item of the user whose category is set by fixture to that same category id
- **WHEN** the user lists the items with that category's id
- **THEN** the answer is `200` with no item

#### Scenario: An unknown, deleted or another user's tag answers an empty page
- **GIVEN** an item of the user with a tag that is then deleted, and an item of another user with a tag of their own
- **WHEN** the user lists the items with the deleted tag's id, then with the other user's tag id, then with an id no tag has
- **THEN** the three answers are `200` with no item

### Requirement: Pinned items come first within a category
With a `category` filter and no `q`, pinned items SHALL come first, then the others, each group newest first, across pages. Without `category`, with `unsorted=true` (À trier is not a category) or with `q`, pinned items MUST NOT be put first (RG-77, RG-95).

#### Scenario: Pinned items come first in a category
- **GIVEN** in a category: an item captured at 10:00 and pinned, and items captured at 11:00 and 12:00 not pinned
- **WHEN** the user lists the items with that `category`
- **THEN** the order is 10:00, 12:00, 11:00

#### Scenario: Pinned items stay first across pages
- **GIVEN** in a category: two pinned items and two items not pinned, the pinned ones the oldest
- **WHEN** the user lists the items with that `category` and `limit=1`, following `next_cursor`
- **THEN** the four pages hold the two pinned items first, newest first, then the two others, newest first

#### Scenario: Pinned items do not come first in the library
- **GIVEN** an item captured at 10:00 and pinned, and an item captured at 11:00 not pinned
- **WHEN** the user lists the items without filter
- **THEN** the 11:00 item comes first

#### Scenario: Pinned items do not come first in À trier
- **GIVEN** two items without category: one captured at 10:00 and pinned, one captured at 11:00 not pinned
- **WHEN** the user lists the items with `unsorted=true`
- **THEN** the 11:00 item comes first

### Requirement: The search matches every word, from its start, ignoring case and accents
With `q`, each word of `q` (split on spaces) MUST appear in the title, fiche, capture note, annotations or tag names of the item, as a whole word or as the start of a word, ignoring case and accents. Deleted items MUST NOT be found; private items SHALL be found (RG-11, RG-78, RG-95).

#### Scenario: Every word must match
- **GIVEN** an item titled « Kubernetes et Docker » and an item titled « Kubernetes avancé »
- **WHEN** the user searches `kubernetes docker`
- **THEN** only the first item is found

#### Scenario: Accents and case are ignored
- **GIVEN** an item titled « Détartrer la bouilloire »
- **WHEN** the user searches `DETARTRER`
- **THEN** the item is found

#### Scenario: A word matches the start of a word
- **GIVEN** an item titled « Kubernetes en production »
- **WHEN** the user searches `kube`
- **THEN** the item is found

#### Scenario: A word does not match the middle of a word
- **GIVEN** an item titled « Kubernetes en production »
- **WHEN** the user searches `bernetes`
- **THEN** no item is found

#### Scenario: The search covers the title, fiche, capture note, annotations and tags
- **GIVEN** five items of the user, each holding the word `zephyr` in only one of: its title, its fiche, its capture note, its annotations, the name of one of its tags
- **WHEN** the user searches `zephyr`
- **THEN** the five items are found

#### Scenario: The text of a note item is searched
- **GIVEN** a note item whose text holds the word `quinoa` on its third line
- **WHEN** the user searches `quinoa`
- **THEN** the note item is found

#### Scenario: A hyphenated tag is found
- **GIVEN** an item with the tag `spring-boot`
- **WHEN** the user searches `spring-boot`, then `spring`, then `boot`
- **THEN** the item is found each time

#### Scenario: The extracted content is not searched
- **GIVEN** an extracted item whose extracted content holds the word `zanzibar`, which none of its searched fields holds
- **WHEN** the user searches `zanzibar`
- **THEN** no item is found

#### Scenario: A private item is found
- **GIVEN** a private note item holding the word `confidentiel`
- **WHEN** the user searches `confidentiel`
- **THEN** the item is found, with `is_private` true

#### Scenario: A deleted item is not found
- **GIVEN** an item titled « Raclette » that is then deleted
- **WHEN** the user searches `raclette`
- **THEN** no item is found

#### Scenario: Another user's item is not found
- **GIVEN** an item of another user titled « Raclette »
- **WHEN** the user searches `raclette`
- **THEN** no item is found

### Requirement: The search follows every change of a searched field
A change of an item's title, fiche, capture note or annotations, of its tags, or of the name or deletion of a tag SHALL be reflected by the next search. The items captured before the search existed SHALL be found (RG-58, RG-78, RG-95).

#### Scenario: An analysed item is found by its new title
- **GIVEN** a link captured with the title `example.com`, then analysed with the title « Guide du sourdough »
- **WHEN** the user searches `sourdough`, then `example`
- **THEN** the first search finds the item, the second does not

#### Scenario: A changed capture note is searched
- **GIVEN** a link captured with the note « à lire », then captured again with the note « pour le gratin »
- **WHEN** the user searches `gratin`
- **THEN** the item is found

#### Scenario: Changed annotations are searched
- **GIVEN** an item whose annotations are changed from « brouillon » to « relu »
- **WHEN** the user searches `relu`, then `brouillon`
- **THEN** the first search finds the item, the second does not

#### Scenario: A tag added or removed is searched
- **GIVEN** an item without tag, then given the tag `fermentation`, and another item whose tag `levain` is removed
- **WHEN** the user searches `fermentation`, then `levain`
- **THEN** the first search finds the first item, the second finds no item

#### Scenario: A renamed tag is found by its new name
- **GIVEN** an item with the tag `golang`, renamed `go-lang`
- **WHEN** the user searches `golang`, then `go-lang`
- **THEN** the first search finds no item, the second finds the item

#### Scenario: A deleted tag is not searched
- **GIVEN** an item with the tag `obsolete`, the tag being deleted
- **WHEN** the user searches `obsolete`
- **THEN** no item is found

#### Scenario: Items captured before the search existed are found
- **GIVEN** a database at the migration before the search, holding an analysed item with the tag `ancien`, a live item titled « Vieux lien » and a deleted item titled « Vieux supprimé »
- **WHEN** the service starts on it and the user searches `vieux`, then `ancien`
- **THEN** the first search finds only « Vieux lien », the second finds the tagged item

### Requirement: The query is never read as search syntax
Each word of `q` SHALL be matched as plain text: quotes, `*`, `-`, `+`, `:`, parentheses and the words `AND`, `OR`, `NOT`, `NEAR` MUST NOT change the meaning of the search nor cause an error; a word cut by punctuation matches its parts in sequence. A `q` without any letter or digit SHALL answer `200` with an empty page (RG-95).

#### Scenario: Search operators are plain words
- **GIVEN** an item titled « Orange et citron » and an item titled « Citron vert »
- **WHEN** the user searches `citron OR orange`
- **THEN** only the first item is found (`or` must match the start of a word, here « Orange »)

#### Scenario: NEAR, NOT and column names are plain words
- **GIVEN** an item titled « Citron vert »
- **WHEN** the user searches `NEAR citron`, then `NOT citron`, then `title:citron`
- **THEN** the three answers are `200` with no item (no word starts with `near` or `not`, and `title:citron` is the phrase « title citron »)

#### Scenario: Quotes, stars and dashes are plain characters
- **GIVEN** an item titled « Le C++ moderne »
- **WHEN** the user searches each of `"moderne`, `moderne*`, `-moderne`, `+moderne`, `c++`, `(moderne)`
- **THEN** every answer is `200` and finds the item

#### Scenario: A query without searchable word answers an empty page
- **GIVEN** an item of the user
- **WHEN** the user searches a single space, then `--`, then `"*"`
- **THEN** every answer is `200` with no item and `next_cursor` null

### Requirement: Search results are ordered by relevance, the title first
With `q`, the page SHALL be ordered by relevance, a word found in the title weighing more than elsewhere, then newest first, a `category` filter included. Search pages SHALL follow each other while the library does not change; they are not guaranteed stable when it changes (RG-77, RG-95).

#### Scenario: A title match ranks first
- **GIVEN** an older item titled « Levain maison » and a newer item whose fiche only mentions `levain` once
- **WHEN** the user searches `levain`
- **THEN** the older item, matched in its title, comes first

#### Scenario: Equal relevance falls back to newest first
- **GIVEN** two items with the same title « Pain de mie », captured at 10:00 and 11:00
- **WHEN** the user searches `pain`
- **THEN** the 11:00 item comes first

#### Scenario: Pinned items do not come first during a search in a category
- **GIVEN** in a category: a pinned item whose fiche mentions `levain`, and an item not pinned titled « Levain »
- **WHEN** the user searches `levain` with that `category`
- **THEN** the item titled « Levain » comes first

#### Scenario: Search pages follow each other
- **GIVEN** five items of the user titled « Tarte » followed by a distinct word
- **WHEN** the user searches `tarte` with `limit=2`, following `next_cursor` until it is null
- **THEN** the pages hold every item exactly once, in the order of a single page

### Requirement: The search query is never logged
No log line SHALL hold `q` or any of its words, on success or on failure; a problem answered to a search MUST NOT quote it (RG-95, ADR-0027).

#### Scenario: A search logs no query
- **GIVEN** an item titled « Tarte tatin »
- **WHEN** the user searches `tatin`
- **THEN** the answer is `200`, and no log line holds `tatin`

#### Scenario: A failed search logs no query
- **GIVEN** a database that fails during the search
- **WHEN** the user searches `tatin`
- **THEN** the answer is `500` with a generic `detail`, and neither the answer nor any log line holds `tatin`

### Requirement: The detail of an item is answered complete
`GET /api/items/{item_id}` SHALL answer `200` with the complete `Item` of the user's live item, private or not: fiche, content type key, category id, tag ids and assets, never its extracted content. An unknown, deleted, another user's or malformed id MUST answer `404` (RG-11, RG-79, RG-90, ADR-0035).

#### Scenario: An analysed item is answered with its fiche and assets
- **GIVEN** an analysed image item of the user of type `tip`, in a category, with two tags and a `tip` fiche
- **WHEN** the user sends `GET /api/items/{item_id}`
- **THEN** the answer is `200` with `content_type` `tip`, its `category_id`, the two tag ids in ascending order, the fiche with `template` `tip`, its asset, and no `content_text` member

#### Scenario: The detail is the item the capture answered
- **GIVEN** a link just captured
- **WHEN** the user sends `GET /api/items/{item_id}` with its id
- **THEN** the body equals the body the capture answered

#### Scenario: A private item is answered
- **GIVEN** a private item of the user
- **WHEN** the user asks for its detail
- **THEN** the answer is `200` with `is_private` true

#### Scenario: An unknown item answers 404
- **WHEN** the user asks for the detail of a well-formed id no item has
- **THEN** the answer is `404` with type `about:blank`

#### Scenario: A deleted item answers 404
- **GIVEN** an item of the user that is then deleted
- **WHEN** the user asks for its detail
- **THEN** the answer is `404` with type `about:blank`

#### Scenario: Another user's item answers 404
- **GIVEN** an item of another user
- **WHEN** the user asks for its detail
- **THEN** the answer is `404` with type `about:blank`, the same answer as for an unknown item

#### Scenario: A malformed item id answers 404
- **WHEN** the user sends `GET /api/items/not-a-ulid`
- **THEN** the answer is `404` with type `about:blank`, as `PATCH` answers it

#### Scenario: An item whose stored fiche is unreadable answers 500
- **GIVEN** an item of the user whose stored fiche does not decode into a fiche of a known template
- **WHEN** the user asks for its detail
- **THEN** the answer is `500` with a generic `detail`, and the log line names the item id and holds nothing of the fiche

### Requirement: The detail of an item carries its cost
The complete `Item` SHALL carry `analysis_cost_micro_usd`, the cost of the item as a whole number of millionths of a US dollar, at least 1, or null when nothing was counted (RG-105, ADR-0017).

#### Scenario: The detail carries the cost
- **GIVEN** an analysed item of the user with a cost of 1 400 millionths
- **WHEN** the user sends `GET /api/items/{item_id}`
- **THEN** the answer is `200` with `analysis_cost_micro_usd` `1400`

#### Scenario: An item without cost answers null
- **GIVEN** a link just captured
- **WHEN** the user asks for its detail
- **THEN** the answer is `200` with `analysis_cost_micro_usd` null

### Requirement: The detail of a reel carries its sources
The complete `Item` SHALL carry `reel_sources`: null for an item never listened to nor looked at, else whether its caption was read, how its voice ended (`read`, `no_speech`, `no_video`, `too_long`, `too_large`, `unreadable`, `unavailable`, `budget`, or null when it was never listened to), whether its fiche was written after its voice was read (`in_fiche`), its transcript, null unless the voice is `read`, how its screen ended (`read`, `cover`, `blank`, `no_video`, `too_long`, `too_large`, `unreadable`, `unavailable`, `budget`, or null when it was never looked at), whether its fiche was written after its screen was read (`screen_in_fiche`), and what is written and shown on its screen, null unless the screen is `read` or `cover` (RG-106, RG-107, ADR-0017).

#### Scenario: A reel that was listened to carries its transcript
- **GIVEN** an analysed reel of the user with its caption and its transcript
- **WHEN** the user sends `GET /api/items/{item_id}`
- **THEN** the answer is `200` with `reel_sources` `caption` true, `voice` `read`, `in_fiche` true and the whole `transcript`, and no `content_text` member

#### Scenario: A voice that is missing says why
- **GIVEN** an analysed reel of the user whose caption was not read and whose voice is `no_video`
- **WHEN** the user asks for its detail
- **THEN** `reel_sources` has `caption` false, `voice` `no_video` and `transcript` null

#### Scenario: An item never listened to has no sources
- **GIVEN** a web page, a note, an image and a private reel of the user
- **WHEN** the user asks for each detail
- **THEN** each answers `200` with `reel_sources` null

#### Scenario: Another user's transcript is never answered
- **GIVEN** a reel of another user with its transcript and its screen text
- **WHEN** the user asks for its detail, and sends a full sync
- **THEN** the detail answers `404`, and no part of the sync holds the transcript nor the screen text

#### Scenario: A reel that was looked at carries its screen text
- **GIVEN** an analysed reel of the user whose screen is `read`, with a written and a shown text
- **WHEN** the user asks for its detail
- **THEN** `reel_sources` has `screen` `read`, `screen_in_fiche` true, and both texts whole

#### Scenario: A reel looked at but not listened to has a null voice
- **GIVEN** an analysed reel of the user looked at by a server without transcription key
- **WHEN** the user asks for its detail
- **THEN** `reel_sources` has `voice` null, `in_fiche` false, `transcript` null and `screen` `read`

#### Scenario: A reel listened to before the screen has a null screen
- **GIVEN** an analysed reel of the user listened to before this change
- **WHEN** the user asks for its detail
- **THEN** `reel_sources` has `voice` `read`, `screen` null, `screen_in_fiche` false, and `screen_text` and `screen_shown` null

#### Scenario: A screen that is missing says why
- **GIVEN** an analysed reel of the user whose screen is `budget`
- **WHEN** the user asks for its detail
- **THEN** `reel_sources` has `screen` `budget`, and `screen_text` and `screen_shown` null

### Requirement: The transcript is not searched
The search SHALL not look into the transcript of a reel: a word that is only said SHALL find nothing until the fiche holds it (RG-95, RG-106).

#### Scenario: A word only said finds nothing
- **GIVEN** an analysed reel whose transcript alone holds `zanzibar`
- **WHEN** the user sends `GET /api/items?q=zanzibar`
- **THEN** the answer lists nothing

### Requirement: The screen text is not searched
The search SHALL not look into what was read on the screen of a reel: a word that is only on screen SHALL find nothing until the fiche holds it (RG-95, RG-107).

#### Scenario: A word only on screen finds nothing
- **GIVEN** an analysed reel whose screen text alone holds `zanzibar`, and whose shown text alone holds `quokka`
- **WHEN** the user sends `GET /api/items?q=zanzibar`, then `GET /api/items?q=quokka`
- **THEN** both answers list nothing

### Requirement: The detail of an item carries its links
The complete `Item` SHALL carry `related`, the list of its links, empty without any: for each, `item_id` the other item, `relation` (`completed_by` when the other item was captured after this one, `completes` when before) and `adds`, the sentence that says what the newer of the two brings; the items captured last first. An item summary SHALL NOT carry it (RG-144, RG-145, ADR-0017).

#### Scenario: Each side of a link is answered
- **GIVEN** an item of March linked to an item of December
- **WHEN** the user reads each of them
- **THEN** the first answers one link with the id of the second and `completed_by`, the second one with the id of the first and `completes`, both with the same `adds`

#### Scenario: The links come in a fixed order
- **GIVEN** an item with a link to an older item and to two newer ones
- **WHEN** the user reads it
- **THEN** `related` holds the three, the other item captured last first

#### Scenario: An item without link answers an empty list
- **WHEN** the user captures a link, then reads it
- **THEN** both answers hold `related` as an empty list

#### Scenario: The lists do not carry the links
- **GIVEN** two linked items
- **WHEN** the user lists the items
- **THEN** no entry has a `related` member

### Requirement: The sentence of a link is not searched
The full-text search SHALL NOT look into the sentences of the links: what the newer item brings is found in that item itself (RG-95, RG-144).

#### Scenario: A word of a sentence finds nothing
- **GIVEN** two linked items whose sentence holds the word `zanzibar`, which neither item holds
- **WHEN** the user searches `zanzibar`
- **THEN** the answer lists no item

### Requirement: The detail of an item carries its supplement
The complete `Item` SHALL carry `web_supplement`, null without any: `searched_at`, the date of the search, and `sentences`, one to six in their order, each with its `text` and its `sources`, one to three pages with `site` and `url`. An item summary SHALL NOT carry it (RG-143, RG-145, ADR-0017).

#### Scenario: An item answers its supplement
- **GIVEN** an item whose web search kept two sentences, the second one with two pages
- **WHEN** the user reads it
- **THEN** `web_supplement` holds the date of the search and the two sentences in their order, with one and two sources

#### Scenario: An item without supplement answers null
- **WHEN** the user captures a link, then reads it
- **THEN** both answers hold `web_supplement` as null

#### Scenario: The lists do not carry the supplement
- **GIVEN** an item with a supplement
- **WHEN** the user lists the items
- **THEN** no entry has a `web_supplement` member

### Requirement: The supplement is searched
The full-text search SHALL look into the sentences of the supplement, with the weight of the fiche, and SHALL follow each change of it. The names of the sites and the addresses SHALL NOT be searched (RG-95, RG-143).

#### Scenario: A word that only the web gave finds the item
- **GIVEN** an item whose supplement alone holds the word `zanzibar`
- **WHEN** the user searches `zanzibar`
- **THEN** the item is found

#### Scenario: A removed supplement is no longer searched
- **GIVEN** the same item, whose supplement the user removed
- **WHEN** the user searches `zanzibar`
- **THEN** no item is found

#### Scenario: A change of tag keeps the supplement searched
- **GIVEN** the same item with its supplement
- **WHEN** a tag is added to it, then renamed, and the user searches `zanzibar`
- **THEN** the item is found

#### Scenario: The name of a site finds nothing
- **GIVEN** an item whose supplement cites the site `quokka.example`, a word no text holds
- **WHEN** the user searches `quokka`
- **THEN** no item is found

#### Scenario: The items of before the update are still found
- **GIVEN** a database of before the update, with an analysed item whose fiche holds `sourdough`
- **WHEN** the service starts with the update and the user searches `sourdough`
- **THEN** the item is found

### Requirement: The detail of an item carries the two texts of its note
The complete `Item` SHALL carry `note_left_out`, what its capture note made its analysis leave out, and `note_added`, what the note adds to its content, each null without any. An item summary SHALL NOT carry them, and the full-text search SHALL NOT look into them: the note itself is searched already (RG-95, RG-145, RG-155, ADR-0017).

#### Scenario: An item answers the two texts of its note
- **GIVEN** an analysed link whose `note_left_out` is « le bootcamp » and whose `note_added` is « Fictor déjà testé »
- **WHEN** the user reads it
- **THEN** the answer holds both texts

#### Scenario: An item without them answers null
- **WHEN** the user captures a link with a capture note, then reads it before any analysis
- **THEN** both answers hold `note_left_out` and `note_added` as null

#### Scenario: The lists do not carry the two texts
- **GIVEN** an item with both texts
- **WHEN** the user lists the items
- **THEN** no entry has a `note_left_out` nor a `note_added` member

#### Scenario: A word that only the two texts hold finds nothing
- **GIVEN** an item whose `note_left_out` alone holds the word `zanzibar`
- **WHEN** the user searches `zanzibar`
- **THEN** the answer lists no item

### Requirement: The detail of an item carries the requests of its note
The complete `Item` SHALL carry `requests`, one at most of each kind, `web` first, empty without any. Each SHALL give its `kind`; its `state`, one of `waiting`, `postponed`, `nothing`, `no_fiche`, `not_sent` and `answered`, with the date it began; `asked`, the question or the words to compare with, null once the note no longer asks; and `answer`, null without any, with its own question, its date, and the sentences with their pages, or for each fiche compared its identifier and its rows. A removed answer SHALL NOT be told. An item summary SHALL NOT carry them (RG-145, RG-158, ADR-0017).

#### Scenario: An item answers its requests
- **GIVEN** an item with an answered search, and a comparison that waits
- **WHEN** the user reads it
- **THEN** `requests` holds the search with its question, its date and its sentences, then the comparison, `waiting`, with an `answer` null

#### Scenario: A former answer stays beside a new request
- **GIVEN** an item answered for a question, whose new question waits
- **WHEN** the user reads it
- **THEN** its request is `waiting` with the new question in `asked`, and its `answer` holds the former question, date and sentences

#### Scenario: An item without request answers an empty list
- **WHEN** the user captures a link with the note « cherche le prix », then reads it before any analysis
- **THEN** both answers hold `requests` empty

#### Scenario: The lists do not carry the requests
- **GIVEN** an item with an answered request
- **WHEN** the user lists the items
- **THEN** no entry has a `requests` member

### Requirement: What was found at the request of the note is searched
The full-text search SHALL look into the sentences found for a request, as it does into those of the supplement, and SHALL follow each change of either. Neither the question, the names of the sites, the addresses nor the rows of a comparison SHALL be searched (RG-95, RG-158).

#### Scenario: A word that only a requested search gave finds the item
- **GIVEN** an item with a supplement that alone holds `quokka` and an answered search that alone holds `zanzibar`
- **WHEN** the user searches each word, then removes the answer and searches each again
- **THEN** both find the item, then `quokka` only

#### Scenario: A removed supplement leaves the requested sentences searched
- **GIVEN** the same item
- **WHEN** the user removes its supplement and searches each word
- **THEN** `zanzibar` finds the item, and `quokka` nothing

#### Scenario: A row of a comparison finds nothing
- **GIVEN** an item whose comparison alone holds the word `zanzibar`
- **WHEN** the user searches `zanzibar`
- **THEN** the answer lists no item

### Requirement: An item carries the passages of its user
`GET /api/items/{item_id}` and `GET /api/sync` SHALL answer, in `passages`, every record of the user, in the order of their last write, empty without any; `fiche` SHALL be the one of Hippo (RG-90, RG-97, RG-164).

#### Scenario: The sync brings a passage to the other iPhone
- **GIVEN** a token of a sync, then a passage changed
- **WHEN** a sync is asked with this token
- **THEN** it answers the item with the record in `passages`, and the fiche of Hippo

### Requirement: The search reads the version of the user
The search SHALL read the fiche as its user reads it: the changed and added passages, the annotations of passages, and the lines gone down under « Noté par toi »; not the text of Hippo that a passage replaced, nor a removed passage (RG-95, RG-164, RG-165).

#### Scenario: A word of the user is found
- **GIVEN** a fiche with a passage changed, one added and one annotated, each with a word of its own
- **WHEN** the user searches each word
- **THEN** the item is found each time

#### Scenario: The replaced text is no longer found
- **GIVEN** a passage of Hippo that alone holds `zanzibar`, then changed without this word
- **WHEN** the user searches `zanzibar`, then puts the passage back and searches again
- **THEN** the item is found the second time only

#### Scenario: A removed passage is not found
- **GIVEN** a passage of Hippo that alone holds `zanzibar`, removed
- **WHEN** the user searches `zanzibar`
- **THEN** no item is found

#### Scenario: Words gone down are found
- **GIVEN** a changed passage that alone holds `zanzibar`
- **WHEN** the item is analysed again, then the user searches `zanzibar`
- **THEN** the item is found

#### Scenario: A library made before the passages is searched as before
- **GIVEN** a database at the migration before the passages, with analysed items, tags and a web supplement
- **WHEN** it is migrated
- **THEN** each search gives what it gave before, and no `change_seq` moved
