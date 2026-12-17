# Tasks

No API contract, no migration, no fiche schema, no dependency, no app change (design.md). Each scenario of the deltas is one sub-test named after it, on fictional pages built by code and a real temporary SQLite. Nothing of the trial enters the repository.

## 1. Rules and decision

- [x] 1.1 `docs/metier.md`: RG-05, RG-23, RG-92 amended and RG-104 added, with the wording of design.md once Ghislain has read it
- [x] 1.2 `/new-adr`: ADR-0045 with the text of design.md; the statuses of ADR-0025 and ADR-0037 and the index; verify `make check-docs`

## 2. Recognising the address and the duplicates

- [x] 2.1 Failing table tests for `InstagramPostOf` (design D1: every form, user name, `share`, `/reels/audio/…`, ids of 9, 10, 40 and 41 characters, look-alike hosts, port, final dot, segments after the id), then implement it in `internal/capture`
- [x] 2.2 Failing tests for the three new scenarios of `specs/item-capture/spec.md`, then change `Normalize`; verify the existing normalisation, news and link tests pass unchanged
- [x] 2.3 Docs: `docs/glossary.md` (URL normalisée), `docs/spec-v1.md` where it describes RG-05

## 3. Reading the embed page in the child

- [x] 3.1 Failing tests for the reader (design D3: token absent, not followed by a string, broken JSON inside or outside, 10 001 levels, another id then the right one, no edge, empty caption, fields of another type, durations `0`, `-1`, `"64"`, `64.2` and beyond the bound, `\r\n`, NUL, emojis), then implement `readInstagram`, its format and its entry in `childReasons`
- [x] 3.2 Failing test « Fallback keeps the line breaks of the description », then change `readMeta`; verify the other page tests pass unchanged
- [x] 3.3 Measure the child on two fictional pages of 1.9 MiB (real shape; a caption of escaped characters that fills the page); write the peaks in design.md; stop and report above half of `ChildMemoryLimit`

## 4. The worker

- [x] 4.1 Extend the test web to `instagram.com`, its two other hosts and `example.com`; failing worker tests, one for each remaining scenario of `specs/item-extraction/spec.md`, the private reel and the logs apart
- [x] 4.2 Implement the branch of `extract` (design D5), `downloadHost`, `format`, `embed_reason` and `embed_status` (D6); verify with `-race` that the page, PDF and video tests pass unchanged
- [x] 4.3 The test « Reel extraction logs no content »
- [x] 4.4 The test « A private reel keeps its caption on the NAS »: the real worker, then the night and an immediate analysis against the fake service; read every byte the service received (RG-12)
- [x] 4.5 *(None given on 2026-12-17: unverified, said in the pull request.)* If Ghislain gives the address of a post (`/p/`), ask its embed page once, by hand, with Hippo's client; record in design.md whether `contextJSON` holds its caption. Otherwise it stays unverified
- [x] 4.6 Docs: `docs/spec-v1.md` (extraction: modes, a section « Reels Instagram », private items; the V1.5 table, the risk and the open point on reels), `docs/glossary.md` (design, Vocabulary), `docs/dev/conventions-backend.md` (`extraction` imports `capture`; the log members)

## 5. The check of a fiche

- [x] 5.1 Failing tests for the two scenarios of `specs/item-analysis/spec.md`, then the numbered emoji in `factcheck` (design D9); verify its other tests pass unchanged

## 6. Prompt version 10, once groups 1 to 5 are done

- [x] 6.1 Write cases 30, 31 and 32 exactly as in design D10, update `docs/prompt/eval-set.md` and case 14's line; verify `TestCommittedCases`
- [x] 6.2 Change the prompt, its version and history, and the description of `content_ok` (design D8), with Ghislain's agreement on the wording; `make generate`; refresh the golden file of the wire schema; update the tests that name the version
- [x] 6.3 `code-reviewer` on the prompt and the cases, before any paid run
- [x] 6.4 `/eval-prompt`: cases 1 to 32 three times, `MAX_USD=0.21`, after a `DRY_RUN=1`; read the report against design D10
- [x] 6.5 The wording final: cases 40 to 47 three times, once, `MAX_USD=0.05`; write the results in design.md and commit both reports. 0.30 $ at most for 6.4, 6.5 and any replay

## 7. End

- [x] 7.1 `docs/backlog.md`: E7-03 (the caption half), the two V1.5 lines on reels and YouTube
- [x] 7.2 `make check` green; `code-reviewer` without open 🛑 nor 🔴; `/opsx:verify`
- [x] 7.3 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)
