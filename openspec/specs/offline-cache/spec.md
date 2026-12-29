# offline-cache Specification

## Purpose
Gives the iPhone app its local copy of the user's library: how `GET /api/sync` fills it and keeps it in step, what happens on `410`, an error or an interrupted sync, the sync state the screens show, and the list, filters, search and counts that read it without the network, the pending writes of the queue (`offline-writes`) included; and how it holds, apart from the sync, the morning editions of the last 7 days and the two swipe settings, of the edition and of « À lire » (RG-97, RG-102, RG-124, RG-134, RG-137, ADR-0018, ADR-0035).

Terms used below: **the copy** is the app's local database of the user's items, categories, content types and tags; **the server** answers `GET /api/sync` as `offline-sync` specifies, simulated at the generated API client; a **page** is one answer of `GET /api/sync`; a **full sync** is a sync without `sync_token`, an **incremental sync** one with the stored token. Every scenario runs in jest on a real SQLite database in a temporary folder, with every local migration applied; nothing mocks SQLite.

## Requirements

### Requirement: A first sync fills the copy and keeps the token of its last page
With no copy, the app SHALL send a full sync and follow `next_cursor` until it is null, then hold every row the pages answered and keep the `sync_token` of the last page for the next sync. Every request SHALL carry the build-time token and ask `limit=100` (RG-97, ADR-0018, ADR-0035).

#### Scenario: A first sync follows every page and keeps the last token
- **GIVEN** an empty copy, and a server whose full sync answers three pages holding two items, the 24 starting categories, the 7 content types and a tag
- **WHEN** the app syncs
- **THEN** the app sent three requests without `sync_token`, the second and third with the previous page's `next_cursor`, each with `limit=100` and the bearer token, and the copy holds the two items, 24 categories, 7 content types and the tag, and the stored token is the third page's

#### Scenario: A private item is kept in the copy
- **GIVEN** a server whose full sync answers a private item with its capture note
- **WHEN** the app syncs
- **THEN** the copy holds the item, private, with its capture note

### Requirement: A full sync replaces the copy only at its last page
A full sync SHALL build a new copy beside the current one and replace it at once when the last page has been received; a row of the current copy that the full sync did not answer MUST NOT remain. A full sync that stops before its last page MUST leave the current copy and its token as they were (RG-97, RG-98, ADR-0035).

#### Scenario: A full sync drops the rows it does not answer
- **GIVEN** a copy holding items A and B, and a server whose full sync answers only item A and item C
- **WHEN** the app sends a full sync to its end
- **THEN** the copy holds items A and C, and not B

#### Scenario: A full sync cut between two pages keeps the current copy
- **GIVEN** a copy holding item A whose token the server refused, and a server whose full sync answers a first page with item C, then fails on the second page with no answer
- **WHEN** the app sends that full sync
- **THEN** the copy still holds item A and not C, and no token is stored

#### Scenario: The copy stays readable during a full sync
- **GIVEN** a copy holding item A, and a full sync whose second page has not been answered yet
- **WHEN** the library list is read from the copy
- **THEN** it holds item A

### Requirement: An incremental sync applies changed rows and tombstones
With a stored token, the app SHALL send an incremental sync: each live row answered SHALL replace the row of the same id (the same key for a content type) or be added; each tombstone SHALL remove the row it names, and a tombstone of a row the copy does not hold SHALL change nothing. The new token SHALL be kept only after the last page (RG-79, RG-97, ADR-0035).

#### Scenario: Changed and new rows are applied
- **GIVEN** a copy holding item A titled « Tarte » with its token, and a server whose incremental sync answers item A titled « Tarte tatin » and a new item B
- **WHEN** the app syncs
- **THEN** the app sent the stored token, and the copy holds A titled « Tarte tatin » and B

#### Scenario: Tombstones remove their rows
- **GIVEN** a copy holding an item, a category, a tag and the content type `wine`, and a server whose incremental sync answers a tombstone for each, `wine` by its key
- **WHEN** the app syncs
- **THEN** none of the four rows remains in the copy

#### Scenario: A tombstone of an unknown row changes nothing
- **GIVEN** a copy holding item A, and a server whose incremental sync answers a tombstone for an item the copy never held
- **WHEN** the app syncs
- **THEN** the sync succeeds and the copy holds item A

#### Scenario: An incremental sync cut between two pages keeps the old token
- **GIVEN** a copy with token T1, and a server whose incremental sync answers a first page with item B, then fails with no answer
- **WHEN** the app syncs, then syncs again on a server that answers item B and item C in one last page with token T2
- **THEN** the second sync sent T1, and the copy holds B and C once each, with token T2

#### Scenario: Nothing changed keeps the copy and stores the new token
- **GIVEN** a copy with token T1, and a server whose incremental sync answers one empty last page with token T2
- **WHEN** the app syncs
- **THEN** the copy is unchanged and the stored token is T2

### Requirement: A row that references a row not received yet is tolerated
An item whose category, content type or tag is not in the copy SHALL still be kept and listed; until a later sync brings the missing row, it SHALL show no category, no type name or no tag name for it (ADR-0035).

#### Scenario: An item in a category not received yet is listed
- **GIVEN** a server whose sync answers an item in category 99, and no category 99
- **WHEN** the app syncs and reads the library list
- **THEN** the item is listed without a category name, and the sync succeeded

### Requirement: A refused token makes the app sync everything again
A `410` with type `urn:hippo:problem:sync-expired` SHALL make the app forget its token and send a full sync at once; the current copy SHALL stay readable until that full sync replaces it. If the full sync does not reach its last page, the next sync SHALL again be a full sync (RG-97, RG-98, ADR-0035).

#### Scenario: A 410 starts a full sync that replaces the copy
- **GIVEN** a copy holding item A with token T1, and a server that answers T1 with `410` `sync-expired`, then answers a full sync with item B only
- **WHEN** the app syncs
- **THEN** the app sent T1, then a request without `sync_token`, and the copy holds B and not A

#### Scenario: A full sync after a 410 cut by the network is a full sync again next time
- **GIVEN** a copy holding item A with token T1, a server that answers T1 with `410`, then fails the full sync with no answer
- **WHEN** the app syncs, then syncs again
- **THEN** after the first sync the copy still holds item A, and the second sync sends no `sync_token`

### Requirement: Only one sync runs at a time, and a request during it runs one more after
A sync requested while another runs SHALL NOT run beside it: exactly one more sync SHALL run right after the running one ends, however many requests came meanwhile, so that a change written on the server during the running sync is received (ADR-0018).

#### Scenario: Requests during a sync run one more sync after it
- **GIVEN** a sync whose first page has not been answered yet
- **WHEN** a second and a third sync are requested, then the server answers every request with a last page
- **THEN** the server received two requests, one after the other, never at the same time

#### Scenario: A capture made during a sync is received by the sync that follows
- **GIVEN** a full sync running, and an item captured on the server after its first page
- **WHEN** a sync is requested before the full sync ends
- **THEN** once both syncs ended, the copy holds the new item

### Requirement: Going to the background stops the sync without reporting offline
When the app goes to the background, the running sync SHALL be cancelled: what it applied stays, its state SHALL NOT become offline, and coming back to the foreground SHALL start a new sync (ADR-0018). A sync asked by the background task of the morning notification runs in the background and SHALL be cancelled only when iOS ends the task (RG-135).

#### Scenario: A sync cancelled by the background is not offline
- **GIVEN** a copy last synced at 2026-12-01 18:04 UTC, and a sync whose page has not been answered
- **WHEN** the app goes to the background
- **THEN** the request is cancelled, and the state is not offline: it is up to date since 2026-12-01 18:04 UTC

#### Scenario: The end of the background task cancels its sync
- **GIVEN** the background task running, its sync waiting for a page
- **WHEN** iOS ends the task
- **THEN** the request is cancelled, and what the sync applied stays

### Requirement: A full sync cut before its end resumes where it stopped
A full sync that did not reach its last page SHALL continue, at the next sync, from the page after the last one applied; if the server refuses that cursor (`400` or `410`), the full sync SHALL start over without a cursor. The current copy SHALL stay readable until the replacement (RG-97, RG-98, ADR-0035).

#### Scenario: An interrupted full sync continues from its last page
- **GIVEN** a full sync whose first page was applied with a `next_cursor` C1, and whose second page got no answer
- **WHEN** the app syncs again
- **THEN** its first request carries the cursor C1 and no `sync_token`, and at the end the copy holds the rows of both pages

#### Scenario: A refused resume cursor starts the full sync over
- **GIVEN** an interrupted full sync with a stored cursor C1
- **WHEN** the app syncs again and the server answers C1 with `410` `sync-expired`
- **THEN** the next request carries neither cursor nor token, and the rows of the interrupted sync are not in the copy unless answered again

### Requirement: A 400 on an incremental sync starts a full sync once
A `400` answered to an incremental sync SHALL make the app forget its token and send a full sync once; a `400` on a full sync SHALL end the sync as failed, without retrying it (ADR-0035).

#### Scenario: An unreadable token is replaced by a full sync
- **GIVEN** a copy holding item A with a token the server answers with `400`
- **WHEN** the app syncs, and the server answers the full sync with item B
- **THEN** the copy holds B only and a new token

#### Scenario: A 400 on a full sync fails without a loop
- **GIVEN** a server that answers every request with `400`
- **WHEN** the app syncs with a token
- **THEN** the server received two requests, the token's and one without, and the state is failed

### Requirement: The copy is bound to its server and token
The copy SHALL keep a fingerprint of the server URL and the token it was filled with, never the token itself; opened with another server URL or token, it SHALL be emptied and its next sync SHALL be a full sync (RG-90, ADR-0016, ADR-0022).

#### Scenario: A copy filled for another token is emptied
- **GIVEN** a copy filled with item A through a token T-A
- **WHEN** the app opens it with a token T-B, then syncs with a server that answers item B
- **THEN** the sync was a full sync, the copy holds B only, and no file of the copy holds T-A nor T-B

### Requirement: The copy is never in the iPhone's backup
The copy SHALL be stored in the app's caches folder (`Library/Caches`), never in `Documents`, so that no backup of the iPhone holds it, private items included (RG-92, decided on 2026-12-02).

#### Scenario: The copy goes to the caches folder
- **GIVEN** the default database folder of the app `/var/mobile/Containers/Data/Application/X/Documents/SQLite`
- **WHEN** the folder of the copy is chosen
- **THEN** it is `/var/mobile/Containers/Data/Application/X/Library/Caches/SQLite`

#### Scenario: An unexpected default folder is refused
- **GIVEN** a default database folder that does not end with `Documents/SQLite`
- **WHEN** the folder of the copy is chosen
- **THEN** no folder is chosen, the copy is not opened, and the state is copy unavailable

### Requirement: The app syncs when it opens, comes back to the foreground, or is asked to
The app SHALL request a sync when it starts, each time it comes back to the foreground, when a screen asks for one (pull to refresh), and when iOS runs the background task of the morning notification; it SHALL NOT sync on a timer of its own (ADR-0018, RG-135). An app that iOS started in the background SHALL sync when it first comes to the foreground.

#### Scenario: The app syncs when it starts and when it comes back to the foreground
- **WHEN** the app starts, goes to the background, then comes back to the foreground
- **THEN** two syncs were requested, one at the start and one at the return

#### Scenario: A screen can ask for a sync
- **GIVEN** the app started and synced
- **WHEN** a screen asks for a sync
- **THEN** one more sync is sent

#### Scenario: An app started in the background syncs when it is opened
- **GIVEN** the app started by iOS in the background, its sync at the start ended
- **WHEN** the app comes to the foreground
- **THEN** one more sync is sent

### Requirement: The sync state tells what the copy is worth
The app SHALL expose a sync state: never synced; syncing, with the rows and the items received; up to date, with the time of the last success; offline, with that time if any; full resync; token refused; failed; copy unavailable. No answer within 30 seconds, `502`, `503` and `504` SHALL be offline; `500` and other errors failed, never retried in a loop. Errors MUST keep the copy (RG-97, ADR-0016).

#### Scenario: A sync in progress counts the rows received
- **GIVEN** an empty copy and a full sync of two pages of 100 and 50 rows
- **WHEN** the first page has been applied and the second is awaited
- **THEN** the state is syncing with 100 rows received

#### Scenario: A sync in progress counts the items received
- **GIVEN** an empty copy and a full sync whose first page holds 3 items, 24 categories and 7 content types
- **WHEN** the first page has been applied and the second is awaited
- **THEN** the state is syncing with 3 items received

#### Scenario: A successful sync reports up to date with its time
- **GIVEN** a clock at 2026-12-02 10:00 UTC
- **WHEN** a sync succeeds
- **THEN** the state is up to date since 2026-12-02 10:00 UTC

#### Scenario: No answer reports offline and keeps the copy
- **GIVEN** a copy holding item A, last synced at 2026-12-01 18:04 UTC
- **WHEN** a sync gets no answer from the server
- **THEN** the state is offline since 2026-12-01 18:04 UTC and the copy holds item A

#### Scenario: A gateway error reports offline
- **GIVEN** a copy holding item A
- **WHEN** the server answers `502`, then on the next sync `503`, then `504`
- **THEN** each time the state is offline and the copy holds item A

#### Scenario: A page without answer within 30 seconds reports offline
- **GIVEN** a copy holding item A, and a server that never answers
- **WHEN** a sync has waited 30 seconds for its page
- **THEN** the request is cancelled, the state is offline and the copy holds item A

#### Scenario: A 401 reports a refused token and keeps the copy
- **GIVEN** a copy holding item A
- **WHEN** the server answers `401`
- **THEN** the state is token refused and the copy holds item A

#### Scenario: A server error reports a failed sync and keeps the copy
- **GIVEN** a copy holding item A with token T1
- **WHEN** the server answers `500`
- **THEN** the state is failed, the copy holds item A and the stored token is T1

#### Scenario: A refused token reports a full resync while the copy is kept
- **GIVEN** a copy holding item A, a server that answers its token with `410`, and a full sync whose first page has not been answered
- **WHEN** the state is read
- **THEN** it is full resync, and the copy holds item A

### Requirement: The library list reads the user's live items, newest first
The copy SHALL list its items newest capture first (`created_at`, then `id`, both descending), private ones included, from the copy alone, with no request to the server (RG-11, RG-96, RG-97).

#### Scenario: Items captured in the same second keep their order
- **GIVEN** two items captured at `2026-11-01T10:00:05Z` and `2026-11-01T10:00:05.5Z`
- **WHEN** the library list is read
- **THEN** the item of `10:00:05.5Z` comes first

#### Scenario: Items are listed newest first without the network
- **GIVEN** a copy holding three items captured on 2026-11-01, 2026-11-03 and 2026-11-02, stored in that order, and a server that does not answer
- **WHEN** the library list is read
- **THEN** it holds the items of 2026-11-03, 2026-11-02 and 2026-11-01, in that order, and no request was sent

### Requirement: Filters select items and combine
The list SHALL filter by content type key, by category with every category below it, an item being in each of its categories, by tags (every one required), by read status, by pinned, by « has a fiche » and by À trier (no category); filters SHALL combine with each other and with the search. By read status, « to read » SHALL give the items never opened, « read » all the others, and « in progress » those of them whose place is kept: opened, their end not reached, their position rounding to 1 % or more. A filter on a type, category or tag absent from the copy SHALL answer an empty list (RG-13, RG-50, RG-51, RG-75, RG-96).

#### Scenario: A category filter includes its subcategories
- **GIVEN** an item in root category Dev, one in its subcategory Java & Spring and one in Cuisine
- **WHEN** the list is filtered on Dev
- **THEN** it holds the first two items only

#### Scenario: Every tag filtered is required
- **GIVEN** an item tagged `kubernetes` and `helm`, and an item tagged `kubernetes` only
- **WHEN** the list is filtered on `kubernetes` and `helm`
- **THEN** it holds the first item only

#### Scenario: Filters combine with each other
- **GIVEN** a `recipe` to read, a `recipe` read and a `tip` to read
- **WHEN** the list is filtered on type `recipe` and read status to read
- **THEN** it holds the first item only

#### Scenario: À trier lists the items without a category
- **GIVEN** an item without category and an item in Cuisine
- **WHEN** the list is filtered on À trier
- **THEN** it holds the first item only

#### Scenario: Pinned lists the pinned items
- **GIVEN** a pinned item and an item not pinned
- **WHEN** the list is filtered on pinned
- **THEN** it holds the pinned item only

#### Scenario: A filter on an unknown category answers an empty list
- **WHEN** the list is filtered on a category id the copy does not hold
- **THEN** it is empty

#### Scenario: The fiche filter keeps the items that have a fiche
- **GIVEN** an item never analysed, an analysed item, and an analysed item queued again for analysis with its fiche kept
- **WHEN** the list is filtered on « has a fiche »
- **THEN** it holds the last two items only

#### Scenario: À trier with a category is empty
- **GIVEN** an item without category and an item in Cuisine
- **WHEN** the list is filtered on À trier and on Cuisine
- **THEN** it is empty

#### Scenario: A category filter includes every level below
- **GIVEN** Tech, Dev under it and Java & Spring under Dev, with one item in each, and one item in Cuisine
- **WHEN** the list is filtered on Dev, then on Tech
- **THEN** it holds the items of Dev and Java & Spring, then those of the three

#### Scenario: A category filter finds the items it is another category of
- **GIVEN** Tech with Infra under it, an item in IA and in Infra as another category, and an item in IA only
- **WHEN** the list is filtered on Infra, on Tech, then on IA
- **THEN** it holds the first item, once, with the category IA; the same; then both

#### Scenario: What is in progress is read too
- **GIVEN** items `to_read`, `in_progress` at 0.45, at 0.005, at 0.004 and at 0, and `read` at 0.3
- **WHEN** the list is filtered on each read status
- **THEN** « to read » holds the first, « in progress » the second and the third, and « read » all but the first, each count being the length of its list

### Requirement: The search matches every word from its start, ignoring case and accents
A search SHALL find the items where each word of the query appears in the title, the fiche, the capture note, the annotations or the tag names, as a whole word or as the start of a word, ignoring case and accents; private items SHALL be found (RG-11, RG-78, RG-95, RG-97).

#### Scenario: Every word must match
- **GIVEN** an item titled « Kubernetes probes » and an item titled « Kubernetes helm »
- **WHEN** the copy is searched for `kubernetes probes`
- **THEN** only the first item is found

#### Scenario: The start of a word matches
- **GIVEN** an item titled « Kubernetes en production »
- **WHEN** the copy is searched for `kube`
- **THEN** the item is found

#### Scenario: Case and accents are ignored
- **GIVEN** an item titled « Crème brûlée »
- **WHEN** the copy is searched for `CREME brulee`
- **THEN** the item is found

#### Scenario: The fiche, the capture note, the annotations and the tags are searched
- **GIVEN** four items, whose only occurrence of `zanzibar` is in the fiche, the capture note, the annotations and a tag name respectively
- **WHEN** the copy is searched for `zanzibar`
- **THEN** the four items are found

#### Scenario: A word inside another word does not match
- **GIVEN** an item titled « Microservices »
- **WHEN** the copy is searched for `service`
- **THEN** no item is found

### Requirement: The query is never read as search syntax
Each word of the query SHALL be matched as plain text: quotes, `*`, `-`, `+`, `:`, parentheses and the words `AND`, `OR`, `NOT`, `NEAR` MUST NOT change the meaning nor cause an error; a query without any letter or digit SHALL find nothing (RG-95).

#### Scenario: Search operators are plain words
- **GIVEN** an item titled « Spring OR Quarkus » and an item titled « Spring Boot »
- **WHEN** the copy is searched for `spring OR`
- **THEN** only the first item is found, and no error is raised

#### Scenario: Quotes and parentheses cause no error
- **WHEN** the copy is searched for `"tarte (tatin` and for `title:citron*`
- **THEN** both searches answer a list, possibly empty, without error

#### Scenario: A query without letter or digit finds nothing
- **WHEN** the copy is searched for `*** --`
- **THEN** the list is empty

### Requirement: Search results come by relevance, the title first
With a search, the list SHALL be ordered by relevance, a word found in the title weighing ten times more than elsewhere, then newest first; filters SHALL still apply, a category filter included, without putting pinned items first (RG-77, RG-95).

#### Scenario: A title match ranks first
- **GIVEN** a newer item with `tatin` in its fiche only and an older item with `tatin` in its title
- **WHEN** the copy is searched for `tatin`
- **THEN** the item with `tatin` in its title comes first

#### Scenario: A search combines with filters
- **GIVEN** a `recipe` titled « Tarte tatin » and a `tip` titled « Tatin sans moule »
- **WHEN** the copy is searched for `tatin` with the type filter `recipe`
- **THEN** only the recipe is found

### Requirement: The search follows every change the sync brings
A change of an item's title, fiche, capture note, annotations or tags, a tag renamed, and a row removed by a tombstone SHALL be reflected by the next search (RG-58, RG-78, RG-95).

#### Scenario: An analysed item is found by its new title
- **GIVEN** a copy holding an item titled « https://example.com/x »
- **WHEN** a sync answers it titled « Tarte tatin » and the copy is searched for `tatin`
- **THEN** the item is found

#### Scenario: A renamed tag is searched under its new name
- **GIVEN** an item tagged `k8s`
- **WHEN** a sync answers the tag renamed `kubernetes`, and the copy is searched for `kubernetes`, then for `k8s`
- **THEN** the item is found by the first search and not by the second

#### Scenario: A deleted item is not found
- **GIVEN** an item titled « Tarte tatin »
- **WHEN** a sync answers its tombstone and the copy is searched for `tatin`
- **THEN** no item is found

### Requirement: Categories, types and tags carry counts computed from the copy
The copy SHALL give the categories as a tree of any depth, every category of the copy exactly once, the content types and the tags, each with the number of live items of the copy: a category counts the items in it, as their main category or another one, and in every category below it, each item once; the counts sent by the server are not used. Categories that the pages applied so far leave under each other SHALL be given too (RG-50, RG-51, RG-57, RG-58, ADR-0035).

#### Scenario: A category counts the items of its subcategories
- **GIVEN** a root category with one item, and its subcategory with two items
- **WHEN** the categories are read
- **THEN** the root counts 3 and the subcategory 2, under the root

#### Scenario: Counts follow the copy, not the server
- **GIVEN** a tag answered by the server with `item_count` 7, carried by two items of the copy
- **WHEN** the tags are read
- **THEN** the tag counts 2

#### Scenario: A deleted item no longer counts
- **GIVEN** a content type `recipe` carried by two items
- **WHEN** a sync answers the tombstone of one of them and the content types are read
- **THEN** `recipe` counts 1

#### Scenario: A subcategory whose category was deleted stays in the tree
- **GIVEN** a root category and its subcategory, then a sync that answers the root's tombstone
- **WHEN** the categories are read
- **THEN** the subcategory is given without a root, with its count

#### Scenario: A category counts the items of every level below
- **GIVEN** Tech, Dev under it and Java & Spring under Dev, with one item in each
- **WHEN** the categories are read
- **THEN** Tech counts 3, Dev 2 under it and Java & Spring 1 under Dev

#### Scenario: Categories left under each other halfway through a sync are still given
- **GIVEN** a copy where Dev is under Tech; on the server, Dev made a root, Tech moved under Dev, then Dev recoloured; and a sync cut after the page that holds Tech alone
- **WHEN** the categories are read, then the sync ends and they are read again
- **THEN** Dev and Tech are both given, once each, with their counts, then Tech is under Dev, a root

#### Scenario: An item in several categories counts once in each and above them
- **GIVEN** Tech with Dev and IA under it, and Cuisine; an item in Dev, and in IA and Cuisine as other categories; an item in Dev only
- **WHEN** the categories are read
- **THEN** Tech counts 2, Dev 2, IA 1 and Cuisine 1

### Requirement: A category's colour is its own, else that of the nearest category above
The copy SHALL give each category the colour to show: its own colour; else that of the nearest category above it in the copy that has one; else the `display_color` the server sent for the highest category above it in the copy, itself when there is none. A category recoloured or uncoloured thus changes those below it without the server rewriting them (RG-59).

#### Scenario: A subcategory takes the new colour of its root
- **GIVEN** a root `#3A7D44` and its subcategory without colour, synced
- **WHEN** a sync answers the root recoloured `#AA0000` and nothing for the subcategory
- **THEN** the subcategory's colour is `#AA0000`

#### Scenario: A subcategory follows its root when the root loses its colour
- **GIVEN** a root `#3A7D44` and its subcategory without colour, synced
- **WHEN** a sync answers the root without colour, with `display_color` `#3A5BC7`, and nothing for the subcategory
- **THEN** the subcategory's colour is `#3A5BC7`

#### Scenario: A subcategory keeps its own colour
- **GIVEN** a root `#3A7D44` and its subcategory coloured `#123456`
- **WHEN** the categories are read
- **THEN** the subcategory's colour is `#123456`

#### Scenario: A category without any colour takes the colour the server sent
- **GIVEN** a root without colour, sent with `display_color` `#3A5BC7`, and its subcategory without colour
- **WHEN** the categories are read
- **THEN** both colours are `#3A5BC7`

#### Scenario: A category takes the colour of the nearest category above that has one
- **GIVEN** Tech `#3A7D44`, Dev under it without colour, Java & Spring under Dev without colour, IA under Tech `#123456` and Modèles under IA without colour
- **WHEN** a sync answers Tech recoloured `#AA0000` and nothing else
- **THEN** Dev and Java & Spring are `#AA0000`, IA and Modèles `#123456`

### Requirement: Only rows still in the copy name, filter and index an item
An item's categories, content type and tags SHALL count, for the filters, the names given and the search, only while that category, type or tag is in the copy; a tag received or removed SHALL be reflected by the next search on every item carrying it. An item whose main category was removed SHALL not be in À trier, and be found under its other categories only. Only the name of a new tag of a pending write is searched and named before the copy holds it (RG-58, RG-95, RG-96, RG-102, ADR-0035).

#### Scenario: A removed tag no longer finds nor filters its items
- **GIVEN** an item tagged `helm` and `kubernetes`
- **WHEN** a sync answers the tombstone of `helm`, then the copy is searched for `helm` and filtered on `kubernetes`
- **THEN** the search finds nothing, and the filter lists the item with `kubernetes` as its only tag name

#### Scenario: An item received before its renamed tag is searched under the new name
- **GIVEN** a full sync whose first page answers an item tagged with tag 5, and whose last page answers tag 5 named `kubernetes`
- **WHEN** the full sync ends and the copy is searched for `kubernetes`
- **THEN** the item is found

#### Scenario: An item whose category was removed is neither in À trier nor in a category
- **GIVEN** an item in Cuisine
- **WHEN** a sync answers the tombstone of Cuisine, then the list is filtered on À trier
- **THEN** the item is not listed, and it is still listed without filter

#### Scenario: An item whose main category was removed stays in the others
- **GIVEN** an item in Cuisine, and in Maison as another category
- **WHEN** a sync answers the tombstone of Cuisine
- **THEN** the filter on Maison lists the item, Maison counts it, and À trier does not list it

### Requirement: An item is read complete from the copy
The copy SHALL give an item by its id as the complete `Item` the server answered, its fiche included, and nothing for an id it does not hold; a pending write of the queue (`offline-writes`) MUST NOT change this `Item`, which only a sync writes (ADR-0018, ADR-0035).

#### Scenario: An item is read with its fiche
- **GIVEN** a copy holding an analysed recipe with its fiche
- **WHEN** the item is read by its id
- **THEN** it is the `Item` as the server answered it, fiche included

#### Scenario: An unknown id gives nothing
- **WHEN** an item is read by an id the copy does not hold
- **THEN** there is none

#### Scenario: A pending write leaves the item as the server answered it
- **GIVEN** a copy holding an item not pinned, without annotations, in Dev
- **WHEN** it is pinned, annotated and moved to Cuisine without network, then read by its id
- **THEN** it is the `Item` as the server answered it: not pinned, without annotations, in Dev

### Requirement: The copy's schema is versioned and never blocks the app
The copy SHALL carry a schema version: a new copy is created at the current version; an older one SHALL be migrated in one transaction, keeping its rows, its token and an interrupted full sync; a copy of a newer or unknown version, or whose migration fails, SHALL be dropped and recreated empty, so that the next sync fills it (RG-97).

#### Scenario: A new copy is created at the current version
- **WHEN** the copy is opened on an empty folder
- **THEN** its schema version is the current one, and it is empty

#### Scenario: A copy of an unknown version is dropped and refilled
- **GIVEN** a copy file whose schema version is higher than the app knows, holding item A
- **WHEN** the copy is opened, then the app syncs with a server that answers item B
- **THEN** the sync was a full sync and the copy holds item B only

#### Scenario: A copy of version 1 is migrated without a full sync
- **GIVEN** a copy file of schema version 1 with token T1, holding an item analysed at 02:00 and an item never analysed
- **WHEN** the copy is opened, then the app syncs with a server whose last page answers `last_review_at` 01:00 and no row
- **THEN** its schema version is the current one, the sync sent T1, and the review counts hold 1 item

#### Scenario: A migrated copy does not know its review date before its next sync
- **GIVEN** a copy file of schema version 1 holding an analysed item
- **WHEN** the copy is opened and the review counts are read
- **THEN** there are none

#### Scenario: A full sync interrupted under version 1 resumes after the migration
- **GIVEN** a copy file of schema version 1 holding item A, with a full sync interrupted after a first page holding item B analysed at 02:00 and its cursor C1
- **WHEN** the copy is opened, then the app syncs with a server that answers C1 with a last page holding item C and `last_review_at` 01:00
- **THEN** the request carried C1, the copy holds B and C and not A, and the review counts hold 1 item

### Requirement: The copy and the sync log nothing
No log line of the app SHALL hold a `sync_token`, a cursor or any item content, on success or failure (ADR-0027).

#### Scenario: A sync logs neither token nor content
- **GIVEN** an item titled « Tarte tatin », a token T1 and a server that answers T1 with `410`, then `500`
- **WHEN** the app syncs, then the copy is searched for `tatin`
- **THEN** no console output holds T1, a cursor nor `Tarte tatin`

### Requirement: A blank query is no search
A query made of white space only SHALL list the items as without a search (RG-95, RG-96).

#### Scenario: A blank query lists every item
- **GIVEN** two items in the copy
- **WHEN** the list is read with a query of two spaces
- **THEN** it holds both items, newest first

### Requirement: The copy counts the items of a list
The copy SHALL give the number of items a list would hold with the same filters and search, without any limit (RG-96).

#### Scenario: The count equals the list for every filter
- **GIVEN** items that each filter, the search, and their combinations tell apart
- **WHEN** each list and its count are read, À trier with a category and a query without any word included
- **THEN** each count is the length of its list

### Requirement: The item to resume is the one read last
The copy SHALL give as the item to resume, among the items whose place is kept, as the filter « in progress » lists them, the one whose `read_progress_at` is the latest, compared as instants; a missing or null date comes last, then the newest capture; none when no place is kept (RG-75, RG-97, RG-101).

#### Scenario: The item read last is the one to resume
- **GIVEN** two items in progress with `read_progress_at` `2026-12-03T10:00:05Z` and `2026-12-03T10:00:05.5Z`, and an item read later
- **WHEN** the item to resume is read
- **THEN** it is the item of `10:00:05.5Z`

#### Scenario: An item in progress without a date comes last
- **GIVEN** an item in progress whose stored summary has no `read_progress_at`, captured today, and an item in progress with a date, captured last month
- **WHEN** the item to resume is read
- **THEN** it is the item with a date

#### Scenario: No item in progress gives none to resume
- **GIVEN** items to read and read only
- **WHEN** the item to resume is read
- **THEN** there is none

#### Scenario: An item opened without being scrolled is not the one to resume
- **GIVEN** an item `in_progress` at 0 read today, and one `in_progress` at 0.2 read yesterday
- **WHEN** the item to resume is read
- **THEN** it is the second

### Requirement: An item is read with the names the copy holds
The copy SHALL give an item by its id with its main category (name, those above it, colour, icon), the names of its other categories in the order of the tree, its content type name and its tags as the list gives them, and nothing for an id it does not hold (RG-50, RG-130, ADR-0035).

#### Scenario: An item is read with its category and type names
- **GIVEN** a recipe in Cuisine
- **WHEN** it is read with its names
- **THEN** its category is Cuisine with its colour and its icon, and its type name is « Recette »

#### Scenario: An unknown id has no names
- **WHEN** an id the copy does not hold is read with its names
- **THEN** there is none

#### Scenario: An item is read with its other categories
- **GIVEN** an item in IA, and in Dev, Infra and a category the copy does not hold as other categories, Infra arranged before Dev
- **WHEN** it is read with its names
- **THEN** its category is IA and its other categories are Infra, then Dev

### Requirement: The copy keeps each item's analysis date
The copy SHALL keep, for each item, the instant of its `analyzed_at` as the last page holding it answered it, none for an item never analysed, replaced by every later row of the item, in the live copy and in the copy a full sync fills (RG-70, RG-97, ADR-0035).

#### Scenario: An analysed item keeps its analysis date
- **GIVEN** a server whose sync answers an item analysed at `2026-12-07T02:00:00.5Z` and an item never analysed
- **WHEN** the app syncs and the items analysed after `2026-12-07T02:00:00Z` are counted
- **THEN** the count is 1

#### Scenario: A reanalysis replaces the analysis date
- **GIVEN** a copy holding an item analysed at 01:00 with a review date of 02:00
- **WHEN** an incremental sync answers the item analysed at 03:00, and the items analysed since the review date are counted
- **THEN** the count is 1

#### Scenario: A full sync keeps the analysis dates it brings
- **GIVEN** a copy whose token the server refuses with `410`, and a full sync of two pages each holding an item analysed after the review date
- **WHEN** the app syncs and the items analysed since the review date are counted
- **THEN** the count is 2

### Requirement: The copy keeps the review date of the last page, replaced and never maximised
At the last page of a sync, the copy SHALL replace its review date by the page's `last_review_at`, null included, even when it is earlier; it SHALL compare it as an instant. A last page without that member, or with a value that is not a date, SHALL leave the review date unknown, and the sync SHALL still succeed. A sync that does not reach its last page MUST leave the review date as it was (RG-71, RG-97, RG-98, ADR-0035).

#### Scenario: The review date of the last page is kept
- **GIVEN** a server whose sync answers two pages, the first with `last_review_at` 01:00 and the last with 02:00
- **WHEN** the app syncs
- **THEN** the copy's review date is 02:00

#### Scenario: An earlier review date replaces a later one
- **GIVEN** a copy whose review date is 02:00, and a server restored from a backup whose sync answers `last_review_at` 01:00
- **WHEN** the app syncs
- **THEN** the copy's review date is 01:00

#### Scenario: A null review date replaces a date
- **GIVEN** a copy whose review date is 02:00, and a server whose sync answers `last_review_at` null
- **WHEN** the app syncs
- **THEN** the copy's review date is null, and known

#### Scenario: A page without review date leaves it unknown
- **GIVEN** a copy whose review date is 02:00, and an older server whose last page has no `last_review_at` member
- **WHEN** the app syncs
- **THEN** the sync succeeds and the copy's review date is unknown

#### Scenario: An unreadable review date leaves it unknown
- **GIVEN** a server whose last page answers `last_review_at` `garbage`
- **WHEN** the app syncs
- **THEN** the sync succeeds, the copy holds the page's rows, and its review date is unknown

#### Scenario: A sync cut before its last page keeps the review date
- **GIVEN** a copy whose review date is 02:00, and an incremental sync whose first page answers `last_review_at` 03:00, then fails with no answer
- **WHEN** the app syncs
- **THEN** the copy's review date is still 02:00

#### Scenario: A copy filled for another token forgets its review date
- **GIVEN** a copy whose review date is 02:00, filled through a token T-A
- **WHEN** the app opens it with a token T-B
- **THEN** the copy's review date is unknown until its next sync

### Requirement: The copy counts what the review block shows
The copy SHALL give, when its review date is known, the number of its items whose analysis date is strictly later than the review date, every analysed item when the review date is null, with the number of its proposed categories and proposed content types; it SHALL give none while the review date is unknown (RG-70, RG-73, RG-97).

#### Scenario: Items analysed after the review date are counted with the proposals
- **GIVEN** a copy whose review date is 02:00, items analysed at 01:59, 02:00 and 02:01, two proposed categories, an active category and a proposed type
- **WHEN** the review counts are read
- **THEN** they are 1 item, 2 categories and 1 type

#### Scenario: Dates written differently are the same instant
- **GIVEN** a copy whose last page answered `last_review_at` `2026-12-07T02:01:00.1Z`, and items analysed at `2026-12-07T02:01:00.100Z` and `2026-12-07T02:01:00.101Z`
- **WHEN** the review counts are read
- **THEN** they hold 1 item

#### Scenario: A deleted item no longer counts
- **GIVEN** a copy holding an item analysed after its review date
- **WHEN** an incremental sync answers the item's tombstone and the review counts are read
- **THEN** they hold 0 items

#### Scenario: An unknown review date gives no counts
- **GIVEN** a copy filled by an older server whose last page had no `last_review_at`, with analysed items
- **WHEN** the review counts are read
- **THEN** there are none

### Requirement: The copy lists, filters, counts and searches an item with its pending writes
The list, the filters, the counts, the search and the names given for an item SHALL take its pending writes into account, as if the server had already accepted them: pin, annotations, read status and position, content type, categories and tags (RG-77, RG-78, RG-95, RG-96, RG-102).

#### Scenario: A pending write is listed, filtered, counted and searched
- **GIVEN** a copy holding an item in Dev, not pinned, without annotations
- **WHEN** it is pinned, annotated « zanzibar » and moved to Cuisine without network
- **THEN** it is listed under « Épinglés » and under Cuisine, not under Dev, Cuisine counts it, and a search for `zanzibar` finds it

#### Scenario: A pending item with its names is read as it will be
- **GIVEN** a copy holding an item of type Article technique, tagged `java`
- **WHEN** its type is set to Tuto and its tags to `java` and `go` without network, `go` being a tag of the copy
- **THEN** the item read with its names has the type name « Tuto » and the tags `go` and `java`

#### Scenario: Pending categories are filtered and counted
- **GIVEN** a copy holding an item in IA, and in Infra as another category
- **WHEN** it is filed in Dev with IA as its other category, without network
- **THEN** Dev and IA list and count it, and Infra does neither

#### Scenario: A pending write of an older app changes the main category only
- **GIVEN** a queue holding a write of an older app, `{"category_id":<Infra>}` alone, for an item in IA, and in Infra and Dev as other categories
- **WHEN** the copy is opened
- **THEN** the item is shown in Infra, with Dev as its only other category

### Requirement: A sync keeps the pending writes shown
Every page a sync applies to the live copy, and the replacement of the copy at the end of a full sync, SHALL show again the pending writes of the items they bring, and keep each item's analysis date as the server answered it (RG-97, RG-98, RG-102, ADR-0035).

#### Scenario: An incremental page keeps a pending write shown
- **GIVEN** a copy holding an item pinned without network
- **WHEN** an incremental sync answers the item, not pinned, with a new title
- **THEN** the item is listed under « Épinglés » with its new title

#### Scenario: A full sync keeps the pending writes and the analysis dates
- **GIVEN** a copy holding an item analysed after the review date, moved to Cuisine without network, and a token the server refuses with `410`
- **WHEN** the full sync answers the item in Dev, analysed at the same date
- **THEN** after the replacement the item is listed under Cuisine and the review counts still hold it

### Requirement: A new tag of a pending write is searched before it is in the copy
A tag name of a pending write that names no tag of the copy SHALL be searched and given with the item's names at once, but SHALL count in no filter nor count until a sync brings the tag (RG-58, RG-95, RG-96, RG-102).

#### Scenario: A new tag is searched but not filtered before the sync
- **GIVEN** a copy without the tag `zanzibar`
- **WHEN** an item is tagged `zanzibar` without network
- **THEN** a search for `zanzibar` finds it and its names hold `zanzibar`, while the tags of the copy do not list `zanzibar`

### Requirement: The item to resume follows the pending reading writes
The item to resume SHALL take into account the pending reading writes, dated when they were made (RG-75, RG-101, RG-102).

#### Scenario: A fiche opened without network becomes the item to resume
- **GIVEN** a copy holding an item in progress read yesterday and an item to read with a fiche
- **WHEN** the second is opened without network, then scrolled to 20 %
- **THEN** the item to resume is still the first, then the second

### Requirement: A category's icon is its own, else that of the nearest category above
The copy SHALL give each category the icon to show: its own icon; else that of the nearest category above it in the copy that has one; else the `display_icon` the server sent for the highest category above it in the copy, itself when there is none; else `folder`. A category stored before the server had icons SHALL be given by the same rule, without a new full sync and without dropping the copy (RG-97, RG-130).

#### Scenario: A subcategory takes the new icon of the category above
- **GIVEN** a root with the icon `book`, its subcategory without icon and one without icon under that one, synced
- **WHEN** a sync answers the root with the icon `film` and nothing else
- **THEN** the three have the icon `film`

#### Scenario: A subcategory keeps its own icon
- **GIVEN** a root with the icon `book` and its subcategory with the icon `film`
- **WHEN** the categories are read
- **THEN** the subcategory's icon is `film`

#### Scenario: A category whose parent is not in the copy takes the icon the server sent
- **GIVEN** a category without icon, sent with `display_icon` `book`, whose parent the copy does not hold, and one without icon under it
- **WHEN** the categories are read
- **THEN** both icons are `book`

#### Scenario: A copy filled before the icons shows folders, then the icons
- **GIVEN** a copy whose categories were stored by a server without icons
- **WHEN** the categories are read, then an incremental sync answers one of them with the icon `book`, and they are read again
- **THEN** every icon is `folder`, then that category and those below it without icon have `book`, the items and the sync token of the copy were kept, and no full sync was sent

### Requirement: Pinned items come first in the lists that ask for them
A list asked with the pinned items first SHALL give them first, then the others, each newest first, whatever its filters. With a search or with À trier, pinned items MUST NOT be put first. A list that does not ask for it SHALL be newest first (RG-77, RG-95, RG-100, RG-131).

#### Scenario: Pinned items come first in a category
- **GIVEN** in Cuisine an older pinned item and a newer item not pinned
- **WHEN** the list of Cuisine is read with the pinned items first
- **THEN** the pinned item comes first

#### Scenario: Pinned items come first without any filter and with any other
- **GIVEN** an older pinned item and a newer item not pinned, both to read and of the type Recette
- **WHEN** the list is read with the pinned items first, without filter, then on « to read », then on Recette
- **THEN** the pinned item comes first each time

#### Scenario: Pinned items keep their place in À trier and during a search
- **GIVEN** two items without category titled « Levain », an older pinned one and a newer one not pinned
- **WHEN** the list is read with the pinned items first, on À trier, then searched for `levain`
- **THEN** the newer item comes first both times

#### Scenario: A list that does not ask for the pinned items first is newest first
- **GIVEN** an older pinned item and a newer item not pinned
- **WHEN** the list of Aujourd'hui is read
- **THEN** the newer item comes first

### Requirement: The copy gives the dates of a whole list
For any filters, the copy SHALL give the capture date and the pin of every item the list holds, read or not yet, so that a list can be cut by date with true numbers from its first page (RG-131).

#### Scenario: The dates cover the items not read yet
- **GIVEN** 120 items in Cuisine, 3 of them pinned, and one item in Dev
- **WHEN** the first 50 items of Cuisine and the dates of the list are read
- **THEN** there are 120 dates, 3 of them pinned, as many as the count of the list

#### Scenario: A year of captures is dated quickly
- **GIVEN** a copy of 10 000 items
- **WHEN** the dates of the whole library and the five counts of the shelves are read
- **THEN** each is answered within a second

### Requirement: The copy gives the categories in the order of the user
The copy SHALL give the categories of one parent, and the roots, in this order: those with a position first, by position, then the others by name in French order, accents and case aside. A category stored without a position, by a server or an app older than the positions, has none (RG-97, RG-132).

#### Scenario: Arranged siblings come first, then the others by name
- **GIVEN** under Tech, IA at the position 1, Dev at the position 2, then Zéro déchet, Écologie and Cloud without any
- **WHEN** the categories are read
- **THEN** they are, under Tech, IA, Dev, Cloud, Écologie, Zéro déchet

#### Scenario: Siblings never arranged come by name whatever the others do
- **GIVEN** the roots Tech and Cuisine arranged in that order, and Java and Go under Tech without a position
- **WHEN** the categories are read
- **THEN** they are Tech, Go, Java, then Cuisine

#### Scenario: A copy filled before the positions keeps its order
- **GIVEN** a copy whose categories were stored without the member `position`
- **WHEN** the categories are read, then a sync answers one of them with the position 1
- **THEN** they come by name, then that one first

#### Scenario: Positions half received still give every category
- **GIVEN** three roots arranged, and a sync cut after the page that gives the last one the position of the first
- **WHEN** the categories are read
- **THEN** the three are given once each, the two of the same position by name

### Requirement: The copy holds the editions of the last seven days
After each sync the server answered, but for a refused token, the app SHALL ask the list, then each listed edition that the copy does not hold as it was made, the latest first, and show each as soon as it is stored. An edition that the copy holds SHALL not be asked again. One that the list does not hold SHALL leave the copy (RG-97, RG-124).

#### Scenario: A first sync brings the editions
- **GIVEN** an empty copy, and a server with three editions
- **WHEN** the app syncs
- **THEN** the app asked the list once, then the three editions, the latest first, and the copy holds them

#### Scenario: A later sync asks only for what is new
- **GIVEN** a copy that holds the editions of 14 and 15 December, and a server that lists them with the one of 16 December
- **WHEN** the app syncs twice
- **THEN** the edition of 16 December was asked once, the two others never

#### Scenario: An edition made again replaces the one held
- **GIVEN** a copy that holds the edition of the day, and a server put back from a backup that made it again at another time
- **WHEN** the app syncs
- **THEN** the copy holds the new one only

#### Scenario: An edition no longer listed leaves the copy
- **GIVEN** a copy that holds two editions, and a server that lists the second only
- **WHEN** the app syncs
- **THEN** the copy holds the second only

#### Scenario: An edition read on another iPhone is read here
- **GIVEN** a copy that holds the edition of the day, not read, and a server that now lists it with a `read_at`
- **WHEN** the app syncs
- **THEN** the copy gives it as read, without asking for it again

### Requirement: The editions never prevent the library from syncing
The library, its sync when a screen asks for one, and the replay of the writes SHALL not wait for the editions: a sync ends with the library, and one asked meanwhile starts at once. A list or an edition that cannot be read SHALL leave the copy as it was and the state of the sync unchanged, and be asked again after the next sync. An edition that the server answers by an error or by anything else than an edition SHALL not prevent the others from being asked; without answer, the rest SHALL be left to the next sync. A library that fails to sync for another reason than the network or the token SHALL not keep the editions away (RG-97).

#### Scenario: A failure of the editions keeps the sync up to date
- **GIVEN** a copy with an edition, and a server whose sync answers an item and whose list answers `500`
- **WHEN** the app syncs
- **THEN** the item is in the copy, the state is up to date, and the edition is still there

#### Scenario: An edition cut by the network comes at the next sync
- **GIVEN** a server that lists three editions, answers the latest, then nothing for the second
- **WHEN** the app syncs, then syncs again with a server that answers
- **THEN** the copy holds the latest after the first sync, whose third edition was not asked, the three after the second, and the latest was asked once

#### Scenario: An edition the server cannot give does not hold back the others
- **GIVEN** a server that lists two editions, and answers the latest by `500`, by `404`, by JSON that is not an edition, then by a body that is not JSON
- **WHEN** the app syncs, then syncs again with a server that answers
- **THEN** the copy holds the other one after the first sync, both after the second, and the other was asked once

#### Scenario: The library does not wait for the editions
- **GIVEN** a server that lists an edition and does not answer it
- **WHEN** a screen asks for a sync, then an item is pinned
- **THEN** the sync ended with the library up to date, the pin was sent, and the sync that followed cancelled the request of the edition, then asked it again

#### Scenario: A failed library still brings the edition
- **GIVEN** a server whose `GET /api/sync` answers `500` and which lists an edition
- **WHEN** the app syncs
- **THEN** the state is failed and the copy holds the edition

#### Scenario: A server without editions changes nothing
- **GIVEN** a server older than the app, which answers `404` to the list
- **WHEN** the app syncs
- **THEN** the state is up to date, the copy holds no edition and no error is shown

#### Scenario: An answer that is not an edition is not stored
- **GIVEN** a server that lists an edition and answers it without its sections, or with an event, an article or a sentence that is not one
- **WHEN** the app syncs
- **THEN** the copy does not hold it, and the state is up to date

#### Scenario: Going to the background stops the editions
- **GIVEN** a sync whose library is up to date and whose edition has not been answered
- **WHEN** the app goes to the background
- **THEN** that request is cancelled and the state stays up to date

### Requirement: An edition leaves the iPhone after its seven days
When the copy is opened, and at each sync, the editions older than the six days before today, in Paris, SHALL be deleted from it, with or without network. The app SHALL never show one (RG-124).

#### Scenario: An old copy loses its editions without network
- **GIVEN** a copy that holds the editions of 10 to 16 December, and a server that does not answer
- **WHEN** the app is opened on 20 December, then on 24 December
- **THEN** the copy holds those of 14 to 16 December, then none, and no file of the copy opened again gives a title of the others

### Requirement: The editions follow the life of the copy
A copy of the former version SHALL be migrated with its rows and its token kept. A full resync of the library SHALL keep the editions, and a copy opened for another server or token SHALL lose them (RG-90, RG-98).

#### Scenario: A copy of the former version gains the editions
- **GIVEN** a copy of schema version 2 with an item and its sync token, and another one whose full resync was interrupted after a page
- **WHEN** the app opens each, then syncs
- **THEN** both kept their item when opened, the first synced from its token, the resync of the second went on from its cursor, and each holds the edition listed

#### Scenario: A full resync keeps the editions
- **GIVEN** a copy that holds an edition, and a server that refuses its token with `410`
- **WHEN** the app syncs
- **THEN** the edition was readable all along, and was not asked again

#### Scenario: Another token empties the editions
- **GIVEN** a copy that holds an edition
- **WHEN** it is opened with another token
- **THEN** it holds no edition

### Requirement: The editions of an older copy are asked again
A copy of the former version SHALL be migrated with its library, its sync token and its editions kept, and the next sync SHALL ask each edition again, for what each article says of the AI. An edition answered without it, by a server older than the app, SHALL still be shown (RG-97, RG-122, RG-124).

#### Scenario: A copy of the former version gets its editions again
- **GIVEN** a copy of schema version 3 with an item, its sync token and an edition read
- **WHEN** the app opens it without network, then syncs
- **THEN** the item and the edition were shown without network, the sync went on from its token, and the edition is held again, still read, with the marks of its articles

### Requirement: The copy holds the followed events and their threads
After each refresh of the editions, the app SHALL ask the list of the follows, then the thread of each follow that the copy does not hold or whose number of steps changed, and show each as soon as it is stored. A follow the list does not hold SHALL leave the copy. A server that answers `404` to the list SHALL change nothing (RG-97, RG-128).

#### Scenario: A first refresh brings the follows
- **GIVEN** an empty copy, and a server with two follows
- **WHEN** the app syncs
- **THEN** it asked the list once and each thread once, and the copy holds both

#### Scenario: A thread is asked again only when it grew
- **GIVEN** a copy that holds two follows of 3 and 1 steps, and a server that lists them with 4 and 1 steps, the second now stopped
- **WHEN** the app syncs
- **THEN** only the thread of the first was asked, and the copy shows the second stopped

#### Scenario: A follow no longer listed leaves the copy
- **GIVEN** a copy that holds two follows, and a server that lists the second only
- **WHEN** the app syncs
- **THEN** the copy holds the second only

#### Scenario: A server without follows changes nothing
- **GIVEN** a copy without follows, and a server that answers `404` to their list
- **WHEN** the app syncs
- **THEN** the state is up to date, the copy holds no follow and no error is shown

### Requirement: The follows never prevent the library from syncing
The library and the replay of the writes SHALL not wait for the follows. A list or a thread that cannot be read SHALL leave the copy as it was and the state of the sync unchanged, and be asked again after the next sync; a thread that cannot be read SHALL not prevent the others from being asked (RG-97).

#### Scenario: A failure of the follows keeps the sync up to date
- **GIVEN** a copy with a follow, and a server whose sync answers an item, whose list of follows answers `500`
- **WHEN** the app syncs
- **THEN** the item is in the copy, the state is up to date, and the follow is still there

#### Scenario: A thread the server cannot give does not hold back the others
- **GIVEN** a server that lists two follows, and answers the first thread by `500`, then by JSON that is not a follow
- **WHEN** the app syncs twice
- **THEN** the second follow is held after the first sync, and the first was asked at each

### Requirement: The follows follow the life of the copy
A copy of the former version SHALL be migrated with its rows, its token and its editions kept, and gain the follows at the next sync. A full resync of the library SHALL keep the follows, and a copy opened for another server or token SHALL lose them (RG-90, RG-92, RG-98).

#### Scenario: A copy of the former version gains the follows
- **GIVEN** a copy of schema version 5 with an item, its sync token and an edition
- **WHEN** the app opens it without network, then the server answers with a follow
- **THEN** the item and the edition were shown without network, the sync went on from its token, the edition was not asked again, and the copy holds the follow

#### Scenario: A full resync keeps the follows
- **GIVEN** a copy that holds a follow, and a server that refuses its token with `410`
- **WHEN** the app syncs everything again
- **THEN** the follow was readable all along

#### Scenario: Another token empties the follows
- **GIVEN** a copy that holds a follow
- **WHEN** it is opened with another token
- **THEN** it holds no follow

### Requirement: The copy holds the state of the events of each edition
Each refresh of the editions SHALL store, for every edition held, the state of its events as the list answers it, without asking the edition again, and show it with the marks still in the queue. An edition held SHALL be shown with no event read nor dismissed until its state is known (RG-97, RG-123, RG-133).

#### Scenario: A dismissal made on the other iPhone arrives with the list
- **GIVEN** a copy that holds the edition of the day, and a server whose list gives its second event dismissed
- **WHEN** the app syncs
- **THEN** the copy gives that event dismissed and read, and the edition was not asked again

#### Scenario: A mark waiting is shown over the list
- **GIVEN** an event marked unread without network, and a server whose list gives it read
- **WHEN** a refresh ends before the mark is sent
- **THEN** the event is shown unread

### Requirement: The copy holds the swipe setting
After each sync the server answered, but for a refused token, the app SHALL ask the swipe setting and store it; a failure SHALL keep the one held, and change nothing of the sync. Without any setting held, the defaults SHALL be used. A copy opened for another server or token SHALL lose it; a full resync SHALL keep it (RG-90, RG-134).

#### Scenario: The setting chosen on the other iPhone arrives
- **GIVEN** a copy with the defaults, and a server whose setting is `{"right":"keep","left":"none"}`
- **WHEN** the app syncs
- **THEN** the copy holds `{"right":"keep","left":"none"}`

#### Scenario: Without network the last setting is kept
- **GIVEN** a copy that holds `{"right":"follow","left":"dismiss"}`, and a server that does not answer
- **WHEN** the app is opened again
- **THEN** the setting is still `{"right":"follow","left":"dismiss"}`

#### Scenario: Another token loses the setting
- **GIVEN** a copy that holds `{"right":"follow","left":"none"}`
- **WHEN** it is opened with another token
- **THEN** the setting is the defaults

### Requirement: The editions of an older copy are asked again for their identifiers
A copy of the former version SHALL be migrated with its library, its sync token, its editions and their read marks kept, and the next refresh SHALL ask each edition again, for the identifiers of its events. Until then, its events SHALL open, without read, unread nor dismissal offered (RG-97, RG-122, RG-124).

#### Scenario: A copy of the former version gets its editions again
- **GIVEN** a copy of schema version 6 with an item, its sync token and an edition read
- **WHEN** the app opens it without network, then syncs
- **THEN** the item and the edition were shown without network, the sync went on from its token, and the edition is held again, still read, with an identifier for each event

### Requirement: The copy holds the swipe setting of « À lire »
After each sync the server answered, but for a refused token, the app SHALL ask the swipe setting of « À lire » and store it, after the setting of the edition; a failure of either SHALL keep the one held and not keep the other from being asked, and change nothing of the sync. Without any setting held, the defaults SHALL be used (`read` on the right, `pin` on the left). A read that started before Réglages kept a change SHALL not store over it. A copy opened for another server or token SHALL lose it; a full resync SHALL keep it (RG-90, RG-97, RG-137).

#### Scenario: The setting of « À lire » chosen on the other iPhone arrives
- **GIVEN** a copy with the defaults, and a server whose setting of « À lire » is `{"right":"annotate","left":"none"}`
- **WHEN** the app syncs
- **THEN** the copy holds `{"right":"annotate","left":"none"}` for « À lire », and the setting of the edition is unchanged

#### Scenario: Without network the last setting of « À lire » is kept
- **GIVEN** a copy that holds `{"right":"pin","left":"read"}` for « À lire », and a server that does not answer
- **WHEN** the app is opened again
- **THEN** the setting of « À lire » is still `{"right":"pin","left":"read"}`

#### Scenario: A failure of the setting of the edition does not keep the other from arriving
- **GIVEN** a copy with the defaults, and a server that answers `500` to the setting of the edition and `{"right":"correct","left":"pin"}` to the setting of « À lire »
- **WHEN** the app syncs
- **THEN** the copy holds `{"right":"correct","left":"pin"}` for « À lire », and the defaults for the edition

#### Scenario: A server without the setting of « À lire » leaves the defaults
- **GIVEN** a copy with the defaults, and a server that answers `404` to `/api/item-gestures`
- **WHEN** the app syncs
- **THEN** the sync succeeded, and the setting of « À lire » is still the defaults

#### Scenario: A read older than a change of « À lire » does not overwrite it
- **GIVEN** a sync whose read of the setting of « À lire » waits, the server holding `{"right":"read","left":"pin"}`
- **WHEN** Réglages keeps `{"right":"none","left":"pin"}` from the server, then the read answers
- **THEN** the copy holds `{"right":"none","left":"pin"}`

#### Scenario: Another token loses the setting of « À lire »
- **GIVEN** a copy that holds `{"right":"annotate","left":"none"}` for « À lire »
- **WHEN** it is opened with another token
- **THEN** the setting of « À lire » is the defaults

### Requirement: An older copy keeps the swipe setting of the edition it holds
A copy of the former version SHALL be migrated with the swipe setting of the edition it holds, its library and its sync token kept; it SHALL hold no setting of « À lire » until the next sync brings one (RG-97, RG-134, RG-137).

#### Scenario: A copy of the former version keeps its setting of the edition
- **GIVEN** a copy of schema version 7 that holds `{"right":"follow","left":"dismiss"}` for the edition, with an item and its sync token
- **WHEN** the app opens it without network
- **THEN** the setting of the edition is still `{"right":"follow","left":"dismiss"}`, the setting of « À lire » is the defaults, and the item is shown

### Requirement: The copy holds the proposals of less room
Each refresh of the editions SHALL store the proposals of less room as the list answers them, replacing those held; a failure SHALL keep those held. A proposal answered by the server SHALL leave the copy at once. A copy opened for another server or token SHALL lose them; a full resync SHALL keep them (RG-90, RG-141).

#### Scenario: A proposal arrives with the list
- **GIVEN** a copy without proposal, and a server whose list proposes « Java et JVM »
- **WHEN** the app syncs
- **THEN** the copy holds that proposal

#### Scenario: A proposal declined on the other iPhone leaves
- **GIVEN** a copy that holds a proposal, and a server whose list no longer holds it
- **WHEN** the app syncs
- **THEN** the copy holds no proposal

#### Scenario: Without network the proposals are kept
- **GIVEN** a copy that holds a proposal, and a server that does not answer
- **WHEN** the app is opened again
- **THEN** the copy still holds it

#### Scenario: Another token loses the proposals
- **GIVEN** a copy that holds a proposal
- **WHEN** it is opened with another token
- **THEN** the copy holds no proposal

### Requirement: The copy holds the close events with their edition
An edition held SHALL keep its close events as the server answered them, readable offline, and an edition answered without them SHALL be read with none (RG-124, RG-140).

#### Scenario: Close events are read offline
- **GIVEN** a copy that holds an edition with a close event, and a server that does not answer
- **WHEN** Aujourd'hui is shown
- **THEN** the line of that close event is shown, with its articles

#### Scenario: An edition of a former server has no close event
- **GIVEN** a server of the former version, whose editions have no close events
- **WHEN** the app syncs and shows its edition
- **THEN** the edition is shown, without any close line

### Requirement: A copy filled by an older app gains the covers it received
A copy filled by an app older than the covers SHALL give its lists the covers of the items it holds, as soon as the app of today opens it, without the network: the server never brings those items again. The copy SHALL keep its rows, its sync token and a full sync left interrupted (RG-97, RG-147).

#### Scenario: The lists of an older copy show the covers it received
- **GIVEN** two copies filled by an app older than the covers: one synced, with its token, holding an item answered with a cover, one with `cover` null and one without the member; the other cut after the first page of its first full sync, which held an item with a cover
- **WHEN** the app of today opens each, and the second one syncs
- **THEN** the lists of the first show that cover alone, before any sync, and its token is kept
- **AND** the second one resumes at its cursor, and its lists show the cover of its first page

### Requirement: A copy made before the other categories gets them without a full sync
A copy of an older version SHALL be migrated with the other categories its stored items already carry, none for the others, keeping its rows, its token and an interrupted full sync (RG-50, RG-97).

#### Scenario: A copy of version 10 is migrated with the other categories it received
- **GIVEN** a copy of version 10 with token T1, holding an item answered by a newer server with IA and Infra as another category, and an item answered by an older server without the member
- **WHEN** the copy is opened, then the app syncs with a server that answers no row
- **THEN** the sync sent T1, Infra lists and counts the first item, and the second has no other category

#### Scenario: A full sync interrupted under version 10 keeps the other categories
- **GIVEN** a copy of version 10 with a full sync interrupted after a page holding an item in IA, and in Infra as another category
- **WHEN** the copy is opened, then the full sync ends
- **THEN** Infra lists the item

### Requirement: The copy holds the cards passed of a review
The copy SHALL hold the cards passed of a review not completed, one row each, in the order they were passed: the key of the card, the date of the analysis the card of an item showed, and the date of the last review completed then. They are this iPhone's alone: they MUST NOT be sent, and no sync brings nor changes them. A full resync SHALL keep them; a copy opened for another server or token SHALL lose them, and so SHALL a copy recreated. A copy of the former version SHALL be migrated with its rows and its token kept (RG-90, RG-92, RG-98, RG-148).

#### Scenario: A full sync keeps the cards passed
- **GIVEN** a copy that holds two cards passed, and a server that asks for a full sync
- **WHEN** the app syncs
- **THEN** the items are those of the server, and the copy still holds the two cards, in the same order

#### Scenario: Another token loses the cards passed
- **GIVEN** a copy that holds the card of a proposed category, passed in a first review
- **WHEN** it is opened with another token, whose first review answers a proposed category with the same identifier
- **THEN** no card is passed

#### Scenario: A copy of version 11 is migrated without a full sync
- **GIVEN** a copy of version 11 holding an item, with token T1
- **WHEN** it is opened, then the app syncs
- **THEN** it still holds the item, keeps the cards passed from then on, and the sync sent T1

### Requirement: The copy searches the supplement
A search of the copy SHALL find an item by a word of its supplement, as the server does, and SHALL follow each change of it. A copy of the former version SHALL be migrated with its rows and its token, the supplements it already holds being searched at once (RG-95, RG-97, RG-143).

#### Scenario: A word that only the web gave finds the item offline
- **GIVEN** a copy that holds an item whose supplement alone holds `zanzibar`
- **WHEN** the copy is searched for `zanzibar`
- **THEN** the item is found

#### Scenario: A supplement removed is no longer found
- **GIVEN** the same copy
- **WHEN** a sync answers the item without supplement, and the copy is searched for `zanzibar`
- **THEN** no item is found

#### Scenario: A supplement stored by the former app is searched after its update
- **GIVEN** a copy of the former schema version with its token, that holds an item synced with a supplement that alone holds `zanzibar`
- **WHEN** the copy is opened without network and searched for `zanzibar`
- **THEN** the item is found, and the next sync goes on from the token

#### Scenario: An item of an older server is searched as before
- **GIVEN** a copy that holds an item without the `web_supplement` member, whose fiche holds `sourdough`
- **WHEN** the copy is searched for `sourdough`
- **THEN** the item is found

### Requirement: The copy holds and searches the requests of a note
The copy SHALL keep the `requests` of an item as the sync gives them, and a search of the copy SHALL find an item by a word of the sentences found for a request, as the server does. An item without the member, of an older server or an older app, SHALL be read as one without request, and no copy SHALL be emptied nor synced again for it (RG-95, RG-97, RG-158).

#### Scenario: A word that only a requested search gave finds the item offline
- **GIVEN** a copy that holds an item whose requested search alone holds `zanzibar`
- **WHEN** the copy is searched for `zanzibar`, then once a sync answered the item without this answer
- **THEN** the item is found, then nothing is

#### Scenario: An item of an older server has no request
- **GIVEN** a copy that holds an item without the `requests` member
- **WHEN** its fiche is opened
- **THEN** the fiche is shown whole, without « Cherché à ta demande » nor « Comparé à ta demande »

### Requirement: The copy searches the version of the user
A search of the copy SHALL find what the server finds in the passages of the user, the writes that wait included. A copy of the former version SHALL be migrated with its rows and its token, the passages it already holds being searched at once (RG-95, RG-97, RG-164).

#### Scenario: A passage written offline is found offline
- **GIVEN** a copy without network
- **WHEN** a passage that alone held `zanzibar` is changed to one that alone holds `paprika`
- **THEN** a search for `paprika` finds the item, and one for `zanzibar` does not

#### Scenario: Passages stored by the former app are searched after its update
- **GIVEN** a copy of the former schema version with its token, that holds an item synced with an annotation that alone holds `zanzibar`
- **WHEN** the copy is opened without network and searched for `zanzibar`
- **THEN** the item is found, and the next sync goes on from the token

#### Scenario: An item of an older server has no passage
- **GIVEN** a copy that holds an item without the `passages` member
- **WHEN** its fiche is opened
- **THEN** it is shown as Hippo wrote it

### Requirement: The server and the app lay the passages in the same way
For the same fiche and the same records, the server and the app SHALL give the same fiche and the same lines under « Noté par toi », proved on the same cases (RG-164, RG-165, ADR-0062).

#### Scenario: The shared cases give the same answer
- **GIVEN** the shared cases: each kind of record on a list, a text and an ingredient; a passage moved by a second pass, rewritten by it, or of a former analysis; two versions of one passage; two additions after the same one; an annotation on a removed passage; a text of which nothing is left; an unknown passage and an unknown format
- **WHEN** the server and the app each lay the records
- **THEN** both give the fiche and the lines each case expects
