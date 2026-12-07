# Tasks

## 1. Business rules and contract

- [x] 1.1 Make RG-91 (front matter fields, every item, item without fiche, `À trier`, HEIC linked) and RG-92 (export to the user's device, warning and iCloud) precise in `docs/metier.md`, decided with Ghislain on 7 December 2026
- [x] 1.2 Change `exportArchive` in `api/openapi.yaml` (D14): 200 headers `Content-Disposition` and `Cache-Control: no-store`, a `500` problem, the description (streamed without `Content-Length`, abort after the first byte, HEAD, native download); `info.version` 0.8.0; `make generate`
- [x] 1.3 Tell the app sessions of the contract change (0.8.0, `exportArchive` only, native download for E5-08)

## 2. Names in `internal/naming`

- [x] 2.1 Write the unit tests of `NFC` and `FileKey` (NFC and NFD of `Café` share a key, `Go` and `GO` share a key, `Java` and `Javа` with a Cyrillic letter do not)
- [x] 2.2 Implement `naming.NFC` and `naming.FileKey` (D3), the package staying a leaf
- [x] 2.3 `docs/dev/conventions-backend.md`: the `naming` line of the tree and of « Dépendances entre couches » names the file-name key

## 3. Store

- [x] 3.1 Write the store tests of `ExportPage` on a real SQLite: ascending `(created_at, id)`, cursor across pages, deleted items left out, private items included, live tags only, images of the page, type key and name, another user's items, tags and images never read
- [x] 3.2 Implement `store.ExportPage` in one read-only transaction, without `content_text`, every query filtered by `user_id` (D2)

## 4. Export domain

- [x] 4.1 Write the unit tests of the names (D3): the cleaning steps, the forbidden characters, leading and trailing dots and spaces, `..`, 120 bytes on a rune boundary, « Sans titre » and « Sans nom », collisions of items in capture order and of categories by id, the reserved `images` and `À trier`
- [x] 4.2 Write the unit tests of the front matter (D4): key order, keys left out, empty lists, a title with `:`, quotes, a line break and `---` that parses back unchanged
- [x] 4.3 Write the unit tests of the escaping (D6): line starts, HTML, wiki links, tags, math, comments, highlights, strikethrough, bold kept and unpaired `**` escaped, code spans kept, a trailing `#` in a heading, multi-line list entries, fences longer than the code's backticks, the reduced language, links and `maps.apple.com`, an open fence of user text closed
- [x] 4.4 Write the golden files `backend/internal/export/testdata/fiches/<template>.md` of the 8 examples by the table « Labels and rendering », their unit test, and the test of a fiche of unknown template written as JSON with its warning
- [x] 4.5 Implement the names, the front matter, the escaping and the rendering of the 8 templates (D3 to D6)
- [x] 4.6 Implement `export.Service` (`Prepare`, `Run.Write`, `ArchiveName`), with its `Store` and `Files` interfaces, the tree read again on an unknown category, the per-item order of D7, `Deflate` and `Store` entries, and the zip closed on success only (D1, D2, D7, D11, D13)
- [x] 4.7 Add the depguard rule `export-knows-no-http` (deny `net/http`, `internal/httpapi`, `internal/assetfs`, `internal/analysis` and its subpackages, the Anthropic SDK) to `backend/.golangci.yml`
- [x] 4.8 `docs/dev/conventions-backend.md`: package `export` in the tree and in « Dépendances entre couches » (two phases, depguard rule, no path to the AI); `docs/glossary.md`: « Export » is one file per item, with the folder « À trier »

## 5. HTTP scenarios (tests first)

- [x] 5.1 Write the HTTP tests of the scenarios of « The export answers a zip archive of the user's live items », « Each item is in the folder of its category », « The front matter holds the item's fields and nothing else » and « An item's file follows a fixed order »
- [x] 5.2 Write the HTTP tests of « The fiche is rendered by its own template » (8 examples against their golden files, and the type changed by hand), « Empty fiche fields are left out », « An item without fiche is exported without body », « Private items are exported » and « The extracted text is never exported »
- [x] 5.3 Write the HTTP tests of the images, HEIC and names requirements (forbidden characters, hidden names and `..`, collisions, reserved folders, length)
- [x] 5.4 Write the HTTP tests of « AI text cannot break the Markdown », « Code blocks are kept exactly », « Links of a fiche are safe links » and « The user's own text is kept as written »
- [x] 5.5 Write the HTTP tests of « The archive is never stored », « A failure before the archive starts answers 500 » and « A failure during the transfer aborts it » (status 200, transfer error, bytes that do not open as a zip)
- [x] 5.6 Write the HTTP tests of « A transfer lasts as long as bytes flow » and « A client that goes away stops the export », on an `httptest.Server` with short `ReadTimeout` and `WriteTimeout` and test durations for the idle time and the maximum
- [x] 5.7 Write the HTTP tests of « An item deleted during the export is left out » (hook after a page), « A live item's missing image does not stop the export », « HEAD builds nothing » and « Two exports may run at once »
- [x] 5.8 Add `GET /api/export` to `isolation_test.go` (« Another user's data is not in the archive »), and write the tests of « The export sends nothing to the AI » (recording double), « The export logs no item content » (success and abort) and « The export requires the bearer token »
- [x] 5.9 `docs/dev/testing.md`: the RG-90 row cites the export's isolation test, the RG-12 row cites « An export calls no AI », and the rule of the export's test durations and hook goes under « Serveur de test »

## 6. HTTP implementation

- [x] 6.1 Make `recoverPanics` re-panic `http.ErrAbortHandler` untouched (D8), with its middleware test (the connection is aborted, no problem written); `docs/dev/conventions-backend.md` « Erreurs »: the abort of a streamed response is the one panic allowed after start-up
- [x] 6.2 Implement `exportResponse` and the handler `ExportArchive`: headers, `200`, flush, write, `export finished`, or `export aborted` then `panic(http.ErrAbortHandler)`; preflight errors answer `500`; the reasons of D9 (D8, D15)
- [x] 6.3 Remove the stub `ExportArchive`, keep `notImplemented` and `errNotImplemented`, add `exportArchive` to `implementedOperations`, and check that the 501 sweep passes with no operation left (D12)
- [x] 6.4 Implement the deadlines (D9): the `GET /api/export` case of `boundTransfers` (read deadline at the maximum, write deadline at the idle time), `deadlineWriter`, `Options.ExportIdleTimeout` and `Options.ExportMaxDuration` with their defaults, and the test of `boundTransfers`
- [x] 6.5 Implement the `headExport` middleware (D10)
- [x] 6.6 `docs/dev/conventions-backend.md` « Logs »: the export's log lines and their reasons (D15)

## 7. Wiring and specification

- [x] 7.1 Wire `export.NewService` in `cmd/hippo` with Paris and `time.Now` (D12)
- [x] 7.2 `docs/spec-v1.md`: the route `GET /api/export` (archive, headers, abort, HEAD, deadlines) and an export section (layout, front matter, labels table of the design for E5-04, names, images, D7); `docs/backlog.md` E5-08: the warning of RG-92 (private items, where the archive is saved), the native download, the check that the archive opens (design D14 and Risks)

## 8. Checks

- [x] 8.1 `make check` green
- [x] 8.2 `code-reviewer` on the uncommitted diff, then `/opsx:verify`
- [x] 8.3 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)
