# Tasks

Tests first: each scenario's test is written, seen failing, then made to pass, and bears its name. D1 to D15 are the decisions of `design.md`. Nothing of a real reel nor of the trials enters the repository: every video, cover, caption, transcript and screen text of the tests is fictional, made by code or by `backend/testdata/screen/make-videos.sh`. No test reaches Instagram, Mistral nor Anthropic. Every Go command runs with `-tags noasm` (through `make`). Each group ends with `make check` green.

**One pull request** if it stays readable; else two, groups 1 to 7 (the NAS) then group 8 (the app), the change archived with the second.

## 1. Rules, decision, contract, build

- [x] 1.1 `docs/metier.md`: RG-107 added; RG-12, RG-20, RG-33, RG-37, RG-39, RG-63, RG-81, RG-92, RG-104, RG-105 and RG-106 amended, with the wording of design.md once Ghislain has read it
- [x] 1.2 ADR-0050 (written by `architect`): number checked against `main` and the open pull requests; the statuses of ADR-0008 and ADR-0047 and the index; `docs/glossary.md` (design, Vocabulary); `make check-docs`
- [x] 1.3 `api/openapi.yaml` (D12): `ReelSources` with its four new required members and `voice` nullable, the descriptions of `Item` and `analyzeItem` (the wait), the next minor version; `make generate`, `make lint-api`, `make check-generated`
- [x] 1.4 The least that keeps both sides compiling: `internal/httpapi/items.go` answers the new members null and false; the complete items of the app's tests carry them; the app reads a null `voice` without crashing
- [x] 1.5 The build without assembly (D1, D15): `gen2brain/h264` v0.1.3 and `gen2brain/demux` v0.1.2 in `go.mod`; `-tags noasm` in the `Makefile`, `backend/Dockerfile`, `.golangci.yml` (`run.build-tags`) and CI; `internal/framegrab/noasm_required.go`; seen failing: `go build ./...` without the tag stops on `buildWithTagNoasm`. The `depguard` rules: `gen2brain/h264` and `demux` in `framegrab` only, `h265` in `imagecopy` only, `x/image` in both, `framegrab-sends-nothing`. Docs: `docs/dev/conventions-backend.md` (« Organisation », « Processus enfants »), `backend/CLAUDE.md`

## 2. Migration and store

- [x] 2.1 `000NN_reel_screen.sql` (D6) with the next number of `main`, `latestVersion`, the six columns in the reads of an item, `screen_in_fiche` from `screen_at` and `analyzed_at`, the columns cleared by `DeleteItem`, `reel_sources` answered by `internal/httpapi/items.go` (non-null as soon as voice or screen has an outcome). Scenarios of « The detail of a reel carries its sources », « The screen text is not searched », « The screen text goes with its reel », « The extracted text is never exported », « The update of the screens brings no item again »
- [x] 2.2 `ReserveScreenCall`, `SettleScreenCall`, `WriteScreenOutcome` (D6, D7): privacy, link-only, deletion, user and budget in the transaction; the savepoint of the item; the bounds of a cost; unit tests on a real SQLite, the budget reached to the micro-dollar included
- [x] 2.3 The fifth part of `monthSpend`. Scenarios: « The screen calls are added », « The screen calls count in the nightly guard », « The screen calls count for an immediate analysis », « A screen call its item refuses still counts in the month »
- [x] 2.4 `ItemSource` returns `ItemSources` (D6); its three callers moved in the same task; the tests of `links.go`, `requests.go` and the second pass pass unchanged
- [x] 2.5 Docs: `docs/spec-v1.md` (columns, table, « Tokens et coût », « Coûts et garde-fous »), `docs/dev/conventions-backend.md` (the writers of the total)

## 3. The frames (`internal/framegrab`)

- [x] 3.1 `backend/testdata/screen/make-videos.sh` (ffmpeg on the Mac, a dev tool): the fictional videos of D11 and two for the decoder (100 s at 720 × 1280, 12 s, 1080 × 1920 of 10 s), each under 400 KB, about 2 MB together, and a fictional cover; committed with their script. In the tests, code derives the defects: cut, no image track, tables out of the file, `moov` over 4 MiB, an SPS of 2160 × 3840, an image track that is not AVC, a marker in the metadata, a marker in the image packets
- [x] 3.2 Failing table tests of the frames (D2): one frame per whole second numbered by it, sizes within 720 × 1280, landscape within 1280 × 720, never scaled up; thumbnails letterboxed in 144 × 256; sheets of 1166 × 1546, 48 cells, the digits of each number found at their place by pixels; no metadata segment in any JPEG; 301 frames at most and `too_long` past 300 s; `codec`, `too_large`, `damaged`, `no_video`. Then implement the decoding, the scaling (`x/image/draw`, as `imagecopy/scale.go`), the digits and the sheets
- [x] 3.3 The child `hippo grab-frames` and its parent `Grabber` (D1, D2): descriptors 3 to 5, request and answer, the answer's places checked against the files, overlaps refused; `Picture` built by this package only; the limits of memory (160 MiB, sampled every 10 ms), of time (60 s), of files (128 and 16 MiB), and the soft stop at 45 s that answers `partial`; tests of each limit with a fake slow or greedy decoding; `cmd/hippo` and `child_test.go` route the subcommand before reading the configuration
- [x] 3.4 A fuzz test whose seeds are 3.1 and its defects; run it ten minutes once, and write the result in design.md (D15)
- [x] 3.5 Measures in the container of the NAS (`linux/amd64`, `--memory 384m`), fictional videos only: 300 s at 720 × 1280 and 1080 × 1920 through `grab-frames` with its guard (time, peak, file sizes), and `copy-image` of a 48 Mpx HEIC without assembly. Write them in design.md (D2, D8, D15); if a sample every 10 ms makes a video of 10 s over 10 % longer than every 20 ms, the interval goes to 20 ms; if the HEIC passes 20 s, the copy timeout is raised

## 4. The calls and the cover

- [x] 4.1 `Result.Text` in `internal/analysis/anthropic` (D4): the text blocks of a succeeded message, in order; the batch and the analysis unchanged; tests against an `httptest` server
- [x] 4.2 The cover (D3): `display_url` in the format `instagram_video` of `extract-page`; its download under the policy of the video, 5 s, 8 MiB; then `imagecopy`. Scenario: « A local address is never asked for a cover »
- [x] 4.3 The reading prompts, version 1 (D10), in `docs/prompt/screen/` (`README.md`, `choose-prompt.md`, `read-prompt.md`, the wording of the trial), assembled by `cmd/schemabundle` into `internal/analysis/prompt`; `make generate`, `make check-generated`. Through `prompt-engineer`
- [x] 4.4 `screen_request.go` (D4, D7): the bodies of the choice and the reading, written in a file without name, `thinking` disabled, the labels « Planche N » and « Image N (à X s) », only `framegrab.Picture` or an `imagecopy` copy; the highest cost of each. Unit tests: the bytes hold no caption, transcript, address, id, note nor user name; the highest cost of 7 sheets and of 16 frames as in D7; no picture made by Hippo larger than its bound
- [x] 4.5 The answers (D4, D9): the choice read, its fallbacks; the reading split at its last « MONTRÉ », cleaned, cut at whole lines, its tags neutralised. Scenarios of « The model chooses the pictures it reads » (with a fake service) and of « A screen text is kept clean and bounded »

## 5. The step of a reel, in the pass

- [x] 5.1 The fake servers of the tests (D5): Instagram that serves the fictional videos and covers; Anthropic for the screen calls and for the analysis, which records every byte and can hold, lose or refuse an answer; the real child
- [x] 5.2 `reel.go` (D3): `ReelConfig`, `VoiceConfig` inside it, `cmd/hippo` builds it with an Anthropic key and adds the voice with a Mistral key; one download for both; every test of `reel-voice` passes. Scenarios: « Without a key nothing changes », « Without a transcription key the screen is still read », « One download serves the voice and the screen », « A capture looks at nothing », « Another link is never looked at »
- [x] 5.3 `look.go` in an immediate analysis (D3, D4, D7, D8): `DirectAnalysisTimeout` 6 min, `analysisTimeout` of `httpapi` 7 min. Scenarios of « A public reel is looked at just before its analysis » (immediate), « Only pictures made by Hippo leave the NAS, with nothing about the user », « A reel too long, too heavy or too large is not looked at », « The highest cost of each screen call is reserved before it leaves », « A reel without video has its cover read », and « A screen that fails never stops the analysis » for one reel
- [x] 5.4 The same step at night: one reel at a time, 3 min a reel and 30 min a night, a call only with its whole time, what stops the screen calls for the pass, the budget read again before the batch. The remaining scenarios of these requirements, « Several reels are looked at one at a time » and the modified « A voice that fails never stops the analysis » (« The voices of a night are bounded », « A refused key is asked once in a night », « A silent service is waited for once in a night »)
- [x] 5.5 **The mandatory test of RG-12**: every scenario of « A private item is never looked at »; the line of `docs/dev/testing.md`
- [x] 5.6 Scenarios of « A reel whose screen was read is never paid twice », the modified « A reel that has its transcript is never paid twice », « A screen read before an unavailable analysis is kept », « A screen reading leaves nothing behind », « A screen reading logs no content », « A screen text comes with the next sync »
- [x] 5.7 `make test-backend` with `-race`. Docs: `docs/spec-v1.md` (« Reels Instagram », the night, the immediate analysis and its bounds, the line `reel screen`), `docs/runbook-nas.md` (the line `reel screen`, its reasons, what to do)

## 6. The request and the check

- [x] 6.1 `<ecran_ecrit>` and `<ecran_montre>` in both messages (D9), every other message byte for byte as before. Scenarios of « The item message of a reel carries what was read on its screen »
- [x] 6.2 `factcheck.Item.Screen` (D9): facts and inventions from the written part, never from the shown part, never a link. Scenarios of « A fiche is checked against what is written on screen »

## 7. The prompts and their runs, with Ghislain's agreement

- [x] 7.1 **Stop: Q1 of design.md answered by Ghislain** (the voice and the screen disagree); the answer in design.md, RG-107 and case 59
- [x] 7.2 `screen_text` and `screen_shown` in `input.json` (`internal/promptev`), kept by the store as a real screen text; cases 51 to 59 exactly as D11 says, written before any run; `docs/prompt/eval-set.md`; « vu à l'écran » among the exceptions of `TestCommittedCases`
- [x] 7.3 `prompt-engineer`: analysis prompt version 12, its history, the message, the description of `content_ok` (D10); `make generate`; the golden file of the wire schema; the tests that name the version; `docs/prompt/README.md` (the structure of a request, the screen calls)
- [x] 7.4 `cmd/tryscreen` and `make try-screen` (D11): the real child and the real calls on the fictional videos, a report, `MAX_USD`; `DRY_RUN=1` gives its estimate without a key
- [x] 7.5 `code-reviewer` on the prompts, the cases and the harness, before any paid run
- [x] 7.6 **Stop: Ghislain's agreement on the amount, 0.60 $ at most** (0.10 $ for `make try-screen`, 0.50 $ for `/eval-prompt`). Refused: stop and ask
- [x] 7.7 `make try-screen`, three plays of each video, `MAX_USD=0.10`; read the report against D11; a wording changed means the run again, within the amount. Done on 2026-12-21 (0.021 $): the reading prompts are unchanged; its five failures were numbers of pictures, a fault of the check, replayed for free on the texts of the report once corrected
- [x] 7.8 `/eval-prompt`: `DRY_RUN=1`, then cases 1 to 39 and 48 to 59 three times; then cases 40 to 47 three times, the wording final; the results in design.md, the reports committed

## 8. The app

- [x] 8.1 `sources.ts` (pure): the line for each pair of outcomes, the cover, the null voice and screen, the reels whose analysis looks. Scenarios of « The fiche of a reel says what it was written from » (« A missing screen says why », « A screen outcome the app does not know is still said » and the unchanged ones)
- [x] 8.2 The line in `FicheScreen`. Scenarios: « A reel read, heard and looked at shows three sources », « A cover is named as such », « A reel without speech names its screen », « A reel looked at without a voice says nothing of the voice », « A fiche older than its screen does not claim it », « A reel without caption nor voice names its screen alone »
- [x] 8.3 The button and the sheet (D13), `transcriptPieces.ts` for each part. Scenarios of « The screen text of a reel can be read » and of the modified « The transcript of a reel can be read »
- [x] 8.4 The waiting line, `ANALYZE_TIMEOUT_MS` 450 000. Scenarios of the modified « An analysis that listens says it takes longer »
- [x] 8.5 A copy without the screen members. Scenario: « A copy synced before the update reads its reels without screen »
- [x] 8.6 Docs: `docs/spec-v1.md` (the fiche screen, the sheet), `docs/dev/conventions-app.md`, `docs/glossary.md`

## 9. End

- [x] 9.1 On the simulator (iPhone 18 Pro), against a local backend and fictional data: each outcome, the sheet with one, two and three parts, the waiting lines, light and dark, the largest text size, offline
- [x] 9.2 `make check` green; `code-reviewer` and `/web-design-guidelines` on the uncommitted diff, findings settled; `/opsx:verify`
- [x] 9.3 Just before the merge: `main` merged into the branch; the number of the migration, the contract version, the prompt version and the number of the ADR settled against `main` and the open pull requests
- [x] 9.4 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)
