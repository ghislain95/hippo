# Design

## Context

See proposal.md for the why and the decisions of Ghislain (Q1, Q2, T1 to T3). `GET /api/export` is declared in the contract since E0 and answers `501` from the last stub of `internal/httpapi/stubs.go`. Everything the archive holds is already stored: items (`fiche_json`, `user_note`, `annotations`, `title`, `url`, dates), the category tree, the shared content types (ADR-0022), live tags, and the image files under `DATA_DIR/assets` read through `assetfs.Dir` (`os.Root`).

The adversarial pass of 7 December 2026 found that, as the server is wired today:

- the generated `VisitExportArchiveResponse` copies a body and **returns** the copy error after `WriteHeader(200)` (`backend/internal/httpapi/api.gen.go:3253-3266`). The strict wrapper passes it to `ResponseErrorHandlerFunc` (`api.gen.go:4655-4661`), which writes a problem **into the zip body** (`server.go:127-134`), and the response ends cleanly;
- `recoverPanics` recovers every panic, `http.ErrAbortHandler` included, and writes a problem (`middleware.go:57-66`);
- ~~the server's `ReadTimeout` of 60 s (`cmd/hippo/main.go:269`) **cancels the request context** when it expires, through the background read of a request without body (go1.27.3 `net/http/server.go:745-777`, `813-817`; already noted in `body.go:333-336`).~~ *Wrong, found in implementation: the background read of a request without body clears the read deadline (go1.27.3 `net/http/server.go:741`, `2146`), so `ReadTimeout` never cancels a GET's context; see D9.* The server's `WriteTimeout` of 60 s and `transferTimeout` (5 min, `body.go:278`) would cut any export of a few hundred MB.

This design answers both points (D8, D9). It is a structuring change (new contract headers, a new streaming mechanism, a change to a server-wide middleware), so it went through the adversarial pass.

## Goals / Non-Goals

**Goals**
- A transfer either ends with a complete archive or fails as a transfer. It never ends with a clean, truncated archive.
- Memory bounded and independent of the library's size, beside the nightly batch (ADR-0038).
- Names that extract identically in iOS Files, macOS and Obsidian.
- One rendering of each fiche field, written down here so that E5-04 reuses the labels.

**Non-Goals**
- See the proposal (screen, import, partial export, HEIC conversion, wiki links, isolation sweep).
- Windows file-name rules (reserved device names such as `CON`), because no Windows machine is in the user's setup. A name such as `CON.md` extracts fine on Apple systems.
- A progress bar. The size is unknown in advance (no `Content-Length`).
- Fixing the same mid-copy flaw of `GET /api/assets/{asset_id}` (see Risks).

## Vocabulary

- **À trier** (glossary, RG-13, RG-35) names the folder of items without a category. The draft name « Sans catégorie » is dropped.
- **Export** (glossary) currently reads « un fichier par fiche ». Since Q2, it is one file per **item**, fiche or not. `doc-keeper` updates the glossary (task 4.8).
- No new term otherwise. In code, `export` is the package and the domain, and a `Run` is one export prepared for one user.

## Touched

| Area | Change |
| --- | --- |
| `api/openapi.yaml` | `exportArchive`: 200 headers `Content-Disposition` and `Cache-Control`, a `500`, the description (D14). `info.version` 0.8.0 |
| `backend/internal/export` (new) | Names, front matter, Markdown of each template, escaping, archive writer, `Service.Prepare` / `Run.Write` |
| `backend/internal/naming` | `NFC(s)` and `FileKey(s)` (D3) |
| `backend/internal/store` | `ExportPage` (D2). `Categories` and `Item` are reused as they are |
| `backend/internal/httpapi` | `ExportArchive` handler and `exportResponse` (D8), deadlines in `boundTransfers` (D9), HEAD middleware (D10), `recoverPanics` re-panics `http.ErrAbortHandler` (D8), stub removed, `Options.Export` and the timeouts |
| `backend/cmd/hippo` | Wiring (D12) |
| `backend/.golangci.yml` | depguard rule `export-knows-no-http` (D1) |
| `app/src/api/schema.gen.ts` | Regenerated only. No screen |

- **Migration**: none. No table or column changes.
- **Prompt and fiche schemas**: unchanged, so the eval set is not run. The generator reads the 8 schemas at `x-schema-version` 1. A future schema change must update it, a rule already written in `docs/prompt/README.md`, « Modifier un schéma ».

## Decisions

### D1. A domain package `internal/export`, in two phases

`export.Service` (config: `Now`, `Location`, `PageSize`, `Logger` for the warnings of D15, and an `AfterPage(itemIDs []string)` hook that only tests set, called once a page is read and before its items are written) depends on two interfaces it declares:
- `Store`: `Categories`, `ExportPage`, `Item`;
- `Files`: `Open(rel string) (*os.File, error)`, the signature of `assetfs.Dir.Open`.

The API has two phases, so that a failure before the first byte can still answer `500`:

- `Prepare(ctx, userID) (*Run, error)` reads the category tree and the first page.
- `(*Run).Write(ctx, w io.Writer) (Summary, error)` writes the whole archive to `w`. It closes the zip writer (the central directory) **only on success** (D7).
- `ArchiveName() string` returns the name of the day (D11). `(*Run).ArchiveName()` returns the name decided at `Prepare`: the `GET` handler names the response by it, so that the header and the root folder never straddle midnight; `HEAD` (D10) uses the service's.
- `Summary` counts `Items`, `Images`, `SkippedItems`, `MissingImages` and `Bytes` (D15). The zip writer is flushed after each item, so that the transfer progresses item by item.

The package imports neither `net/http`, nor `internal/httpapi`, nor `internal/assetfs`, nor `internal/analysis` (and its subpackages), nor the Anthropic SDK. This is the depguard rule `export-knows-no-http`, modelled on `stats-knows-no-http` (conventions-backend, « Dépendances entre couches »). No path leads from the export to the AI (RG-12).

*Alternatives*:
- Inside `library`: rejected. It answers the API's JSON and reads no files.
- Inside the handler: rejected. That would put business rules in `httpapi`.

### D2. Short read transactions, pages in capture order

- `store.ExportPage(ctx, userID, after ExportCursor, limit) (ExportPage, error)` reads one page in **one read-only transaction** (conventions-backend, « Stockage SQLite »):
  - the live items of the user, in ascending `(created_at, id)` after the cursor, on the index `items_user_created`;
  - their live tags (`tags.deleted_at IS NULL`, as in `reading.go:181`), by name, the order of the front matter;
  - their images.
- Every query filters by `user_id`, the content-type join excepted (shared types, ADR-0022).
- The item projection holds the type key **and name**, and **never `content_text`**. `itemColumns` (`items.go:412`) already leaves it out.
- The category tree comes from `store.Categories` (live, active and proposed, `user_id`).
- If an item names a category id the tree does not hold, the tree is read again, once per such id. Folders already named keep their names, and new categories get theirs; the front matter reads the names last read. An id still unknown means the category is gone, and the item goes to `À trier/`. A category whose parent no read holds sits at the root.
- `ExportPage` reads one item more than the page to tell whether another follows: `Next` is nil after the last page. Its limit is 1 to 100 (the bulk chunk of the store). A merged type (empty name) has no `type`.
- Page size: 50. Tests set 2.

*Alternatives*:
- **One read transaction for the whole transfer**: rejected. The transaction would live as long as the network transfer (minutes), keeping the WAL from being checkpointed past it while the night writes. The export is a copy at a point in time per page, not a backup (RG-98 is the backup).
- **`ListItems`**: rejected. It reads newest first, and the naming of D3 needs the earliest item first.

### D3. Archive layout and names

Layout:

```
hippo-export-2026-12-07/
├── images/<image id>.<jpg|png|webp|heic>
├── À trier/<item>.md
├── <root category>/<item>.md
└── <root category>/<sub-category>/<item>.md
```

Cleaning a name (an item's title, a category's name), in this order:
1. Normalise to NFC (`naming.NFC`).
2. Replace each control character and each of `/ \ : * ? " < > | # ^ [ ]` with `-`. The set covers the separators, the characters Finder maps, and the ones Obsidian refuses in a file name.
3. Collapse each run of white space (U+2028 and U+2029 included) to one space.
4. Trim spaces and dots at both ends: no hidden name, no `.` or `..`.
5. Cut to **120 bytes** on a rune boundary, then trim again.

Unicode format characters (`Cf`: zero width space, direction marks and overrides, BOM…) are removed at step 2 rather than replaced, since they are invisible: a name never hides what it shows, and a name made only of them is empty, hence « Sans titre » (decided by the session on 7 December 2026, after the review).
6. An empty name becomes « Sans titre » for an item and « Sans nom » for a category.

Collisions are decided per folder on `naming.FileKey`, which is NFC followed by a per-rune `unicode.ToLower(unicode.ToUpper(r))`. This approximates how APFS compares names; APFS's exact folding is *unverified*.
- **Categories** are named up front from the tree, level by level, in id order within a folder: the smallest id keeps the name and the others get ` (<id>)`.
- A folder holds item files and sub-folders under one set of keys, the `.md` of a file included.
- At the root, `images` and `À trier` are reserved and always win.
- **Items** are named as they are written, in capture order (D2): the first one keeps the name and the later ones get ` (<last 6 characters of the ULID>)`. If the name still collides, which is improbable, the item gets the full ULID.
- Memory: one key per item, about 100 bytes.
- Every component is at most 120 + 9 + 3 bytes, well under the 255 bytes of APFS and ext4.

The front matter keeps the names **as stored**. Only paths are cleaned.

`naming` already imports `golang.org/x/text/unicode/norm` and is the only package allowed to (depguard `text-normalisation-only-in-naming`). The two new functions stay in that leaf.

*Alternatives*:
- Byte-exact comparison: rejected. Two items, `Go` and `GO`, would overwrite each other when extracted.
- An id in every name: rejected, because the names are unreadable in Obsidian.
- Suffixes by order of appearance within a page: rejected, because they would not be stable from one export to the next.

### D4. Front matter

Example:

```yaml
---
title: "Pâtes au citron et au parmesan"
url: "https://example.com/pates"
type: "Recette"
type_key: "recipe"
category:
  - "Cuisine"
tags:
  - "pates"
  - "rapide"
captured_at: 2026-12-01T08:15:00Z
analyzed_at: 2026-12-02T02:10:00Z
id: 01JF00000000000000000000AB
private: false
---
```

- The keys and their order are fixed (T2).
- A key without a value is left out: `url`, `type`, `type_key`, `analyzed_at`. `category` and `tags` are always present, possibly `[]`.
- Each string from the data goes through `encoding/json` with `SetEscapeHTML(false)`, then U+007F, the C1 controls U+0080 to U+009F, U+FFFE and U+FFFF, which `encoding/json` writes raw and YAML refuses in a scalar, become `\uXXXX` escapes, valid in JSON and YAML alike. A JSON string is a valid YAML 1.2 double-quoted scalar (YAML 1.2.2 specification, « Relation to JSON »), so a `:`, a quote, a line break or a `---` in a title cannot break the YAML.
- Dates (`2006-01-02T15:04:05Z`, UTC, as in the API), the ULID and the booleans are written plain: we write them, and they hold no YAML indicator.
- Whether Obsidian recognises such a date as a date property is *unverified*. It reads as text otherwise.

*Alternative*: a YAML library. Rejected: it is a new dependency (backend/CLAUDE.md) for 10 keys.

### D5. Markdown of an item and of its fiche

- An item's file holds the front matter, `# <title>`, its images, « Note de capture » or « Note », the fiche, and « Annotations » (spec).
- Parts are separated by one blank line. The file is UTF-8 with LF line endings and ends with a line feed.
- The fiche is decoded **by its own `template`** into structs of `export` (not the generated `httpapi.Fiche`, which depguard keeps out of reach), then rendered by the table below.
- A fiche whose `template` the generator does not know, or that fails to decode (a member its template does not know included, as a later schema version would have), is written as a fenced `json` block of its raw JSON (nothing lost), with a warning `export fiche unreadable` (`item_id`). This is defensive only, since every stored fiche passed the schema (RG-35), so it gets a unit test and no scenario.

Rendering rules:
- **Single-line text** (a heading, a step title, a list entry's first line): line breaks become a space.
- **Paragraph**: kept lines, each one escaped (D6).
- **List**: `- `, numbered `1. `, or checklist `- [ ] `. The continuation lines of an entry are indented by the width of its marker, `- ` for a checklist (`[ ] ` is part of the entry's text; 6 spaces after a blank line would open indented code).
- **Link**: `[label](url)` only for `http://` and `https://`. Space, `<`, `>`, `(` and `)` in the URL are percent-encoded, and the label is escaped (D6). Any other URL is written as text: `<label> : <url>`, or the URL alone when it is its own label (`**Lien**` of a resource).
- **Code block**: a fence of `max(3, longest run of backticks in the code + 1)` backticks, then an optional caption under it as an italic paragraph `*<caption>*` (as the app's fiche shows it). The language is reduced to `[A-Za-z0-9_+#.-]`. The code is unchanged, with a line feed added if it has none.

#### Labels and rendering

The French labels below are the ones E5-04 must reuse in the app's templates (task 7.2 records it in `docs/spec-v1.md`). A null field or an empty list is left out with its label (RG-42).

| Item part | Label | Rendering |
| --- | --- | --- |
| title | — | `# <title>` (single line, escaped) |
| image JPEG, PNG, WebP | — | `![Image](<relative path>)` |
| image HEIC | — | `[Image (HEIC)](<relative path>)` |
| image file missing (D7) | — | paragraph « Image introuvable sur le serveur. » |
| capture note (`link`, `image`) | `## Note de capture` | user text (D6) |
| text of a `note` item | `## Note` | user text (D6) |
| annotations | `## Annotations` | user text (D6) |

| Template | Field | Label | Rendering |
| --- | --- | --- | --- |
| `tech_article` | `tldr` | `## En bref` | paragraph |
| | `key_changes` | `## Ce qui change` | bullet list |
| | `details` | — (each section's own `heading`) | each section: `## <heading>`, its body paragraph, its code blocks |
| | `versions` | `## Versions` | bullet list `<name> <version>` |
| | `pitfalls` | `## Pièges` | bullet list |
| | `links` | `## Liens` | bullet list of links |
| `tutorial` | `goal` | `## Objectif` | paragraph |
| | `prerequisites` | `## Prérequis` | bullet list |
| | `steps` | `## Étapes` | each step: `### <n>. <title>`, its body paragraph, its code blocks |
| | `expected_result` | `## Résultat attendu` | paragraph |
| | `troubleshooting` | `## Dépannage` | bullet list |
| `tip` | `tip` | `## Astuce` | paragraph |
| | `steps` | `## Étapes` | numbered list |
| | `materials` | `## Matériel` | bullet list |
| | `warnings` | `## Précautions` | bullet list |
| `recipe` | `servings`, `prep_minutes`, `cook_minutes` | — (top of the fiche) | bullet list `**Portions** : <servings>`, `**Préparation** : <n> min`, `**Cuisson** : <n> min` |
| | `ingredients` | `## Ingrédients` | checklist `- [ ] <quantity> <name> (<note>)`, quantity and note left out when null; each run of consecutive ingredients of the same non-null `group` under `### <group>`; once the fiche has a group, each run of ingredients without group (null or blank) under `### Autres ingrédients`, so that it is not read as part of the group above it, and a recipe without any group keeps one list without sub-heading (decided by the session on 7 December 2026, reported to Ghislain) |
| | `steps` | `## Étapes` | numbered list |
| | `tips` | `## Conseils` | bullet list |
| `place` | `name`, `place_kind`, `city`, `address`, `maps_query` | — (top of the fiche) | bullet list `**Lieu** : <name>`, `**Type de lieu** : <place_kind>`, `**Ville** : <city>`, `**Adresse** : <address>`, then the paragraph `[Ouvrir dans Plans](https://maps.apple.com/?q=<maps_query, url.QueryEscape>)` |
| | `what_to_do` | `## À faire` | paragraph |
| | `practical_info` | `## Infos pratiques` | bullet list |
| | `best_time` | `## Meilleur moment` | paragraph |
| | `website` | `## Site` | link |
| `resource` | `name`, `url`, `pricing` | — (top of the fiche) | bullet list `**Nom** : <name>`, `**Lien** : <link to url>`, `**Prix ou licence** : <pricing>` |
| | `what_it_is` | `## C'est quoi` | paragraph |
| | `use_cases` | `## Cas d'usage` | bullet list |
| | `when_to_use` | `## Quand l'utiliser` | paragraph |
| | `alternatives` | `## Alternatives` | bullet list `**<name>** : <note>` (` : <note>` left out when null) |
| `note` | `idea` | `## L'idée` | paragraph |
| | `key_points` | `## Points clés` | bullet list |
| | `leads` | `## Pistes` | bullet list |
| `generic` | `summary` | `## En bref` | paragraph |
| | `sections` | — (each section's own `heading`) | each section: `## <heading>`, its body paragraph, its code blocks |
| | `key_points` | `## Points clés` | bullet list |

The labels of `tech_article`, `tutorial` and `generic` are those of the app's fiche, validated by Ghislain with its mock-ups on 7 December 2026 (change `item-fiche`, E5-04); the app will reuse this table as is for the other five templates. The expected Markdown of each example (`docs/prompt/schemas/examples/<template>.json`) is a golden file `backend/internal/export/testdata/fiches/<template>.md`, read by the unit test and by the HTTP scenario of the template.

### D6. Escaping

**AI text** is every string of a fiche, plus the title, which the AI may have written. The fiche schemas allow `**bold**` and inline code only (`_common.schema.json`, `text`), but they cannot enforce it.

- **Code spans** (a run of backticks closed by a run of the same length on the same text) are kept byte for byte. An unmatched backtick is escaped.
- **Outside code spans**:
  - `\` → `\\`, `<` → `&lt;`, `[` `]` → `\[` `\]`, `|` → `\|`, `$` → `\$`, `%%` → `\%\%`, `==` → `\=\=`, `~~` → `\~\~`;
  - a `#` at the start or after white space and before a non-space character → `\#` (an Obsidian tag);
  - in a heading, a trailing run of `#` → escaped, so it is not taken as a closing sequence;
  - `**` is kept when the `**` of the text pair up, otherwise it is escaped. Any other `*` is escaped. `_` is escaped unless it sits between two letters or digits.
- **At each line start**: leading white space is removed (no indented code). Then a first `#`, `>`, `-`, `+`, `=` is escaped (a `==` is escaped whole by the rule above), and so is a run of 3 or more backticks or tildes (a fence). For a run of digits followed by `.` or `)`, that punctuation is escaped. These rules apply where a line of the file starts (a paragraph line, a heading, the first piece of a list entry); a text that follows other text on its line (the value of `**Label** : <value>`, a version, an ingredient's name after its quantity) keeps its start.

**User text** (capture note, text of a note, annotations) is written as the user wrote it (RG-78), with CRLF turned into LF. If a fence it opens (3 or more backticks or tildes after up to 3 spaces) is still open at its end, the matching closing fence is added. Its Markdown is the user's.

*Alternatives*:
- Writing AI text inside a code block or a quote: rejected, because it loses the bold and the readability.
- Leaving it as is: rejected, because a `# ` line or a `<details>` from a hostile page could hide the rest of the fiche.
- Rendering through a Markdown library: rejected, as a new dependency.

Over-escaping (a visible `\[` in the raw file) is accepted.

### D7. Images, deletion during the export, missing files

- An image's file is `images/<image id>.<ext>`, with the extension from `mime_type` (`image/jpeg` → `jpg`, `png`, `webp`, `heic`). The image is copied byte for byte, with no conversion (T1).
- Its path from an item's file is `../` per folder level (1 for a root category and for `À trier`, 2 for a sub-category), then `images/…`. Image ids are ULIDs, so the path needs no encoding.
- For each item, in this order:
  1. Open **every** image file of the item.
  2. Write the item's file.
  3. Copy each image from its open descriptor.
  4. Close the files. A deferred close covers every path.

  A file opened, then deleted by another request, is still read whole (POSIX unlink semantics). The item is exported as its page read it. So is a link or a note without image deleted after its page was read: nothing tells it apart before its file is written, and the page is a copy at one point in time (spec, « A link deleted after its page is read is exported as read »).
- An open that fails with `fs.ErrNotExist` leads to `store.Item(userID, id)`:
  - **Not found** (the item was deleted after its page was read): the item is **left out entirely**, and `skipped_items` is counted. This matches deletion order, in which the transaction comes first and the files after (conventions-backend, « Fichiers des images »).
  - **Live** (a broken invariant: a row never points to a missing file): **decision: skip the image and keep the item**. The item's file gets the paragraph « Image introuvable sur le serveur. » in the image's place, with no entry for the image. The service logs a warning `export image missing` (`item_id`, `asset_id`) and counts `missing_images`.

  Why not abort: the image is already lost on the server. Aborting would make the whole library unexportable until someone repairs the disk by hand, which is the opposite of what the export is for. The notice makes the loss visible in the user's archive instead of only in a log.

  *Alternatives*: abort (rejected, see above); a silent skip (rejected, as an invisible loss).
- Any other open or read error (`EIO`, `EISDIR`, permissions) aborts the export (`failed`, D8).
- An item deleted before its page is read is simply not selected.

### D8. Streamed response and abort

**Response.** `httpapi` declares `exportResponse`, which implements `ExportArchiveResponseObject` (the interface at `api.gen.go:3244-3246`; the strict wrapper asserts the interface, `api.gen.go:4658`). It holds the prepared `Run`, the request context, the request id, the timeouts and the logger. `VisitExportArchiveResponse(w)`:
1. Sets `Content-Type`, `Content-Disposition` and `Cache-Control` as the contract declares (one helper, shared with HEAD, D10).
2. Calls `WriteHeader(200)`, then `http.NewResponseController(w).Flush()` (go1.27.3 `net/http/responsecontroller.go:47`). The client sees `200` at once.
3. Runs `run.Write(ctx, dw)`, where `dw` is the deadline writer of D9 wrapped in a `bufio.Writer` of 32 KiB.
4. On success, flushes and logs `export finished`.
5. On error: logs `export aborted` (D15), then `panic(http.ErrAbortHandler)`. net/http recovers that value without a stack trace and closes the connection without the final chunk (go1.27.3 `net/http/server.go:1925-1929`, `1956`). The client gets a transfer error, and the zip lacks its central directory because `Run.Write` never closed it (D1; the central directory is written only by `zip.Writer.Close`, go1.27.3 `archive/zip/writer.go:82`).

**Preflight.** The handler `ExportArchive` takes the user, calls `Prepare` and returns the response object. An error there is returned as an error, and the existing `ResponseErrorHandlerFunc` answers `500` `about:blank` before any byte is sent (api-conventions, « Errors are problem documents »). *Implementation*: when `Prepare` fails because the request context is already cancelled (the client went away while it was prepared), the handler returns `exportGone` instead, which logs `export aborted` with `client_gone` at info and panics with `http.ErrAbortHandler`: no `handler failed` at error for a client's choice, and no answer written to nobody.

**`recoverPanics`.** It re-panics `http.ErrAbortHandler` untouched, and keeps writing a problem for every other panic. `graphify affected recoverPanics` reaches only `NewServer` and its tests. Because the request's own log line of `logRequests` is skipped when the panic goes through, the export's line carries the `request_id`, read from the `X-Request-Id` header `logRequests` set. Panicking here is a deliberate exception to conventions-backend, « Erreurs » (« `panic` seulement … au démarrage »). `doc-keeper` writes it down (task 6.1).

*Alternatives*:
- **`io.Pipe` with a goroutine and the generated 200 type**: rejected. The copy error reaches `ResponseErrorHandlerFunc`, which writes a problem into the body (`api.gen.go:3253-3266`, `server.go:127-134`).
- **Returning the error from `Visit`**: rejected, for the same reason.
- **Hijacking the connection**: rejected. It does not work under HTTP/2, and `ErrAbortHandler` is net/http's documented way to abort.

### D9. Deadlines

- In `boundTransfers`, the case `GET /api/export` sets the **read** deadline to start + `ExportMaxDuration`, ~~so that `ReadTimeout` no longer cancels the context~~ (*corrected below: `ReadTimeout` never did; this deadline bounds the transfer a second time, cancelling the context at the maximum*). A client that goes away still cancels it (the background read sees EOF). It sets the **write** deadline to now + `ExportIdleTimeout`. It puts the start in the request context, so that `deadlineWriter` and the reason count from the same instant.
- *Correction found in implementation (go1.27.3 `net/http/server.go:741`, `2146`)*: for a request without body, net/http starts the background read before calling the handler, and `startBackgroundRead` **clears** the read deadline. `ReadTimeout` therefore never cancels the context of `GET /api/export`; the premise of the Context section was wrong on that point (a test without the `boundTransfers` case still streams past a 50 ms `ReadTimeout`). Setting the read deadline at start + max is kept: once it passes, the background read fails and cancels the context, a second bound beside `deadlineWriter`. Only the write deadline (`WriteTimeout`, then the idle time) needed the change, and `deadlineWriter` is what the slow-client scenario proves.
- `deadlineWriter` (httpapi) moves the write deadline to `min(now + idle, start + max)` before a write, at most once a second (`ResponseController.SetWriteDeadline`, go1.27.3 `net/http/responsecontroller.go:105`), or every quarter of the idle time when that is shorter (the test durations: a deadline set at most a second ago would otherwise expire under an idle time of a few hundred milliseconds while bytes flow). Once start + max has passed, it fails at once.
- Defaults: **idle 2 minutes, maximum 2 hours**, from `httpapi.Options` (`ExportIdleTimeout`, `ExportMaxDuration`; zero means the default). Tests set milliseconds and give their `httptest.Server` short `ReadTimeout` and `WriteTimeout` (and `ReadHeaderTimeout` 10 s, as `cmd/hippo`), idle times of a second or more, a maximum reached while the export is paused after its first page (so that `Prepare` and the headers never count against it under load), and small socket buffers on both ends (8 KiB, `SetWriteBuffer` on the accepted connections, `SetReadBuffer` on the client's), so that a client that stops reading blocks the server after a few kilobytes on any machine; the archive is 1 to 1.5 MB of stored images.
- Why these values:
  - 2 hours carries 2 GB at under 300 KB/s.
  - 2 minutes outlasts a Tailscale path change (direct ↔ DERP), and stops a client that is gone without closing, such as an app suspended in the background.
  - A stalled export costs one goroutine, one open file and about 2 MB.
- The reason logged for an abort:
  - `max_duration` first, as soon as the maximum has passed, whatever the error (its read deadline also cancels the context);
  - `os.ErrDeadlineExceeded` → `write_timeout`;
  - context cancelled, `EPIPE` or `ECONNRESET`, or any error once the request context is done → `client_gone`;
  - anything else → `failed`.

*Alternatives*:
- One fixed deadline: rejected. It is either too short for a slow network or too long for a stalled client.
- No deadline: rejected. A stalled client would hold its goroutine forever.

### D10. HEAD

The pattern `GET /api/export` also matches HEAD (go1.27.3 `net/http/pattern.go:258`), and net/http discards the body of a HEAD (`server.go:381`). Left alone, a HEAD would therefore read the whole library and every image for nothing.

A standard middleware of the router chain (`headExport`) answers a HEAD on that pattern with `200` and the headers of D8, without calling the handler.

*Alternative*: `405`. Rejected: HTTP expects HEAD wherever GET is served (RFC 9110 §9.3.2).

### D11. Name of the archive

The archive is named `hippo-export-<YYYY-MM-DD>.zip`, with the date of `Now()` in `Location` (Paris, D12). The root folder has the same name without `.zip`. The ASCII filename needs no `filename*`.

### D12. Wiring

`cmd/hippo` builds `export.NewService(st, assets, export.Config{Now: time.Now, Location: paris, PageSize: 50})` and passes it as `httpapi.Options.Export`. `httpapi` declares `Exporter` (`Prepare`, `ArchiveName`). The stub `ExportArchive` is removed. The `notImplemented` type and `errNotImplemented` stay for future operations (api-conventions, « Declared but not implemented routes answer 501 »). The 501 sweep then finds no operation left, which it accepts. *Implementation*: `notImplemented` holds no method any more, so its type and its embedding carry a `nolint:unused` with the reason. The two scenarios of api-conventions that used `GET /api/export` as their example (« A business error uses its catalogue type », « Declared route not implemented yet ») and the test that a `501` is logged below the error level run in `notimplemented_internal_test.go`, on the real server built by `newServer(opts, serve)` with `ExportArchive` stubbed to `errNotImplemented`; `NewServer` is `newServer` with the handlers themselves.

### D13. Concurrency, memory and shutdown

- **Concurrent exports are allowed**, with no lock: two taps both get an archive.
- Per export:
  - one page of up to 50 fiches (a few MB at most);
  - one flate writer, pooled by `archive/zip` (go1.27.3 `archive/zip/register.go:28-31`), about 1 MB;
  - 32 KiB of buffer, plus the zip writer's;
  - about 100 bytes per entry for the central directory and per item for the names;
  - one open image at a time per item (an item's images are opened together, D7).
- That is under 10 MB per export, beside the 384 MB of ADR-0038. Disk reads are shared with the nightly batch. Documented, not limited.
- Markdown files are compressed with `Deflate`, images are `Store`d (already compressed). `Modified` is the item's `updated_at`, or the image's `created_at`. `archive/zip` writes a data descriptor for every streamed entry (`writer.go:378`) and switches to zip64 on its own (`writer.go:186-201`). Extraction in iOS Files and macOS Archive Utility is checked by the user QA.
- **Shutdown**: `Server.Shutdown` waits up to 10 s (`cmd/hippo/main.go:59`, `342-344`), then the store closes. A running export then fails a read and aborts (D8), or the process exit resets the connection. In both cases the client gets a transfer error.

### D14. Contract

Changes to `exportArchive`:
- `200` declares two response headers:
  - `Content-Disposition` (string, example `attachment; filename="hippo-export-2026-12-07.zip"`);
  - `Cache-Control` (`const: no-store`).
- A `500` (`$ref: "#/components/responses/Problem"`), before the first byte only.
- The description says:
  - the body is streamed without `Content-Length`;
  - a failure after the first byte aborts the transfer, and a client must treat a transfer error as a failed export;
  - HEAD answers the headers only;
  - the app downloads the archive natively, not through the generated client. openapi-fetch parses JSON by default, and a body of hundreds of MB does not belong in JS memory; how openapi-fetch 0.17 handles a binary body this size is *unverified*. E5-08 does it.
- `info.version` 0.8.0.

The generated `ExportArchive200ApplicationzipResponse` stays unused. `exportResponse` sets the declared headers itself, and the scenarios check them. The app sessions are told; `schema.gen.ts` changes for this operation only.

### D15. Logs

Each line carries ids, counts, durations and a reason, and never a name, title, URL or text (conventions-backend, « Logs »):

| Line | Level | Fields |
| --- | --- | --- |
| `export finished` | info | `request_id`, `items`, `images`, `skipped_items`, `missing_images`, `bytes`, `duration` |
| `export aborted` | info (`client_gone`), warn (`write_timeout`, `max_duration`), error (`failed`) | `request_id`, `reason`, `items`, `images`, `bytes`, `duration`, `error` |
| `export image missing` | warn | `item_id`, `asset_id` |
| `export fiche unreadable` | warn | `item_id` |

*Implementation*: `client_gone` is logged at info, not warn: a client that closes the app mid-download is the user's choice, not a fault of the server (decided at implementation, at the request of the change's lead). `export aborted` also counts `images` and `bytes`, which the scenario « A client that goes away stops the export » reads.

Errors in `export` are wrapped with ids only (`write item <id>`, `copy image <id>`). Errors of `assetfs` name no path (`pathless`). Store errors carry no value. The marker scenarios check every line, on success and on abort.

## user_id, private items, budget

- **user_id (RG-90)**: `ExportPage` filters items, item tags, tags and images by `user_id`; `Categories` and `Item` already do. Images are opened by the path of their row, built from server ids and read through `os.Root`. The two-user scenario checks names, contents and images.
- **Private items (RG-12)**: private items are exported to their owner (Q1, RG-92). No path leads to the AI: depguard `export-knows-no-http` denies `internal/analysis` and the SDK, and the scenario « An export calls no AI » checks the recording double.
- **Budget (RG-81)**: not concerned. No AI call.

## Numbers

| What | Value |
| --- | --- |
| Page | 50 items (tests: 2) |
| Write deadline without progress | 2 min (refreshed at most once a second) |
| Maximum duration (and read deadline) | 2 h |
| Name before suffix | 120 bytes, cut on a rune boundary |
| Item suffix | ` (` + last 6 characters of the ULID + `)` |
| Category suffix | ` (<id>)` |
| Buffer under the zip writer | 32 KiB |
| Memory per export | under 10 MB |

## Risks / Trade-offs

- **Tailscale serve may not pass the abort on** → Go's `httputil.ReverseProxy` panics with `ErrAbortHandler` on a copy error when it runs under an `http.Server` (go1.27.3 `net/http/httputil/reverseproxy.go:615`, `646-658`), so the iPhone would get a stream reset. Whether `tailscale serve` uses that path at the pinned image is *unverified*. Mitigation: E5-08 also checks that the saved archive opens before it reports success.
- **APFS case folding is approximated** (D3) → names in exotic scripts could still collide when extracted. Accepted.
- **Suffixes are not stable forever** → when the earliest of two same-named items is deleted, the other one takes the plain name at the next export. Accepted.
- **The export is not a snapshot** → each page is read at its own moment. An item renamed or moved during the export appears as its page read it, and a category renamed during the export keeps the folder name read at the start. Accepted: RG-98 is the backup.
- **Over-escaping** (D6) → the raw Markdown shows some `\`. Obsidian and CommonMark renderers hide them.
- **HEIC in Obsidian** → linked, not shown (T1, Ghislain's choice). Whether Obsidian displays HEIC is *unverified*.
- **No progress** → no `Content-Length`. E5-08 shows an indeterminate progress.
- **`GET /api/assets/{asset_id}`** keeps the flaw D8 fixes for the export: a read error mid-copy ends in a clean response with a problem appended. Its files are small and local. Out of scope; to raise with Ghislain as a follow-up fix.

## Migration Plan

No migration. Deployed with the image. Rolling back to the previous image makes the route answer `501` again. Nothing is stored, so nothing needs cleaning.
