# Tasks

Tests first: each scenario's test is written, seen failing, then made to pass, and bears its name. D1 to D17 are the decisions of `design.md`. Nothing of a real reel nor of the trial enters the repository: every video, sound, caption and transcript of the tests is fictional and built by code. No test reaches Instagram, Mistral nor Anthropic. Each group ends with `make check` green.

**Two pull requests**: groups 1 to 9 (the NAS), then groups 10 and 11 (the app), which archive the change.

## 1. Rules, decision, contract

- [x] 1.1 `docs/metier.md`: RG-106 added, RG-12, RG-20, RG-33, RG-63, RG-81, RG-92, RG-104 and RG-105 amended, with the wording of design.md once Ghislain has read it
- [x] 1.2 `/new-adr`: « La voix des reels, transcrite par Voxtral », with the text of design.md and the next free number; the statuses of ADR-0008, ADR-0021, ADR-0023 and ADR-0045, and the index; `docs/glossary.md` (design, Vocabulary); verify `make check-docs`
- [x] 1.3 `api/openapi.yaml` (D15): `ReelSources`, `Item.reel_sources` required and nullable, the descriptions of `Item` and `analyzeItem`, the next minor version; `make generate`, `make lint-api`, `make check-generated`
- [x] 1.4 The least that keeps both sides compiling: `internal/httpapi/items.go` answers null; the complete items of the app's tests carry the member

## 2. The sound out of the video

- [x] 2.1 A generator of fictional MP4 files for the tests, in `internal/soundcopy`: image packets filled with one marker, sound packets with another, `moov` first or last, `stco` or `co64`, one or two sound tracks, a marker in the description of the sound, and one switch for each defect
- [x] 2.2 Failing table tests of the copy (D1): packets equal and in order, no image marker, nothing of the description but object type, rate and channels, duration by the rate of the AAC configuration, every refusal (fragmented, no sound, two descriptions, configuration that cannot be read, timescale of zero, a length over its box, a packet out of the file by offset, by size and by a sum that would overflow, a packet shared with another track or another packet, another track whose tables cannot be read, counts that differ, too many packets, too long by the table, too long by the packets, too big); then implement the copy
- [x] 2.3 A fuzz test whose seeds are 2.1; run it ten minutes once, and write the result in design.md
- [x] 2.4 The child `hippo copy-sound` and its parent, on the model of `imagecopy`; the type `Sound`, which only this package builds; tests of its limits of time and memory; `cmd/hippo` routes the subcommand before it reads the configuration
- [x] 2.5 The depguard rule: `soundcopy` imports neither `net/http`, the store nor the analysis. Docs: `docs/dev/conventions-backend.md` (« Processus enfants »)

## 3. The check of the sound (paid, 0.01 $ at most)

- [x] 3.1 With Ghislain's agreement and his key, outside the repository: one fictional MP4 of 60 s made on the Mac goes through `copy-sound`, then once to the EU endpoint (D12). Write in design.md: read or not, the model identifier, the members of the answer. **Refused: stop and ask**

## 4. Migration and store

- [x] 4.1 `000NN_reel_voice.sql` (D6) with the next number of `main`, `latestVersion`, the four columns in the reads of an item, `in_fiche` computed from `voice_at` and `analyzed_at`, and in `DeleteItem`, `reel_sources` answered by `internal/httpapi/items.go`. Scenarios of `item-reading`, `item-deletion`, `markdown-export`, and « The update of the voices brings no item again »
- [x] 4.2 `ReserveTranscription`, `SettleTranscription`, `WriteVoiceOutcome` (D6, D7): privacy, deletion, user and budget in the transaction; the savepoint of the item; the bounds of a cost. Unit tests on a real SQLite, the budget reached to the cent included
- [x] 4.3 The fourth part of `monthSpend`. Scenarios: « The transcriptions are added », « The transcriptions count in the nightly guard », « The transcriptions count for an immediate analysis », « A transcription its item refuses still counts in the month »
- [x] 4.4 Docs: `docs/spec-v1.md` (columns, table, « Tokens et coût », « Coûts et garde-fous »), `docs/dev/conventions-backend.md` (the writers of the total)

## 5. The two services asked

- [x] 5.1 *(Not read yet on 2026-12-17: the seconds are counted, as the answer of the service gives them. If the console says started minutes, the correction is one line, `transcriptionCost`.)* Ghislain reads the cost of the trial of 2026-12-17 in the Mistral console; write in design.md whether a part of a minute is billed whole (D7), and settle the cost accordingly
- [x] 5.2 `internal/analysis/mistral` (D4) against an `httptest` server: one request of two fields, each row of the table (429 alone asked again, nothing after a `5xx`, a call left without answer for its whole 30 s told from a stop of Hippo), no redirect, an answer over 1 MiB, the key and the message of the service in no error. Then the cleaning and the cut of a transcript: « A hostile transcript is cleaned and cut »
- [x] 5.3 The format `instagram_video` of `extract-page` and `modeVideo` of the fetcher, then `ReelReader` (D3): duration, no video, blocked, no address without a reason, size announced and met, time, full disk, `429`, login. Scenarios: « Instagram is asked by the id alone », « A local address is never asked for a video », « A video redirected to http is not downloaded »
- [x] 5.4 `MISTRAL_API_KEY` in `internal/config`, optional and never logged; `cmd/hippo` builds the client or logs that there is none. Docs: `docs/dev/conventions-backend.md` (« HTTP sortant »)

## 6. The listening, in the pass

- [x] 6.1 The three fake servers of the tests, which record every byte (D5), and a transcription service that can hold, lose or refuse an answer
- [x] 6.2 `listen.go` in an immediate analysis (D2, D7, D8). Scenarios of « A public reel is listened to just before its analysis » (immediate), « Only the sound of a reel leaves the NAS », « A reel too long or too heavy is not listened to », « The highest cost of a transcription is reserved before the sound leaves », « A voice that fails never stops the analysis » (one reel)
- [x] 6.3 The same step in the night: one at a time, 60 s and 30 min, a call only with its full time, what stops Mistral (a silent one included: one wait and one highest cost per night) and what stops Instagram for the pass, the budget read again. The remaining scenarios of these requirements
- [x] 6.4 **The mandatory test of RG-12**: every scenario of « A private item is never listened to ». Add it to the table of `docs/dev/testing.md`
- [x] 6.5 Scenarios of « A reel that has its transcript is never paid twice », « A listening leaves nothing behind », « A listening logs no content » and « A transcript comes with the next sync »
- [x] 6.6 « A voice read before an unavailable analysis is kept » (both scenarios), and the changed requirements « A direct call without a usable answer changes nothing » and « A private item is never sent by an immediate analysis »: their other scenarios pass unchanged
- [x] 6.7 `make test-backend` with `-race`; the memory of the service and of the child measured on an 80 MiB video, written in design.md
- [x] 6.8 Docs: `docs/spec-v1.md` (« Reels Instagram », the night, the immediate analysis, its limits of time, the log line)

## 7. The request and the check

- [x] 7.1 `<transcription>` in both messages (D9), other messages byte for byte as before. Scenarios: « A reel with its transcript », « A reel whose caption was not read »
- [x] 7.2 `factcheck.Item.Spoken` (D9): facts from both, links from the caption only, in the check, the removal, `Compare` and `UnknownLinks`. Scenarios: « A figure that is only said is missing », « A spoken address is not a link », « An address of the caption stays a link when the voice says it too »
- [x] 7.3 `holdNumberWords` holds what `readCardinal` reads at each word, besides what it holds today: failing table tests (the numbers of D9, « cent grammes et vingt minutes » which holds 100 and 20, never 120), then the call; the other tests of `factcheck` pass unchanged, the one of its time included. Scenario: « A number said in words is held by the source »

## 8. The prompt, with Ghislain's agreement

- [x] 8.1 The member `transcript` of `input.json` in `internal/promptev`, kept by the store as a real one; cases 33 to 39, 48 and 49 exactly as in D11, the caption that was not read included; `docs/prompt/eval-set.md`; verify `TestCommittedCases`
- [x] 8.2 `prompt-engineer`: the next version, its history, the message, the description of `content_ok` (D10); `make generate`; the golden file of the wire schema; the tests that name the version; `docs/prompt/README.md`
- [x] 8.3 `code-reviewer` on the prompt and the cases, before any paid run
- [x] 8.4 `/eval-prompt`: `DRY_RUN=1`, then cases 1 to 39 and 48 to 50 three times, `MAX_USD=0.23`; read the report against D13
- [x] 8.5 The wording final: cases 40 to 47 three times, once, `MAX_USD=0.05`; the results in design.md, the reports committed. 0.50 $ at most for 8.4, 8.5 and any replay

## 9. The NAS, and the end of the first pull request

- [x] 9.1 `OPTIONAL_VARS` in `infra/check-compose.sh` (D14), seen failing on a copy with the line uncommented, then with a required form; `MISTRAL_API_KEY` in both compose files; its comment in `.env.example`; `infra/CLAUDE.md`
- [x] 9.2 `infra/hippo-update.test.sh`: the update passes with the real `.env.example` and a `.env` that lacks the key
- [x] 9.3 `docs/runbook-nas.md`: a section on the voice (the key before and after the update, the console of Mistral, the lines `reel voice` and what to do), the key in the table of section 2, without adding a required line
- [x] 9.4 `make check` green; `code-reviewer` without open 🛑 nor 🔴; `/opsx:verify` on groups 1 to 9
- [x] 9.5 Just before the merge: `main` merged into the branch; the number of the migration, the contract version, the prompt version and the number of the ADR settled against `main` and the open pull requests. Tell Ghislain to put the key on the NAS (D14)

## 10. The app (second pull request)

- [x] 10.1 `sources.ts` (pure): the line for each outcome, the reels whose analysis listens. Scenarios: « A missing voice says why », « An outcome the app does not know is still said »
- [x] 10.2 The line in `FicheScreen`, above the cost (D16). Scenarios: « A reel read and heard shows both sources », « A reel without caption names its voice alone », « A fiche older than its voice does not claim it », « An item without sources shows no line »
- [x] 10.3 « Lire la transcription » and the sheet `transcript/[id]`. The five scenarios of « The transcript of a reel can be read »
- [x] 10.4 The line of « Analyser maintenant ». Scenarios: « A reel not listened to yet says it takes longer », « A reel already heard says nothing more »
- [x] 10.5 Docs: `docs/spec-v1.md` (the fiche screen), `docs/dev/conventions-app.md` (the route), `docs/glossary.md`. `RecipeTemplate`, `Ingredients`, `CookingMode` and `features/recipe/` unchanged: verify with `git diff --stat`

## 11. End

- [x] 11.1 On the simulator (iPhone 18 Pro), against a local backend and fictional data: each outcome, the sheet, the waiting line, in light and dark, at the largest text size, offline
- [x] 11.2 `docs/backlog.md`: E7-04, its first half done, the images next with `gen2brain/h264` to compare with ffmpeg
- [x] 11.3 `make check` green; `code-reviewer` and `/web-design-guidelines` on the uncommitted diff, findings settled; `/opsx:verify`
- [x] 11.4 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)
