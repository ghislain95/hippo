# item-capture Specification

## Purpose
Lets the user capture an item through `POST /api/items` and get an immediate confirmation: what a capture must contain, how a replayed capture is recognised, and what a freshly captured item looks like before extraction and analysis.

## Requirements

### Requirement: A link capture creates a queued item
`POST /api/items` with a JSON body holding a valid `url` SHALL create a `link` item owned by the authenticated user and answer `201` with the full item: `kind` `link`, `status` `queued`, `read_status` `to_read`, `url` as captured, no content type, no category, no tags, no fiche, no extraction or analysis date. No extraction and no analysis SHALL run before the answer (RG-01, RG-90).

#### Scenario: Capture a link
- **GIVEN** an authenticated user
- **WHEN** they send `POST /api/items` with `{"url": "https://example.com/article"}`
- **THEN** the answer is `201` with an item whose `kind` is `link`, `status` is `queued`, `read_status` is `to_read`, `url` is `https://example.com/article`, `content_type`, `category_id`, `extracted_at` and `analyzed_at` are null, `tag_ids` is empty and no `fiche` is present

#### Scenario: Each capture gets its own identifier
- **GIVEN** an authenticated user
- **WHEN** they capture two links in a row
- **THEN** both answers are `201` with two different ULID `id` values

### Requirement: The provisional title of a link is its host name
Until extraction has run, the `title` of a link item SHALL be the host name of its URL, in lower case and without port (RG-26), unless the link is the address of a post of Reddit. The title of such a post SHALL be the short title its address holds, with spaces for underscores and a capital first letter, else « Publication dans r/<community> », or « Publication de u/<name> » for a post of a profile, or « Publication Reddit » when the address says neither (RG-154).

#### Scenario: Title of a freshly captured link
- **WHEN** the user captures `https://Blog.Example.com:8443/posts/1?x=1`
- **THEN** the item's `title` is `blog.example.com`

#### Scenario: Title of a post of Reddit
- **WHEN** the user captures `https://www.reddit.com/r/example/comments/abc123/tuning_sqlite_on_a_small_nas/?utm_source=share`
- **THEN** the item's `title` is `Tuning sqlite on a small nas`

#### Scenario: Title of a post of Reddit without a short title
- **WHEN** the user captures `https://www.reddit.com/r/example/s/AbCdEf1234`, `https://www.reddit.com/r/example/comments/abc123/`, `https://www.reddit.com/u/example/s/AbCdEf1234` and `https://redd.it/abc123`
- **THEN** the `title` of the first two items is `Publication dans r/example`, the one of the third `Publication de u/example`, and the one of the fourth `Publication Reddit`

#### Scenario: Another page of Reddit
- **WHEN** the user captures `https://www.reddit.com/r/example/`
- **THEN** the item's `title` is `www.reddit.com`

### Requirement: The capture note, privacy and source are recorded
A link capture SHALL store its `user_note` as the capture note, its `is_private` flag (`false` when absent) and its `source` (`share` when absent, otherwise `share`, `manual`, or `rss` for an article kept from an edition). The source `rss` SHALL be refused for a note and for an image (RG-03, RG-10, RG-125).

#### Scenario: Capture with a note, private, from the app
- **WHEN** the user captures `{"url": "https://example.com/a", "user_note": "for the trip", "is_private": true, "source": "manual"}`
- **THEN** the answer is `201` with `user_note` `for the trip`, `is_private` true and `source` `manual`

#### Scenario: Defaults of a bare capture
- **WHEN** the user captures `{"url": "https://example.com/a"}`
- **THEN** the item has `user_note` null, `is_private` false and `source` `share`

#### Scenario: Unknown source is refused
- **WHEN** the user captures `{"url": "https://example.com/a", "source": "feed"}`
- **THEN** the answer is `400` with a problem of type `about:blank` and no item is created

#### Scenario: A note does not come from an edition
- **WHEN** the user captures `{"note": "milk", "source": "rss"}`
- **THEN** the answer is `400` with a problem of type `about:blank` and no item is created

### Requirement: Surrounding whitespace is removed from a capture
Before any check, leading and trailing whitespace (spaces, tabs, line breaks) SHALL be removed from `url`, `note` and `user_note`, inner whitespace kept; a `user_note` that is empty after this SHALL be treated as absent. The stored `url` and note text are the trimmed ones (RG-09).

#### Scenario: Link shared with a trailing line break
- **WHEN** the user captures `{"url": "  https://example.com/a\n"}`
- **THEN** the answer is `201` with `url` `https://example.com/a`

#### Scenario: Blank capture note
- **WHEN** the user captures `{"url": "https://example.com/a", "user_note": "  \n "}`
- **THEN** the answer is `201` with `user_note` null

### Requirement: A capture must be a valid link or a note
A capture SHALL be refused with `400` and nothing stored when it holds neither a `url` nor a `note` (`urn:hippo:problem:empty-capture`), and when its `url`, once trimmed, is not an absolute `http` or `https` URL with a non-empty host (`urn:hippo:problem:invalid-url`). The scheme is matched in any case. The stored `url` is the trimmed string as sent (RG-02, RG-09).

#### Scenario: Empty capture
- **WHEN** the user sends `POST /api/items` with `{}`
- **THEN** the answer is `400` with type `urn:hippo:problem:empty-capture`

#### Scenario: JSON null body
- **WHEN** the user sends `POST /api/items` with `Content-Type: application/json` and the body `null`
- **THEN** the answer is `400` with type `urn:hippo:problem:empty-capture`

#### Scenario: Blank URL alone
- **WHEN** the user sends `{"url": "   "}`
- **THEN** the answer is `400` with type `urn:hippo:problem:invalid-url`

#### Scenario: URL with another scheme
- **WHEN** the user captures `{"url": "ftp://example.com/file"}`, `{"url": "javascript:alert(1)"}`, `{"url": "data:text/html,hi"}` or `{"url": "mailto:someone@example.com"}`
- **THEN** each answer is `400` with type `urn:hippo:problem:invalid-url`

#### Scenario: URL without a host
- **WHEN** the user captures `{"url": "example.com/article"}`, `{"url": "https://"}`, `{"url": "https:example.com"}` or `{"url": "https://:443/a"}`
- **THEN** each answer is `400` with type `urn:hippo:problem:invalid-url`

#### Scenario: Upper-case scheme is accepted as sent
- **WHEN** the user captures `{"url": "HTTPS://Example.com/A"}`
- **THEN** the answer is `201` with `url` `HTTPS://Example.com/A` and `title` `example.com`

#### Scenario: A refused capture stores nothing
- **GIVEN** a capture refused with `invalid-url` that carried a `client_id`
- **WHEN** the user then sends a valid link capture with the same `client_id`
- **THEN** the answer is `201`: the refused capture left no item behind

### Requirement: An ambiguous capture is refused
A capture holding both a `url` and a `note`, or both a `note` and a `user_note`, SHALL be refused with `400` and type `urn:hippo:problem:ambiguous-capture`, before the URL is checked, and nothing SHALL be stored. A field counts as held when it is present and not null; a `user_note` blank after trimming does not count (RG-07, RG-09).

#### Scenario: URL and note together
- **WHEN** the user sends `{"url": "https://example.com/a", "note": "buy milk"}`
- **THEN** the answer is `400` with type `urn:hippo:problem:ambiguous-capture`

#### Scenario: Note and capture note together
- **WHEN** the user sends `{"note": "buy milk", "user_note": "today"}`
- **THEN** the answer is `400` with type `urn:hippo:problem:ambiguous-capture`

#### Scenario: Ambiguity wins over an invalid URL
- **WHEN** the user sends `{"url": "not a url", "note": "buy milk"}` or `{"url": "", "note": "buy milk"}`
- **THEN** each answer is `400` with type `urn:hippo:problem:ambiguous-capture`

#### Scenario: A blank capture note does not make a note ambiguous
- **WHEN** the user sends `{"note": "buy milk", "user_note": "   "}`
- **THEN** the answer is `201` with a `note` item whose `user_note` is `buy milk`

#### Scenario: Ambiguity wins over an empty note
- **WHEN** the user sends `{"note": "   ", "user_note": "today"}`
- **THEN** the answer is `400` with type `urn:hippo:problem:ambiguous-capture`

### Requirement: A replayed capture returns the existing item
A valid capture carrying a `client_id` that the same user already used, for a capture that created an item or for one merged into an existing item, SHALL create nothing, change nothing and answer `200` with that item in its current state, whatever the rest of the body, as long as that item is not deleted. A `client_id` used by another user SHALL have no effect. A `client_id` that is not a ULID SHALL be refused with `400` type `about:blank` (RG-08, RG-90).

#### Scenario: Replay of the same capture
- **GIVEN** the user captured `{"url": "https://example.com/a", "client_id": "01JB8Z6Q4M1X2Y3Z4A5B6C7D8E"}` and got `201`
- **WHEN** they send exactly the same capture again
- **THEN** the answer is `200` with the same item `id`, and the item is unchanged

#### Scenario: Replay with a different body
- **GIVEN** the user captured `https://example.com/a` with `client_id` `01JB8Z6Q4M1X2Y3Z4A5B6C7D8E`
- **WHEN** they send `{"url": "https://example.com/b", "user_note": "other", "client_id": "01JB8Z6Q4M1X2Y3Z4A5B6C7D8E"}`
- **THEN** the answer is `200` with the first item, whose `url` is still `https://example.com/a` and `user_note` still null

#### Scenario: Concurrent replays create one item
- **WHEN** the user sends the same capture with the same `client_id` several times at once
- **THEN** exactly one answer is `201`, the others are `200`, and all carry the same item `id`

#### Scenario: Same client_id from another user
- **GIVEN** user A captured a link with `client_id` `01JB8Z6Q4M1X2Y3Z4A5B6C7D8E`
- **WHEN** user B captures a link with the same `client_id`
- **THEN** user B gets `201` with a new item of their own, and user A's item is not returned

#### Scenario: Captures without client_id are never replays
- **WHEN** the user captures two different URLs without `client_id`
- **THEN** both answers are `201` with different `id` values

#### Scenario: Malformed client_id
- **WHEN** the user captures `{"url": "https://example.com/a", "client_id": "not-a-ulid"}` or `{"url": "https://example.com/a", "client_id": ""}`
- **THEN** each answer is `400` with type `about:blank` and no item is created

#### Scenario: Replay of a duplicate capture appends its note once
- **GIVEN** an item for `https://example.com/a` without note, and a capture `{"url": "https://example.com/a?utm_source=x", "user_note": "to test", "client_id": "01JB8Z6Q4M1X2Y3Z4A5B6C7D8F"}` answered `200`
- **WHEN** the user sends that capture again
- **THEN** the answer is `200` with the same item and `user_note` is still `to test`, once

### Requirement: The capture body follows the contract strictly
A JSON capture body SHALL be refused with `400` type `about:blank`, before any business check and with nothing stored, when it holds a member the contract does not declare, a `source` other than `share` or `manual`, or data after the JSON value (RG-12, ADR-0017).

#### Scenario: Misspelt member
- **WHEN** the user captures `{"url": "https://example.com/a", "isPrivate": true}`
- **THEN** the answer is `400` with type `about:blank` and no item is created

#### Scenario: Data after the body
- **WHEN** the user sends `{"url": "https://example.com/a"} {"url": "https://example.com/b"}`
- **THEN** the answer is `400` with type `about:blank`

#### Scenario: Empty body
- **WHEN** the user sends `POST /api/items` with `Content-Type: application/json` and no body
- **THEN** the answer is `400` with type `about:blank`

### Requirement: The answer is a complete item
The `201` and `200` answers SHALL be valid against the `Item` schema of the contract: every required member present, arrays empty rather than null, dates in ISO 8601 UTC, and a replay SHALL return exactly what the first answer returned when the item has not changed since (RG-08).

#### Scenario: The answer matches the contract
- **WHEN** the user captures a link
- **THEN** the `201` body validates against the `Item` schema, with `tag_ids`, `assets` and `user_edited` empty arrays

#### Scenario: A replay returns the same body
- **GIVEN** a link captured with a `client_id`
- **WHEN** the user replays it
- **THEN** the `200` body equals the `201` body

### Requirement: Capture requires the token and keeps the content out of the logs
`POST /api/items` SHALL answer `401` without a valid bearer token and store nothing, and the request log SHALL contain neither the captured URL nor the capture note (RG-90, ADR-0016).

#### Scenario: Capture without token
- **WHEN** a client sends a valid link capture without `Authorization` header
- **THEN** the answer is `401` and a later authenticated replay of the same `client_id` answers `201`

#### Scenario: The captured URL is not logged
- **WHEN** the user captures `{"url": "https://secret.example.com/path", "user_note": "private thought"}`, replays it, and sends `{"url": "https://secret.example.com/%zz", "user_note": "private thought"}`
- **THEN** none of the log lines of these three requests (`201`, `200`, `400 invalid-url`) contains `secret.example.com` nor `private thought`

### Requirement: Links are normalised for deduplication
Every link capture SHALL compute a normalised URL from the trimmed URL as a string: scheme and host in lower case (user info and port kept), fragment removed, empty query pairs and every pair whose name is `fbclid`, `gclid`, `igsh`, `si` or `ref` or starts with `utm_` removed (names compared in lower case), one trailing `/` of the path removed (the root included), remaining pairs sorted by name with values of a same name kept in order, no `?` left on an empty query, percent-encoding untouched. The address of an Instagram reel or post, as item-extraction recognises it, SHALL lose its whole query. The item's `url` SHALL stay as sent (RG-05, RG-104).

#### Scenario: Tracking parameters do not make a new item
- **GIVEN** an item for `https://example.com/article?id=3`
- **WHEN** the user captures `https://example.com/article?utm_source=x&id=3&fbclid=abc&UTM_Medium=y`
- **THEN** the answer is `200` with the existing item, whose `url` is still `https://example.com/article?id=3`

#### Scenario: Fragment, trailing slash and host case
- **GIVEN** an item for `https://example.com/docs/page`
- **WHEN** the user captures `HTTPS://Example.COM/docs/page/#section-2`
- **THEN** the answer is `200` with the existing item

#### Scenario: Root, empty query and repeated parameters
- **GIVEN** items for `https://example.com` and `https://example.com/list?tag=b&tag=a&x=1`
- **WHEN** the user captures `https://example.com/?` and `https://example.com/list/?x=1&&tag=b&ref=home&tag=a`
- **THEN** both answers are `200` with the existing items

#### Scenario: Parameter order does not matter
- **GIVEN** an item for `https://example.com/search?b=2&a=1`
- **WHEN** the user captures `https://example.com/search?a=1&b=2`
- **THEN** the answer is `200` with the existing item

#### Scenario: Other differences make another item
- **WHEN** the user captures `https://example.com/a`, then `http://example.com/a`, `https://www.example.com/a`, `https://example.com:443/a`, `https://example.com/A` and `https://example.com/a?id=4`
- **THEN** every answer is `201` with a new item

#### Scenario: Duplicates are per user
- **GIVEN** user A has an item for `https://example.com/a`
- **WHEN** user B captures `https://example.com/a`
- **THEN** user B gets `201` with a new item of their own

#### Scenario: The same reel shared twice is one item
- **GIVEN** an item captured as `https://www.instagram.com/reel/AAAAAAAAAA1/?abcd=x1`
- **WHEN** the user captures `https://www.instagram.com/reel/AAAAAAAAAA1/?wxyz=y2&n=3`
- **THEN** the answer is `200` with the existing item, whose `url` is still `https://www.instagram.com/reel/AAAAAAAAAA1/?abcd=x1`

#### Scenario: Other Instagram addresses keep their query
- **GIVEN** an item for `https://www.instagram.com/share/reel/BBBBBBBBB2?abcd=x1`
- **WHEN** the user captures `https://www.instagram.com/share/reel/BBBBBBBBB2?abcd=x2`
- **THEN** the answer is `201` with a new item

#### Scenario: A reel saved under its former normalised URL
- **GIVEN** an item stored before this rule, whose normalised URL is `https://www.instagram.com/reel/AAAAAAAAAA1?abcd=x1`
- **WHEN** the user captures `https://www.instagram.com/reel/AAAAAAAAAA1/?abcd=x1`
- **THEN** the answer is `201` with a new item, and the former item is unchanged

### Requirement: A duplicate link returns the existing item
A link capture whose normalised URL matches an item of the same user SHALL create no item and answer `200` with the existing item in its current state; its `url`, `source`, title and processing status SHALL stay as they are (RG-04, RG-90).

#### Scenario: Duplicate without note
- **GIVEN** an item for `https://example.com/a` captured from the share sheet
- **WHEN** the user captures `{"url": "https://example.com/a/", "source": "manual"}`
- **THEN** the answer is `200` with the existing item, `source` still `share`, and its body equals the item as it was before the capture

#### Scenario: Concurrent captures of one link create one item
- **WHEN** the user captures `https://example.com/a` several times at once, each with its own `client_id`
- **THEN** exactly one answer is `201`, the others are `200`, all carry the same item `id`, and replaying any of these captures answers `200` with that item

### Requirement: The note of a duplicate is appended, dated
When a duplicate link capture carries a capture note, the note SHALL become the item's note if the item has none; otherwise it SHALL be appended after a blank line, prefixed by the day the server receives it in Paris time and ` — ` (`2026-10-27 — to test`), unless it is byte for byte equal to the first note or to the text of one dated entry, whatever its date (RG-04).

#### Scenario: First note of an item
- **GIVEN** an item for `https://example.com/a` without note
- **WHEN** the user captures `{"url": "https://example.com/a", "user_note": "to test"}`
- **THEN** the answer is `200` and the item's `user_note` is `to test`

#### Scenario: Further note is dated
- **GIVEN** an item for `https://example.com/a` whose note is `for the trip`
- **WHEN** the user captures `{"url": "https://example.com/a", "user_note": "  to test "}` on 27 October 2026 at 23:30 in Paris
- **THEN** the item's `user_note` is `for the trip` followed by a blank line and `2026-10-27 — to test`

#### Scenario: The day is the day in Paris
- **GIVEN** an item for `https://example.com/a` whose note is `for the trip`
- **WHEN** the user captures it again with `user_note` `to test` at 2026-10-27T23:30:00Z (00:30 on 28 October in Paris)
- **THEN** the appended entry starts with `2026-10-28 — `

#### Scenario: Same note is not repeated
- **GIVEN** an item whose note is `for the trip` followed by a blank line and `2026-10-27 — to test`
- **WHEN** the user captures the same link with `user_note` `to test`, then with `user_note` `for the trip`
- **THEN** both answers are `200` and the item's `user_note` is unchanged

#### Scenario: A note contained in another one is still appended
- **GIVEN** an item whose note is `buy milk and bread`
- **WHEN** the user captures the same link with `user_note` `buy milk`
- **THEN** the item's `user_note` is `buy milk and bread` followed by a blank line and a dated `buy milk` entry

#### Scenario: A note change is synchronised
- **GIVEN** an item whose `updated_at` is T
- **WHEN** a duplicate capture appends a note
- **THEN** the item's `updated_at` is later than T, and a duplicate capture without note leaves `updated_at` at its value

### Requirement: A duplicate can only make an item private
A duplicate link capture with `is_private` true SHALL make the existing item private and keep its fiche; when that item is an `extracted` item with a fiche (a queued reanalysis), it SHALL go back to `analyzed` with its fiche, `attempts` 0, no `last_error` and no cut-retry mark, as when Privé is checked by hand (item-editing). A duplicate capture without `is_private`, or with `is_private` false, SHALL never make a private item public (RG-15, RG-12, RG-14).

#### Scenario: Duplicate marked private
- **GIVEN** a public item for `https://example.com/a`
- **WHEN** the user captures `{"url": "https://example.com/a", "is_private": true}`
- **THEN** the answer is `200` with the existing item and `is_private` true

#### Scenario: A duplicate capture checked Privé cancels a queued reanalysis
- **GIVEN** an `analyzed` public item for `https://example.com/a`, queued again with « Relancer »
- **WHEN** the user captures `{"url": "https://example.com/a", "is_private": true}`
- **THEN** the answer is `200` with the existing item private, `analyzed`, its fiche and the same `analyzed_at`, and the nightly batch does not carry it

#### Scenario: Replaying an old private capture does not make the item private again
- **GIVEN** a public item for `https://example.com/a` that a duplicate capture with `is_private` true and `client_id` `01JB8Z6Q4M1X2Y3Z4A5B6C7D8G` made private, then made public again by the user
- **WHEN** that capture is replayed
- **THEN** the answer is `200` and the item's `is_private` is false

#### Scenario: Unmarked duplicate keeps an item private
- **GIVEN** a private item for `https://example.com/a`
- **WHEN** the user captures `{"url": "https://example.com/a", "is_private": false}`
- **THEN** the answer is `200` and the item's `is_private` is still true

### Requirement: The normalised URL is never logged
The request logs of a capture SHALL contain neither the URL as sent, nor its normalised form, nor any capture note, on the duplicate path as on the others (RG-90, ADR-0027).

#### Scenario: Duplicate capture logs no content
- **WHEN** the user captures `https://secret.example.com/a?utm_source=x` with `user_note` `private thought`, twice
- **THEN** no log line of these requests contains `secret.example.com` nor `private thought`

### Requirement: A note capture creates a queued note item
`POST /api/items` with a JSON body holding a non-empty `note` SHALL create a `note` item owned by the authenticated user and answer `201`: `kind` `note`, `status` `queued`, `read_status` `to_read`, `url` null, the trimmed text as `user_note`, `is_private` and `source` as for a link. A note SHALL never be a duplicate (RG-01, RG-02, RG-04, RG-90).

#### Scenario: Capture a note
- **WHEN** the user sends `{"note": "Buy the 10 mm socket\nfor the bike", "is_private": true, "source": "manual"}`
- **THEN** the answer is `201` with an item whose `kind` is `note`, `status` `queued`, `read_status` `to_read`, `url` null, `user_note` `Buy the 10 mm socket\nfor the bike`, `is_private` true and `source` `manual`

#### Scenario: Same text twice makes two notes
- **WHEN** the user sends `{"note": "call the plumber"}` twice without `client_id`
- **THEN** both answers are `201` with different `id` values

#### Scenario: Replayed note capture
- **GIVEN** the user captured `{"note": "call the plumber", "client_id": "01JB8Z6Q4M1X2Y3Z4A5B6C7D8H"}` and got `201`
- **WHEN** they send the same capture again
- **THEN** the answer is `200` with the same item

#### Scenario: The answer matches the contract for a note
- **WHEN** the user captures a note
- **THEN** the `201` body validates against the `Item` schema of the contract

### Requirement: The text of a note is trimmed and must not be empty
The `note` text SHALL be stored without its surrounding whitespace (spaces, tabs, line breaks), inner whitespace kept; a `note` empty after trimming SHALL be refused with `400` type `urn:hippo:problem:empty-note` and nothing stored (RG-02, RG-09).

#### Scenario: Note with surrounding whitespace
- **WHEN** the user sends `{"note": "\n  first line\n\n  second line  \n"}`
- **THEN** the answer is `201` with `user_note` `first line\n\n  second line`

#### Scenario: Blank note
- **WHEN** the user sends `{"note": ""}` or `{"note": " \n\t "}`
- **THEN** each answer is `400` with type `urn:hippo:problem:empty-note` and no item is created

### Requirement: The provisional title of a note is its first line
Until analysis, the `title` of a note item SHALL be its first non-empty line, trimmed, cut after 80 characters (Unicode code points) and followed by `…` when it was longer (RG-26).

#### Scenario: Short first line
- **WHEN** the user captures `{"note": "Shopping\n- eggs\n- milk"}`
- **THEN** the item's `title` is `Shopping`

#### Scenario: Long first line
- **WHEN** the user captures a note whose first line is 100 characters long
- **THEN** the item's `title` is the first 80 characters of that line followed by `…`

#### Scenario: Exactly 80 characters
- **WHEN** the user captures a note whose single line is 80 characters long, accents included
- **THEN** the item's `title` is that line, without `…`

#### Scenario: Leading blank lines
- **WHEN** the user captures `{"note": "   \n\n  Idea: a shelf  \nmore"}`
- **THEN** the item's `title` is `Idea: a shelf`

### Requirement: A note capture keeps its text out of the logs
The request logs of a note capture SHALL not contain the note text (RG-90, ADR-0027).

#### Scenario: Note text is not logged
- **WHEN** the user captures `{"note": "private thought about the plumber"}`
- **THEN** no log line of this request contains `private thought`

### Requirement: A capture body must be JSON or multipart
`POST /api/items` with a body that is neither `application/json` nor `multipart/form-data` SHALL answer `415` with a problem of type `about:blank` and store nothing (RG-01).

#### Scenario: Unsupported body format
- **WHEN** the user sends `POST /api/items` with `Content-Type: text/plain`
- **THEN** the answer is `415` with a problem of type `about:blank`

### Requirement: An image capture creates a queued image item with its asset
`POST /api/items` with a `multipart/form-data` body holding one `image` file SHALL create an `image` item owned by the authenticated user with one asset, and answer `201`: `kind` `image`, `status` `queued`, `read_status` `to_read`, `url` null, `assets` holding one asset with its `id`, `mime_type`, `size_bytes`, and `width` and `height` for JPEG and PNG (null for HEIC and WebP). An image SHALL never be a duplicate (RG-01, RG-04, RG-90).

#### Scenario: Capture a PNG screenshot
- **WHEN** the user sends a multipart capture with a 640×480 PNG `image`, `user_note` `recipe for Sunday`, `is_private` `true` and `source` `manual`
- **THEN** the answer is `201` with an item whose `kind` is `image`, `status` `queued`, `read_status` `to_read`, `url` null, `user_note` `recipe for Sunday`, `is_private` true, `source` `manual`, and one asset with `mime_type` `image/png`, `width` 640, `height` 480 and `size_bytes` the file size

#### Scenario: Capture a JPEG photo with defaults
- **WHEN** the user sends a multipart capture with only a JPEG `image`
- **THEN** the answer is `201` with `user_note` null, `is_private` false, `source` `share`, and an asset with `mime_type` `image/jpeg` and its dimensions

#### Scenario: HEIC and WebP are accepted without dimensions
- **WHEN** the user captures a HEIC image, then a WebP image
- **THEN** both answers are `201` with an asset whose `mime_type` is `image/heic` or `image/webp` and whose `width` and `height` are null

#### Scenario: Same image twice makes two items
- **WHEN** the user captures the same PNG twice without `client_id`
- **THEN** both answers are `201` with different item and asset ids

#### Scenario: The answer matches the contract for an image
- **WHEN** the user captures an image
- **THEN** the `201` body validates against the `Item` schema of the contract

### Requirement: The image format is recognised from its content
An image capture SHALL be refused with `400` type `urn:hippo:problem:unsupported-image`, and nothing stored, when its file content is not a JPEG, PNG, HEIC or WebP image, whatever type the client declares; the stored `mime_type` SHALL be the recognised one (RG-02).

#### Scenario: Unsupported format
- **WHEN** the user sends a multipart capture whose `image` is a GIF, an SVG, an AVIF or a text file
- **THEN** each answer is `400` with type `urn:hippo:problem:unsupported-image` and no item is created

#### Scenario: Truncated JPEG or PNG
- **WHEN** the user sends a JPEG or a PNG whose header cannot be decoded
- **THEN** the answer is `400` with type `urn:hippo:problem:unsupported-image`

#### Scenario: Declared type is ignored
- **WHEN** the user sends a PNG file declared as `image/jpeg`
- **THEN** the answer is `201` with an asset whose `mime_type` is `image/png`

### Requirement: An image is 20 MB at most
An image capture whose file exceeds 20 MB (20 × 1024 × 1024 bytes) SHALL be refused with `413` type `urn:hippo:problem:image-too-large`, and nothing stored (RG-02).

#### Scenario: Image just at the limit
- **WHEN** the user captures a valid image of exactly 20 × 1024 × 1024 bytes
- **THEN** the answer is `201`

#### Scenario: Image over the limit
- **WHEN** the user captures a valid image of 20 × 1024 × 1024 + 1 bytes
- **THEN** the answer is `413` with type `urn:hippo:problem:image-too-large`, no item is created and no file is left in the data directory

### Requirement: The fields of an image capture follow the capture rules
The multipart body SHALL hold exactly one `image` file and, optionally, the text fields `user_note`, `is_private` (exactly `true` or `false`), `client_id` and `source`, in any order, with the rules of a JSON capture (RG-03, RG-08, RG-09, RG-10). A missing `image`, a second file, an undeclared or repeated field (`url` and `note` included), a text field over 1 MiB, invalid UTF-8 or a malformed value SHALL answer `400` type `about:blank`, nothing stored.

#### Scenario: Blank capture note
- **WHEN** the user captures an image with `user_note` `  \n `
- **THEN** the answer is `201` with `user_note` null

#### Scenario: Missing image
- **WHEN** the user sends a multipart capture with a `user_note` and no `image`
- **THEN** the answer is `400` with type `about:blank`

#### Scenario: Two images
- **WHEN** the user sends a multipart capture with two `image` files
- **THEN** the answer is `400` with type `about:blank` and no item is created

#### Scenario: Undeclared or malformed field
- **WHEN** the user sends an image capture with a field `isPrivate`, or `is_private` `yes`, `1` or empty, or `client_id` `not-a-ulid`, or `source` `rss`, or a `note` field
- **THEN** each answer is `400` with type `about:blank` and no item is created

#### Scenario: Fields after the file
- **WHEN** the user sends an image capture whose `client_id`, `user_note` and `source` parts come after the `image` part
- **THEN** the answer is `201` with those values applied

#### Scenario: Oversized multipart body
- **WHEN** the user sends a multipart capture whose body exceeds 21 MiB, through an oversized text field
- **THEN** the answer is `413` with type `about:blank` and no item is created

### Requirement: A replayed image capture stores no new image
A valid image capture whose `client_id` the same user already used SHALL answer `200` with the existing item and SHALL store no new item, asset nor file (RG-08, RG-90).

#### Scenario: Replay of an image capture
- **GIVEN** the user captured an image with `client_id` `01JB8Z6Q4M1X2Y3Z4A5B6C7D8J` and got `201`
- **WHEN** they send the same capture again
- **THEN** the answer is `200` with the same item and asset, and the data directory holds one image file

#### Scenario: Concurrent replays of an image capture
- **WHEN** the user sends the same image capture with the same `client_id` several times at once
- **THEN** exactly one answer is `201`, the others are `200` with the same item, and the data directory holds one image file

### Requirement: The provisional title of an image
Until analysis, the `title` of an image item SHALL be the first non-empty line of its capture note, cut after 80 characters and followed by `…` when longer, or else `Image du <day> <month> <year>` with the day the server receives it in Paris time, the month in French and `1er` for the first day (RG-26).

#### Scenario: Title from the capture note
- **WHEN** the user captures an image with `user_note` `Tarte aux pommes\nde mamie`
- **THEN** the item's `title` is `Tarte aux pommes`

#### Scenario: Dated title without note
- **WHEN** the user captures an image without note at 2026-10-27T23:30:00Z (00:30 on 28 October in Paris)
- **THEN** the item's `title` is `Image du 28 octobre 2026`

#### Scenario: First day of the month
- **WHEN** the user captures an image without note on 1 November 2026 in Paris
- **THEN** the item's `title` is `Image du 1er novembre 2026`

### Requirement: An image capture keeps its content out of the logs
The request logs of an image capture SHALL contain neither the capture note nor the file name sent by the client (RG-90, ADR-0027).

#### Scenario: Image capture logs no content
- **WHEN** the user captures an image named `secret-plan.png` with `user_note` `private thought`
- **THEN** no log line of this request contains `secret-plan` nor `private thought`

### Requirement: A duplicate of an analysed link answers its classification
A duplicate link capture of an `analyzed` item SHALL answer `200` with the item's content type key, category id, tag ids and fiche, as the item is stored (RG-04, RG-34, ADR-0035).

#### Scenario: Duplicate of an analysed link
- **GIVEN** an `analyzed` item for `https://example.com/a` with the type `recipe`, a category, two tags and a `recipe` fiche
- **WHEN** the user captures `{"url": "https://example.com/a"}`
- **THEN** the answer is `200` with `content_type` `recipe`, its `category_id`, its two tag ids and its fiche, and the item is unchanged

### Requirement: A capture after a deletion creates a new item
A capture replayed with the `client_id` of a deleted item, or a link whose normalised URL was the one of a deleted item, SHALL create a new item and answer `201`; the deleted item SHALL stay deleted (RG-04, RG-08, RG-79).

#### Scenario: A replayed capture after the deletion of its item creates a new item
- **GIVEN** the user captured `{"url": "https://example.com/a", "client_id": "01JB8Z6Q4M1X2Y3Z4A5B6C7D8E"}`, then deleted the item
- **WHEN** they send exactly the same capture again
- **THEN** the answer is `201` with a new item `id`, and the deleted item still answers `404`

#### Scenario: A replayed image capture after deletion stores the image again
- **GIVEN** the user captured an image with a `client_id`, then deleted the item
- **WHEN** they send the same capture again
- **THEN** the answer is `201` with a new item carrying one new asset, served byte for byte

#### Scenario: A link captured again after its deletion creates a new item
- **GIVEN** the user captured `https://example.com/a`, then deleted the item
- **WHEN** they capture `https://example.com/a/?utm_source=x`
- **THEN** the answer is `201` with a new item `id`, `queued`, without the deleted item's note nor classification
