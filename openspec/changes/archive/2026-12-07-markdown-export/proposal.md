# Proposal

## Why

Hippo keeps every fiche as JSON in SQLite (ADR-0007); nothing yet gives the user their library in an open, readable form. RG-91 asks for an export: one Markdown file per item, by category, with its front matter, fiche, annotations and images, generated on demand and never stored. `GET /api/export` is declared in the contract and answers `501` (backlog E4-10); the Settings screen (E5-08) offers it.

## What Changes

Framed with Ghislain on 5 and 7 December 2026, together with E4-11 (`stats`): Q1 A (every item, private ones included), Q2 A (an item without fiche gets its front matter, note, annotations and images, without body). After the adversarial pass of 7 December 2026 (B1, B2, T1 to T3, D1 to D14): T1 B (HEIC kept as the original and linked, not embedded), T2 A (front matter fields below), T3 (the zip may end in the user's iCloud, as long as the app says so; see RG-92).

- **`GET /api/export`** answers `200` `application/zip`, streamed as it is built, named `hippo-export-<Paris date>.zip` (`Content-Disposition: attachment`, `Cache-Control: no-store`), holding every live item of the user, private ones included (Q1):
  - one Markdown file per item, in one folder per category, nested as the categories are (`Root/Sub/`); an item without a category, or whose category is gone, in `À trier/` (glossary);
  - a YAML front matter (T2): title, URL (when there is one), content type (name and key), category path (as a list), tags, capture date, analysis date (when analysed), item id, private flag;
  - then the capture note, then the fiche rendered from its JSON by a generator that covers the 8 templates (`tech_article`, `tutorial`, `tip`, `recipe`, `place`, `resource`, `note`, `generic`), chosen by the fiche's own `template`, then the annotations (RG-91);
  - an item without fiche (waiting, failed, private before any analysis) gets its front matter, note, annotations and images, and no body (Q2); the extracted text is never exported;
  - the item's images under `images/`, by their original bytes: JPEG, PNG and WebP embedded from the item's file by a relative path, HEIC linked (T1), so that the archive reads in Obsidian (glossary: « compatible Obsidian »).
- File and folder names are made safe and unique on the iPhone's file system (case and Unicode normalisation), and AI text cannot break the Markdown of a file.
- The archive is written as a stream straight to the response: items read by short pages, one image file copied at a time, never the whole archive nor an image in memory (ADR-0038, 384 MB container), nothing written to disk (RG-91: never stored). The transfer may last as long as bytes keep flowing.
- A failure after the first byte aborts the connection: the client never receives a truncated archive that reads as complete (B1). A failure before it answers a `500` problem.
- **`docs/metier.md`** (decided with Ghislain on 7 December 2026): RG-91 made precise (the front matter fields, items without fiche, HEIC images); RG-92 made precise (the export leaves the NAS only to the user's device, on the user's request, private items included; the app tells the user that the archive holds the private items and where it is saved, which may be iCloud).
- Contract: `exportArchive` gains `Content-Disposition`, `Cache-Control` and a `500`; the description says the body is streamed without `Content-Length` and that the app downloads it natively (not through the generated JSON client); `info.version` 0.8.0.

## Capabilities

### New Capabilities
- `markdown-export`: what the archive holds, how each item and each fiche template is written in Markdown, how names are made safe, and how the archive is streamed and aborted (RG-91, RG-92, ADR-0007).

### Modified Capabilities
None.

## Impact

- **Story**: E4-10.
- **Rules**: RG-12, RG-13, RG-35, RG-45, RG-51, RG-58, RG-59, RG-60, RG-79, RG-90, RG-91, RG-92. **ADR**: ADR-0007, ADR-0011, ADR-0017, ADR-0022, ADR-0027, ADR-0033, ADR-0038.
- **Business rules written in `docs/metier.md`**: RG-91 and RG-92 made precise.
- **AI cost**: none. No path of this change calls the AI.
- **Private items**: exported to the user (Q1); no path to the AI. The export package cannot import `internal/analysis` (depguard).
- **Persisted data**: none. No migration; nothing written to disk.
- **API contract**: `exportArchive` (headers, `500`, description); `info.version` 0.8.0.
- **Prompt or fiche schemas**: none. The generator reads the schemas as they are; a schema change must update it (already in `docs/prompt/README.md`).
- **Code**: new domain package `internal/export` (Markdown generator, names, archive writer), `internal/naming` (collision key), `internal/store` (paged read of the export), `internal/httpapi` (streamed response, abort, deadlines, HEAD, stub removed), `cmd/hippo` (wiring).
- **App**: the regenerated client only; the button, the warning and the native download are E5-08.

User QA: yes — open one real archive in Files and in Obsidian, during the grouped QA session (the merge does not wait for it, as decided with Ghislain).

## Non-goals

- The Settings button, its warning, saving or sharing the zip on the iPhone (E5-08).
- An import, a partial export (one category, a date range), an incremental export, or an export kept on the NAS.
- The extracted text of an item, its reading position, its pin, the proposals of the review.
- Converting HEIC images, wiki links between items, or Obsidian syntax beyond front matter and relative image links.
- The isolation sweep of every route (E4-12).
