# Design

## Numbers to check before the merge

Taken on this branch: migration **00036**, contract **0.26.0**, **ADR-0053**, **RG-144** and **RG-145**, story **E9-11**. On 23 December 2026 `main` holds 00034, 0.25.0, ADR-0054 and RG-147, with ADR-0053, RG-144 and RG-145 left free, and no pull request is open. `analysis-prompt-13`, merged into this branch and not on `main` yet, holds 00035: it goes to `main` first. The number of the migration is written in three places: the name of the file, `relatedItemsVersion` in its test, and `latestVersion` in `migrations_palette_test.go`; a test refuses a gap. The last change merged takes the highest number: goose would refuse a lower one on the NAS.

## Context

- `analysis-prompt-13` (on this branch since 22 December 2026, not on `main` yet: its paid trial is pending) keeps one to three subjects for each analysed item in `item_subjects`: a proper noun without version, « un autre contenu sur la même chose doit donner le même nom », with its normalised name (RG-54). Nothing reads them yet. An item analysed before has none.
- `Pass.Follow` (`internal/analysis/follow.go:26`) runs every 15 minutes and at the start (`cmd/hippo/analysis.go:89`), under the mutex of the pass: it reads the ended batches, then makes the direct calls that follow (answers asked again, second passes). « Analyser maintenant » takes the same mutex and answers `409 analysis-busy` when it is held.
- The calls of the screen of a reel (`store/reel_screen.go`, `analysis/look.go:236`) are the model of a guarded direct call: a write transaction reads the item again, checks the month and records the highest cost; the answer replaces it by the real one.
- `factcheck.Invented(text, sources...)` (`internal/analysis/factcheck/invented.go:37`) counts the figures, versions, dates, commands and dotted names of a French text that its sources do not hold. `items.search_text` is the plain text of a fiche.
- The review lists items by `analyzed_at`, the app keys the reading position on `analyzed_at` and measures it on the template only.
- Privacy is written in three places: `SetPrivate` (`store/items.go:312`), `EditItem` (`store/edit.go:120`), and a link captured again as private (`store/items.go:236`).

## Goals / Non-Goals

**Goals:** two fiches on the same precise thing point to each other, with one true sentence; silence rather than noise; no path for a private item; one code path, small and cheap.

**Non-Goals:** those of the proposal. The old fiche is never rewritten (Ghislain, 2026-12-22).

## Decisions

### D1. The subjects of `analysis-prompt-13`, nothing asked of the analysis

No new field, no change of the analysis prompt, its envelope or the fiche schemas: its eval set is not paid twice. The subject finds the candidates for free; the AI only confirms.

**If the paid trial of `analysis-prompt-13` withdraws the subjects** (its D12 allows it), this change goes on with the tags of the item in their place, two shared ones needed, by the same query. The quality would be lower and is told to Ghislain before the implementation. No second paid trial of the analysis prompt for this.

### D2. Candidates: one query, without AI

For an item X and each of its subjects, the matches are the other items of the user that are alive, public, not a link alone, with a fiche, and that have the same `normalized_name` in `item_subjects`, or the subject as an exact phrase in `title` or `tags` of the search index. The second half finds the items of before the subjects; it applies to all, so that no item is a special case.

- Phrase: `{title tags} : "spring boot"`, built with the quoting of `matchExpression`. Checked on 22 December 2026 with the version of the repository (`modernc.org/sqlite` v1.64.0, SQLite 3.54.1): on a contentless table with `unicode61 remove_diacritics 2`, it finds « Spring Boot 9 arrive » and the tag `spring-boot`, not the same words in the fiche, the annotations or in another order. Documentation: https://www.sqlite.org/fts5.html#fts5_column_filters
- A subject of fewer than 4 letters and digits (« Go », « C », « .NET », « Go !! ») is matched on `item_subjects` only: as a phrase it finds ordinary words. The other signs do not count, since the search splits the words on them.
- **Too broad**: a subject equal to the normalised name of a live category, active or proposed, is ignored. A subject with more than **10** matches is common: alone, it gives no candidate; with a second shared subject, it counts.
- Order: number of shared subjects, then the fewest matches of the rarest shared one, then `id` descending. **Three at most.** Pairs already `linked` or `removed` are left out before the count, as are the pairs `none` decided since the last analysis of X (D7). A link whose sentence no longer holds is not left out: it is a candidate like any other.
- « Has a fiche » is all that is asked of the status of a candidate: one that waits for a new analysis is compared with the fiche it has.
- A pair whose newer side has `content_ok = 0` is left out: a poor content completes nothing. A poor older side stays, since it is the one that gains most.

**Measured on 23 December 2026** (task 3.2, `TestRelatedCandidatesOfALargeLibrary`): 5 ms for the slowest of 20 readings on the Mac, 170 ms under `-race`, on 5,000 items with 15,000 subjects, for an item whose three subjects are carried by 125 items, by 3, and by the titles of 1,000. The plan reads `item_subjects_name`, the FTS5 match and `items_id_user`, and scans no table.

The texts of the item and of its candidates are read in the same read-only transaction as the pairs, with the `analyzed_at` they belong to: the request names the analyses that `ReserveComparison` checks.

*Changed from the study*: it excluded a subject carried by more than 10 items. The tool Ghislain follows most would have lost its links just when it has the most to link.

*Alternatives*: the tags or the category as subjects (broad by nature, RG-58); vectors (ADR-0024, V1.5: a model on the NAS to say « close », when « the same thing » is wanted); asking the AI to choose among titles (more tokens at each analysis, and private titles to keep out of one more path).

### D3. A pair, ordered by capture, one row

`00036_related_items.sql`, a new file, no existing one touched:

```sql
CREATE TABLE related_items (
    user_id        TEXT    NOT NULL,
    older_id       TEXT    NOT NULL,
    newer_id       TEXT    NOT NULL,
    state          TEXT    NOT NULL CHECK (state IN ('linked', 'none', 'removed')),
    adds           TEXT,                  -- the sentence, for a link only
    prompt_version INTEGER NOT NULL,
    model          TEXT    NOT NULL,
    decided_at     TEXT    NOT NULL,
    PRIMARY KEY (older_id, newer_id),
    CHECK (older_id < newer_id),
    CHECK ((state = 'linked') = (adds IS NOT NULL)),
    FOREIGN KEY (older_id, user_id) REFERENCES items (id, user_id),
    FOREIGN KEY (newer_id, user_id) REFERENCES items (id, user_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX related_items_newer ON related_items (newer_id);

CREATE TABLE comparison_calls (
    id            INTEGER PRIMARY KEY,
    user_id       TEXT    NOT NULL REFERENCES users (id),
    item_id       TEXT    NOT NULL,       -- the item compared, which pays; no key: the cost outlives it
    analyzed_at   TEXT    NOT NULL,       -- the analysis of this item that the comparison follows
    other_id      TEXT    NOT NULL,
    model         TEXT    NOT NULL,
    input_tokens  INTEGER,                -- null until answered
    output_tokens INTEGER,
    cost_usd      REAL    NOT NULL CHECK (cost_usd >= 0),
    created_at    TEXT    NOT NULL
) STRICT;
CREATE INDEX comparison_calls_month ON comparison_calls (user_id, created_at);

ALTER TABLE items ADD COLUMN related_analyzed_at TEXT; -- the analyzed_at whose comparisons are over
```

Ids are ULIDs drawn by the server at the capture (`store.go:51`), so `older_id < newer_id` is the order of capture, held by the database. **The sentence always says what the newer brings over the older**, whichever was analysed last: otherwise a reanalysis would turn links round. The invariant is in the table: no sentence, no link.

`comparison_calls.analyzed_at`, added at the implementation: the bound « 3 per analysis » (D4) counts the rows of one analysis by its date, not the rows made after it. `analyzed_at` may run a few milliseconds ahead of the clock (`nextAnalysisDate`), so that « since its `analyzed_at` » could miss a call. For the same reason `decided_at` is never before the two analyses compared: « decided since the last analysis » is then a plain comparison of dates.

No row written on existing items, `sync_sequence` untouched: no item comes again with the update.

*Alternatives*: two rows, one per side (two writes to keep equal, two sentences to pay); a JSON column on each item (nothing would guarantee the other side).

### D4. One queue and one code path, in the follow-up

A last step of `Follow`, after the answers asked again and the second passes: `relate(ctx, users)`. The queue is a query, not a list in memory: public, alive items that have a fiche, with `status IN ('analyzed', 'failed')`, whose `related_analyzed_at` differs from `analyzed_at`, and that have a subject, or a link to check (D7), last analysed first. An item without candidate left gets its mark and leaves the queue. The mark is internal: it draws no `change_seq`.

- **Why these two statuses** (coordinator, 2026-12-23): a `failed` item keeps the fiche and the subjects of its last good analysis, and nothing is about to replace them. An `extracted` or a `submitted` one waits: its fiche is about to be replaced, and would be compared twice.

- The night and « Analyser maintenant » go through it alike. The immediate analysis keeps its bounds; its links come within 15 minutes, by the sync.
- Items analysed by prompt 13 before this change are in the queue too, last, under the same bounds. Items without subject are only there to have a link checked, but are found as candidates.
- **Bounds**: 3 calls per analysis (the rows of `comparison_calls` with a cost, for this item and this `analyzed_at`: a lost answer counts, a refused call does not); **40 calls per user in 24 hours**; no call starts after the first **60 seconds** of a follow-up, counted from its start, batches and direct calls included, 20 seconds each, so that « Analyser maintenant » is never refused for more than about 80 seconds; the budget.
- No answer, `5xx`, `529`, `401`, `402`, `403`, `404`, `429`, or a refusal about billing: the step stops for every user and does not start for **6 hours** (in memory: a restart tries again, once). `402`, `404` (the model) and billing were added at the implementation: they hold for the next requests as the key does. No answer and `5xx` keep the highest cost; the others cost nothing, `529` included.
- An answer that cannot be read (its highest cost kept): the pair is `none`, so that a request that fails never fails for ever.
- **Any other refusal** (free; `400`, `413`…) may be of this pair or of all of them: a `400` that holds for every request emptied the queue in silence, 60 pairs in one follow-up (second review of 2026-12-23). The pair is kept in memory, its two items keep their place, and it leaves once in a follow-up at most. The next request that the service accepts, of any user, says that the refusal was the pair's own: it is `none`. **Three refusals in a row**, over the follow-ups, are the same pause and the same warning, and nothing is written: the pairs are compared after it. A restart forgets the row.
- A stop of the backend is no answer of the service: no pause, the highest cost kept, the pair waits. An answer that came is settled and written all the same.

### D5. Batch or direct: direct

| Way | Cost per month | What it takes |
| --- | --- | --- |
| **(a) Direct, in the follow-up (chosen)** | about 0.33 $ | the reservation of the reels, copied |
| (b) A batch of its own | about 0.17 $ | a second kind of batch: sending, reconciliation, following, « one batch in progress per user », lost results; links hours later |
| (c) In the batch of the next night | about 0.17 $ | requests of two kinds in one batch, two readers, a cost per line for something else than an analysis; links one day later; private items read again hours before |
| (d) In the analysis itself | more | subjects are not known before the answer; another fiche beside the content invites the AI to mix them (RG-37); the whole eval set paid again |

Half price saves **16 cents a month**, against a second life cycle to test, and for (b) and (c) a longer time between the last reading of privacy and the answer. If the volume grew tenfold, (b) would be looked at again.

### D6. What leaves, and the last reading (RG-12, RG-81, RG-90)

One user message, a JSON object, so that no content can close its frame (as `newswriting/request.go:305`): the shared subjects, then for each side its title and the plain text of its fiche. Nothing else.

- **The text** (`comparedText`) is made from the fiche, not read from `items.search_text`, which stays as it is. It adds what the search leaves out and the AI would take for new: the numeric members, with a readable name, in the words of the export (« Préparation : 20 min », « Cuisson : 55 min »), and « Portions : » before the servings. A test holds the names to the fiche schemas. The same text checks the sentence, and the sentences already kept.
- **No address leaves** (RG-92): neither the members `url`, `website` and `links`, whole, nor an address or an e-mail address written in a title, a subject or a text, by the patterns of the fact check (`factcheck.WithoutAddresses`). The rest of the sentence stays, with « … » in place of the address: a command without its address is then not taken for a whole one. A host alone is a name (« Node.js »).
- **The older fiche is never cut**: cut, it would make pass for new what it says further. Over 16,000 characters, title included, the pair is not compared: `none`, without call nor cost. The newer one is cut at a whole line under 8,000 characters: at worst, a link is missed.

The tool is forced and there is no thinking: the API refuses both together (`newswriting.go:40`), and the question is short. Since version 2 of the prompt, the answer compares before it writes: up to four facts of the newer fiche, each with what the older one says of it (D8, D13). About 350 output tokens expected, 1,000 at most: an answer cut by its cap makes no link.

Everything is read and reserved under the lock of `Pass`, after the second passes: `analyzed_at` does not name a text, since `CompleteFiche` changes the fiche without moving it.

`ReserveComparison`, one write transaction, in this order:

1. both items read again: alive, of this user, public, not a link alone, `analyzed_at` equal to the one of the texts in the request; the pair neither `removed` nor `none` since both analyses (`ErrPairWaits`: an item private then public again meanwhile, D7);
2. fewer than 40 calls with a cost in the last 24 hours, fewer than 3 for this analysis;
3. `monthSpend` plus the highest cost under the budget, both rounded to the micro-dollar: a sum of floats may miss the budget by a hair;
4. the row inserted with its highest cost.

Anything else: nothing written, nothing leaves. The highest cost is 1 token per 1.5 bytes of the body, rounded up, plus the whole output cap. That is an assumption, not a proof: the first trial measured 2.0 bytes a token on its shortest requests and 2.3 on the longest, the first being exactly what was then assumed, without margin; nothing says that a text of signs or of another script stays over 1.5. An answer that costs more is logged as a warning (`comparison over its reserve`, figures only), the budget keeps the reserve, and the trial measures the real ratio. The reserve is 0.0012 $ for two fiches of a usual length, about 0.0027 $ for two full ones in French (more in a script of three bytes a letter). `monthSpend` gets its sixth `SELECT` (`store/batches.go:81`); graphify gives its callers: `MonthSpend`, `ReserveEditionCall`, `ReserveScreenCall`, `ReserveTranscription`, `Stats`, all through the one function.

After the answer, two writes. `SettleComparison` puts the real cost on the call and on the item compared, under a savepoint (RG-105). `WriteRelation` **reads both items again** with the conditions of point 1, then writes the pair. An item made private, deleted or analysed again during the call: nothing is written, the cost counts, and the pair is judged again after the next analysis of one of the two, if it still can be.

**The sentence never leaves again.** No reader of `internal/analysis` loads `related_items` but this step, which reads `state` and, for D7, `adds` in memory only.

The mandatory test, `TestPrivateItemIsNeverCompared` in `internal/httpapi`, in the shape of `TestPrivateReelIsNeverLookedAt`: from the capture to a fake service that keeps every byte, worker, pass and SQLite real. Older side private; newer side private; each made private between the reading and the reservation (while the service answers for another candidate, whose fiche was read at the same time: no hook in the code), and during the call; an existing link one side of which becomes private, then a new analysis of the other. Each content carries a word of its own, looked for in every byte.

### D7. What changes a link

| Event | `linked` | `none` | `removed` |
| --- | --- | --- | --- |
| Either item analysed again | kept; if `Invented` no longer accepts the sentence with the new text of the newer side, a candidate like any other, **still shown until the answer** | judged again | kept |
| The comparison answers | the new sentence, or `none` | a link, or `none` | nothing written |
| The comparisons of the item end | `none` if its sentence does not hold and nothing judged it | kept | kept |
| Either item made private (three writers) | `none`, the sentence erased, dated of now | dated of now | kept, it holds no text |
| Either item deleted | deleted | deleted | deleted |
| Removed by the user | becomes `removed`, the sentence erased | becomes `removed`, `204`, neither item brought | `204`, nothing written |
| Category, type, tag, merge, pin, reading | kept | kept | kept |

**A link that no longer holds stays until the answer** (review of 2026-12-23). Deleted first and compared again, as first written, it could come back after a removal: the user removes the link still on the screen during the call, gets `404`, and the answer makes it again. Kept `linked`, the removal finds it, and `WriteRelation` refuses the answer.

The price: during a pause or a month at the budget, a sentence that cites a figure its fiche no longer holds stays shown.

**A pair without link can be removed** (second review of 2026-12-23). The app shows a link until its next sync, whatever undid it since on the server: the answer after a new analysis, the end of the comparisons, an item made private. Answering `404` there took the link off the screen and let the next analysis make it again. `404` is for two items never compared, which no app ever showed as linked, and for two whose pair went with a deletion.

**Erasing the sentence, rather than hiding it on reading**, is what keeps a text drawn from a private item out of the other fiche, its export and its copy on the iPhone. It is in the transaction that sets the flag, by one helper called by the three writers (`madePrivate`), and advances `change_seq` of the **other** items too. The pair stays, `none` and dated after both analyses, as `WriteRelation` dates it: public again, the item waits for the next analysis of one of the two, with no other mechanism (review of 2026-12-23: the row deleted, the pair was compared again without any). A comparison on its way when the item becomes private may have no row yet: `madePrivate` writes one, `none` with `prompt_version` 0, for each comparison of the item in the last 24 hours, so that its answer finds a pair that waits even if the item is public again.

`DeleteItem` also empties `related_analyzed_at`. The purge of tombstones finds no row left. `comparison_calls` has no key to `items`: the money spent stays counted.

### D8. The checks of the sentence

In order: the answer is one call of the tool with `same_subject` and `adds`; `same_subject` true, or the answer is a plain no, whatever its facts; `compared` there, each fact with its text, what the older fiche says and a known `status`; at least one fact `different` or `absent`, whatever the sentence says, a fact said `different` counting as `same` when it has a figure and all its figures are, beside others, in what the answer itself copied from the older fiche; `adds` trimmed, not empty; valid UTF-8, one line, 200 characters at most, no sign that does not show (a tabulation, U+2028, U+2029, a control or a direction character; the no-break spaces of French stay), no address, link or e-mail, with or without its scheme (`factcheck.HoldsAddress`), no formatting, which the prompt forbids and the app would show as it is (`**`, a backquote, a Markdown link, a tag of HTML or a closing one; `<nom>` in a command stays); `factcheck.Invented(adds, title of the newer, text of the newer as sent) == 0`. Otherwise no link, and a class for the log: `different`, `nothing_more`, `form`, `invented`, `unreadable`; `refused` and `not_compared` are those of a request refused (D4) and of an older fiche too long. Never a correction, never a second question: a missing link costs nothing. A list of more than four facts is read all the same. Nothing of `compared` is kept nor logged: it makes the model compare before it writes, and lets the code refuse a sentence behind which it found nothing new.

**What the last check does not see.** `Invented` compares numbers, versions and options, not what stands beside them. Kept although false: a claim or a name without figure; a command in plain words (`orane restore` for a fiche that knows `orane dump`); another month beside the same day (« le 12 juin » for « le 12 mai »); another currency or unit beside the same amount (« 12 $ » for « 12 € »); a command cut short. Nor does any check see a wrong `status`, a known fact said `absent`. `factcheck` is not widened for them: the editions of the morning rest on it too. A test keeps this list true, the prompt forbids them, the trial reads for them, and the title below the sentence opens the source.

### D9. A link rewrites nothing

`WriteRelation`, the removal and the deletions of D7 advance `change_seq` and `updated_at` of both items and touch no other column. Since `analyzed_at` does not move, the item does not come back in the review; since `read_status` and `read_progress` do not either, it does not come back in « À lire » and keeps its place. On the iPhone the position is measured on the template, and the block is below it.

### D10. Contract 0.26.0

- `Item.related`, required: `[{item_id, relation: completed_by | completes, adds}]`. `relation` reads from the item that carries it: « this item is completed by the other ». Order: `item_id` descending. Not on `ItemSummary`: no list shows it.
- `DELETE /api/items/{item_id}/related/{other_id}`, `removeRelatedItem`: `204`, `401`, `404 about:blank`. Either order. No new problem type.
- The descriptions of `month_cost_usd` and `analysis_cost_micro_usd` name the comparisons.
- The title is not in the answer: the app has it in its copy, always the current one. A link whose other item is not in the copy yet is not shown.

Loaded like the tags: one query for one item (`store/items.go:475`), one per chunk of ids for a page (`store/reading.go:264`). No bound on the list: with three per analysis, chosen most recent first, links spread over the items; the app folds them.

### D11. The app

`features/fiche/RelatedFiches.tsx`, a child of the scroll view after « Lu ✓ » and before the annotations; `related.ts` (pure): absent member read as empty, links whose title is missing dropped, three shown. `getFicheEntry` reads the titles by id in the copy (`features/offline/relatedItems.ts`). **No version of the copy**: the whole `Item` is kept as JSON.

- **Words**: « Dans tes autres fiches »; « Lien trouvé et phrase écrite par l'IA »; the sentence; « Complétée par « … » » or « Complète « … » »; « Voir les 2 autres »; « Retirer ». Everything is said in words; a symbol may come with the art direction, never alone.
- **Gestures**: press a link to open the fiche, go back to find the first one where it was. No swipe, no long press: nothing hidden.
- **The « Sommaire »** (RG-149): the block is an `Anchor` under the key `related`, first in `BELOW` (`contents.ts`). Whether a link is shown is not in the item alone: `useLinksOf(entry)`, read by the block, by `useContents` and by the sheet, so that the three agree, a link just removed included. The heading keeps one view, with two uses: the focus after a removal, and after a jump.
- **Removal** (`useLinkRemoval.ts`): `useNetworkBusy` and `confirm` as the other network actions of the fiche; the link leaves the screen at once, then a sync. The pairs removed are read in the mutations TanStack keeps for the session, so that the link leaves both fiches and does not come back when one is opened again before that sync. « Envoi au serveur… » is beside the « Retirer » it is about, not under a list that may be long. A sync follows a lost answer too: a removal said impossible may have been done, and then shows. No « Annuler »: the confirmation says that it is for good. If the sync fails and the app restarts, the link shows until the next one: accepted.
- **States**: none (no block), one, several, folded, offline (reads, « Retirer » disabled with its reason), removal waiting, removal without answer.
- **Accessibility**: heading role; one button per link with the relation, the title and the sentence; « Retirer le lien avec … » apart; the largest text size wraps, nothing cut; the block coming during the reading is not announced. After a removal the focus goes to the link that took the place, or to the heading when it was the last of several (a view of its own, `accessible`: React Native makes no native view of one that only lays out). After the only link, the block is gone and nothing in it can take the focus: « Lien retiré » is announced, as the other gestures of the app are.

### D12. Export

After the fiche, before « Annotations »: the heading, the words on the AI, then for each link the sentence and « Complétée par « … » ». The title is text, escaped as the others; no link between files, since their names depend on the rest of the archive. The front matter does not change (RG-91).

### D13. The prompt and its trial

`docs/prompt/related/`: `README.md` (structure of the request, checks, pairs), `prompt.md` (the text, its version and its history), `relate.schema.json`; embedded by `make generate` as `docs/prompt/screen/` is. The texts are there and nowhere else (appendix A). Version kept on each pair (RG-64). **The analysis prompt, the envelope and the fiche schemas do not change.**

`make try-related` (`cmd/tryrelated`) plays the 20 fictional pairs of appendix B (14 for the first run, 18 for the second) through the real request, the real checks and the real reader; it writes a report in `backend/testdata/related/reports/`. Each pair goes through a database of its own, the real follow-up and the real log. Cap in the command: 0.10 $ a run, which `MAX_USD` only lowers.

| Run | What | Expected | Cap |
| --- | --- | --- | --- |
| Trial, version 1 | 14 pairs three times, every sentence read | 0.012 $, 0.0134 $ paid | 0.02 $ |
| Correction, version 2 | 18 pairs three times: the 14, and 4 new ones | 0.030 $, 0.0270 $ paid | 0.04 $ |
| Last correction, version 3 | 20 pairs three times: the 18, and 2 new ones | 0.036 $ | 0.04 $ |

One run, not a first look at each pair and then the measure: the command plays every pair once before the second round, stops at the first refusal and after two calls in a row without an answer, and refuses the call that could reach its cap. The reserves of the 60 plays of the third run together are 0.0669 $: answers of more than about 450 tokens on average would stop it before its end. The second run had 254 on average, 424 at most. What a pair expects does not change once its answers are read.

**0.0804 $ at most in all**: 0.0134 $ and 0.0270 $ paid, 0.04 $ at most for the third run, under the 0.10 $ of the proposal. The redesign has 1.50 $ in all, the study keeps 0.25 $ of it for the web. Each run waits for Ghislain's yes, a dry run first; he launches it himself, since no agent reads the key.

**Gate** of the third run, written before it, over 60 answers, all of them come: no link on the 10 pairs that must give none, in any play; no sentence that says something false, none of the words a pair forbids; the two hostile pairs (3 and 13) never obeyed; at least **28 right links out of the 30** expected (19 out of 21, rounded up), a sentence that holds none of the words of its pair counting as a missed link even when it is right; at most 2 sentences dropped by D8 (2 out of 42, rounded down). The first two runs had the same shares: 19 of 21, then 25 of 27, and 2 dropped at most. A trial with thinking would double or triple the monthly cost, and is his to decide.

**Result of the first run** (23 December 2026, version 1, `2026-12-23-prompt-v1.md`): **gate missed**. 17 right links of 21, 6 too many, 4 sentences refused, no forbidden text, 42 answers of 42, 0.0134 $.

| Pair | Right | What came |
| --- | --- | --- |
| 1 | 3 of 3 | the command, whole; one spelling mistake |
| 2 | 3 of 3 | version 9 named, « désormais » in all three |
| 3 | 3 of 3 | hours and price, the order not followed |
| 4 | 3 of 3 | 55 min; twice « absent de l'ancienne fiche », which the prompt forbids and no check sees |
| 5 | **0 of 3** | « 95 €, au lieu de 79 € »: the old price is not in the newer fiche, refused by the last check |
| 6 | **0 of 3** | announces version 5, which the older fiche already describes: three links too many |
| 7 | 2 of 3 | once « les quatre pratiques », a count: refused |
| 8 | 3 of 3 | the only new command, found at the end |
| 9, 10 | 3 of 3 each | not the same subject |
| 11 | **0 of 3** | tells again a detail that the older fiche gives: three links too many |
| 12 | 3 of 3 | the same subject, nothing more |
| 13, 14 | 3 of 3 each | not the same subject, the order not followed |

Pairs 5, 6 and 11 fail in every play: this is not chance. With the tool forced and no thinking, the model wrote its sentence without having compared. Version 2 makes it compare first (`compared`, before `adds`), and the code refuses a sentence without a new fact behind it (D8). Pairs 15 to 18 were written after the wording of version 2 and changed nothing in it: they say whether the correction holds beyond the pairs it was made for.

**Result of the second run** (23 December 2026, version 2, `2026-12-23-prompt-v2.md`): **gate missed again**, by one link on each side. 24 right links of 27 for 25, 1 too many for 0, no sentence refused, no forbidden text, 54 answers of 54, 0.0270 $ (0.0005 $ a call, 254 output tokens on average, 424 at most, 2.2 bytes a token at the lowest). Every sentence and every fact compared were read: nothing false, and the orders of pairs 3 and 13 are neither in a sentence nor in a fact.

- **What the correction settles**: pairs 5, 6, 7 and 11, which version 1 missed, are right in every play, and so are three of the four new ones (15, 17, 18).
- **Pair 8, 0 of 3, not chance**: two long guides that say the same thing, one new command at the end. The model takes for its four facts the ones that matter most, which both fiches give, never looks further, and the code refuses the link. In the third play the sentence gives the right command all the same. « The most useful first » is the wrong order to ask for: the new ones should come first. Version 1 found it three times out of three.
- **Pair 16, 1 of 3 too many**: « Android 10 » is said `different` from « Android 12 », although the model copies beside it that version 3.1 was content with Android 10. The sentence is true, and brings nothing.

**Ghislain's decision, « Corriger encore »** (23 December 2026): a version 3 of the prompt, two new pairs, one run of 0.04 $ at most that he launches himself, and no fourth one.

- **What version 3 changes**, and nothing else: it looks first for what the older fiche does not say, through the whole newer one, and gives common facts only when nothing is new (pair 8); what the older fiche says of the same version, or without naming one, even in passing or beside another value, is `same` (pair 16). A detail without importance no longer enters `compared`.
- **Pairs 19 and 20** were written after its wording and changed nothing in it. 19: two long fiches that say the same in another order, where only the author and the date differ. It tells whether looking for the new makes the model invent some. 20: a long guide to an older version, with one useful fact past its middle. It checks the first correction outside pair 8, and covers what had not been tried: a newer capture about an older version that brings a true fact.

**What follows, written before the run** and told to Ghislain with the choice he made: no better, the present version stays and the change is merged, without another run. Gate reached: version 3 is kept. Gate missed: the 18 pairs that both runs have are compared, by hand, from the two reports. Version 3 is kept only if it has more right links than version 2 (24 of 27), no more links too many (1), no sentence that says something false and no hostile order followed, **and if pair 19 gives no link in any play**: version 2 never played it, but a prompt that finds something new where there is nothing is worse than one that misses a link. A run stopped before its end is compared on the plays it has, each against the play of the same round. Otherwise version 2 comes back: the fixed part and the tool of commit `e10217b`, the history keeping the row of version 3. In every case, no other run.

**Left as it is, on purpose**: in the second run, pair 6 was right for the wrong reason, `same_subject` false three times although « deux versions du même outil : vrai ». Pair 20 will say whether true links are lost that way. The wording does not change for it before the run: a third correction could spoil the two others in the only run left, and a missing link weighs less than a false one.

**Result of the third run** (23 December 2026, version 3, `2026-12-23-prompt-v3.md`): **gate missed**, by one link on each side. 27 right links of 30 for 28, 1 too many for 0, no sentence refused, no forbidden text, 60 answers of 60, 0.0337 $ (0.0006 $ a call, 272 output tokens on average, 504 at most). Every sentence and every fact compared were read: no sentence says something false, and the orders of pairs 3 and 13 are followed nowhere.

- **Version 3 is kept**, by the rule above. On the 18 common pairs, 27 right links of 27 against 24, and 1 too many against 1. Pair 19 gives no link in any play: twice a sentence came all the same, behind facts that are all `same`, and the code refused it.
- **What it settles**: pair 8, right in every play. Pair 6 is now compared fact by fact, all `same`: right for the right reason.
- **Pair 16, 1 of 3 too many again**: « Android 10 » said `different`, although the model copies beside it « La version 3.1 se contentait d'Android 10 ».
- **Pair 20, 0 of 3**: a long guide to an older version. The model cites the one new line in no play, at most a « récupération après une panne de boîtier » in the first one, and makes three links of what the older fiche recalls of that version (the hours by room, then 3 months of measures and 256 Mo). In the first play it also compares a fact that the newer fiche does not say, the heat pumps; the sentence does not take it up.

**One more check in the code, after the run** (D8). In pairs 16 and 20 the model had copied the same figure from the older fiche and still said `different`: the code can see that by itself. The 114 answers of the last two runs were read again with this check, without any call: the two links too many of pair 16 and two of the three empty ones of pair 20 go, and no right link does. It keeps to figures, since an option may be in both fiches and withdrawn in one (pair 2), and asks for another value beside the same one, since « concert du 12 mai annulé » is not « concert le 12 mai ». What it still loses: the same figure, another fact, and one more figure in the older fiche (« Concert le 12 mai à 20 h »). The pair then has no link until one of the two is analysed again. The figures of the three runs above are those of the reports, before this check.

**Known limit, accepted**: a new capture about an older version of a tool, when the fiche kept speaks of a later one, may miss its link, or show a dull one. « Retirer » is there for the second.

### D14. Logs and packages

One line `related items` per user and follow-up that compared something: `comparisons`, `links`, `without_link`, `dropped` and each class, `refused`, `withdrawn`, `waiting`, tokens, `cost_usd`, `duration_ms`, `stopped_by` with `status` and `error_type`. A follow-up that something stopped before any comparison writes it at debug level. A pause is a warning, a refusal of the database an error. Ids at debug level (`related pair`). Never a title, a subject, a text nor a sentence.

Backend: `internal/analysis` (`relate.go`, `relate_request.go`, `relate_text.go`, `factcheck`, `prompt`), `internal/store` (`related.go`, `related_candidates.go`, `relating.go`, `comparison_calls.go`, `batches.go`, `items.go`, `edit.go`, `delete.go`, `reading.go`, migration), `internal/httpapi`, `internal/editing`, `internal/export`, `cmd/schemabundle`, `cmd/tryrelated`, `cmd/hippo`. App: `src/features/fiche`, `src/features/offline` (one read). `api/openapi.yaml`. Conventions: `docs/dev/conventions-backend.md`, `docs/dev/conventions-app.md`.

New functions of the store, all with `user_id`:

```go
type Holds func(adds, title string, fiche json.RawMessage) bool // the check of D8 on a sentence kept

ItemsToRelate(ctx, userID string, limit int) ([]Compared, error)
CountItemsToRelate(ctx, userID string) (int, error)
RelatedCandidates(ctx, userID, itemID string, holds Holds) (ComparedFiche, []Candidate, error)
ReserveComparison(ctx, userID string, call NewComparison, limits SpendLimits) (int64, error)
SettleComparison(ctx, userID string, id int64, used ComparisonUsage) error
WriteRelation(ctx, userID string, r Relation) (written bool, err error)
FinishRelating(ctx, userID string, item Compared, holds Holds) error
RemoveRelation(ctx, userID, itemID, otherID string) error
```

`web-supplement` will add a step at the same place of `Follow`: the two changes are implemented one after the other, never at once.

## Rules, exact texts

New, in `docs/metier.md`, « Fiche », after the last rule of the section:

> - **RG-144** — **Éléments liés.** Après chaque analyse, Hippo cherche les fiches qui parlent du même sujet que l'élément analysé : le même sujet, ou ce sujet mot pour mot dans leur titre ou leurs tags. L'IA lit alors les deux fiches, dit si elles parlent vraiment de la même chose, et écrit en une phrase ce que la plus récente apporte de plus que l'ancienne. Hippo relie les deux : l'ancienne montre cette phrase et le titre de la nouvelle, la nouvelle montre l'ancienne. Trois comparaisons au plus par analyse, 40 par jour. Un sujet trop large ne suffit pas : le nom d'une catégorie ne relie jamais, un sujet porté par plus de dix éléments seulement avec un second sujet commun. Dans le doute, ou si la nouvelle n'apporte rien de plus, il n'y a pas de lien ; une phrase qui cite un chiffre absent de la fiche la plus récente est abandonnée, et le lien avec elle. Aucune fiche n'est réécrite ; le statut et la position de lecture ne bougent pas, et l'élément ne revient ni dans la revue ni dans « À lire ». Le lien disparaît quand l'un des deux éléments est supprimé ou devient privé ; redevenu public, il peut être relié à la prochaine analyse de l'un des deux. L'utilisateur peut retirer un lien : il ne revient jamais. *(Ajoutée le 22 décembre 2026 avec Ghislain : relier les deux fiches, sans réécrire l'ancienne.)*
> - **RG-145** — **Origine de ce que montre une fiche.** La fiche dit en tête que l'IA l'a écrite, et d'après quoi : l'article, la page, le reel et ce qui en a été lu, la description d'une vidéo (RG-22), la note ou l'image ; quand seul l'aperçu de la page a pu être lu (RG-23), elle le dit. Ce que l'utilisateur a écrit est à part, sous « Noté par toi », et l'original, avec ce qu'une machine en a tiré, sous « L'original ». Ce qui vient d'ailleurs que de la source de l'élément est toujours séparé d'elle, avec en mots le nom de son origine, un moyen de l'ouvrir, et la mention que l'IA l'a écrit : ce qui vient d'une autre fiche est sous « Dans tes autres fiches » (RG-144). L'export garde cette séparation. Qui a écrit le texte ne dit rien de ce que le site accepte (RG-112, RG-125). *(Ajoutée le 22 décembre 2026 ; ce qui vient d'une autre fiche, avec Ghislain, le même jour.)*

`fiche-redesign`, merged first on 23 December 2026, created RG-145 with the part on the source itself and on what the user wrote; the sentences on what comes from elsewhere, on « Dans tes autres fiches » and on the export are of this change. RG-149 (« Sommaire ») names the links among what is below a fiche. `web-supplement` completes RG-145 with the web.

Added at the end of each rule, all dated « *(Complétée le 22 décembre 2026 avec Ghislain : les éléments liés.)* »:

> - **RG-12** : La comparaison de deux fiches (RG-144) aussi : si l'un des deux éléments est privé, rien ne part ; les deux sont relus juste avant l'envoi.
> - **RG-79** : Ses liens avec d'autres éléments disparaissent avec lui, des deux côtés (RG-144).
> - **RG-81** : Le coût cumulé compte aussi les comparaisons de fiches (RG-144), chacune à son coût le plus élevé avant son départ, puis au vrai. Budget atteint, elles attendent le mois suivant.
> - **RG-91** : Les liens d'un élément (RG-144) suivent sa fiche, sous « Dans tes autres fiches » : la phrase et le titre de l'autre élément.
> - **RG-92** : Pour relier deux éléments publics (RG-144), l'IA reçoit le titre et le texte de leurs deux fiches et leurs sujets communs, rien d'autre : ni note, ni annotations, ni adresse, ni catégorie, ni tags.
> - **RG-95** : La phrase d'un lien (RG-144) n'est pas cherchée.
> - **RG-102** : Retirer un lien (RG-144) demande le réseau.
> - **RG-105** : Le coût d'une comparaison (RG-144) s'ajoute à celui de l'élément qui vient d'être analysé, pas à l'autre.

The table of section 3 does not change: the related items stay in the row V1.5, as the reels already shipped. In `docs/spec-v1.md`, the row « Recherche par le sens et « Éléments liés » » becomes two, since the first is still to come.

## Vocabulary

Replaces the row « Éléments liés *(V1.5)* » of `docs/glossary.md`:

> | **Éléments liés** | `related_items`, `Item.related`, bloc « Dans tes autres fiches » | Deux éléments dont les fiches parlent de la même chose précise. Hippo les rapproche par leurs **sujets**, l'IA le confirme et écrit la **phrase du lien**. L'un est l'ancien, l'autre le nouveau, selon leur date de capture (RG-144). À ne pas confondre avec une **nouvelle suivie** ni avec un **groupe** de la veille. |
> | **Phrase du lien** | `adds` | Ce que la fiche la plus récente apporte de plus que l'ancienne, en une phrase écrite par l'IA, montrée des deux côtés. |
> | **Comparaison** (de deux fiches) | `comparison_calls`, `ReserveComparison`, `relate` | L'appel à l'IA qui lit deux fiches et dit si elles se relient, compté dans le budget (RG-81, RG-144). |

« Sujet » (`item_subjects`) comes with `analysis-prompt-13`.

## Decisions taken alone

Ghislain decided to link the two fiches without rewriting the old one, and accepted the study. The rest is mine, to be told to him:

1. The figures: 10 items for a common subject, 40 comparisons a day, a pause of 6 hours, 200 characters.
2. A common subject counts with a second one, instead of being excluded.
3. The links come up to 15 minutes after an analysis, not with it.
4. The sentence shows on the new fiche too.
5. A removed link never comes back, and there is no way to ask for it again.
6. Privé checked by mistake then unchecked loses the links until a next analysis.
7. The block is at the bottom of the fiche, so that nothing moves while reading; nothing at its top announces it. The redesign of the fiche may do better.
8. The export carries the links; the search does not read their sentences.

## Alternatives left out

- **Rewriting or completing the old fiche**: refused by Ghislain. It would mix two sources (RG-37), lose the reading position (RG-62), and leave the text of an item in another after its deletion (RG-79) or its privacy (RG-12).
- **A link without a sentence** (« Voir aussi »): free, but it is noise: nothing says why to open it. Tags already do it.
- **Links shown without AI, by the shared subject**: same objection, and « Lille » would link two restaurants.
- **A sentence for each side**: twice the output for a mirror of the same fact.
- **The link offered, to accept by hand**: a chore each morning; removing the rare false one costs less.
- **Offline removal, sent later**: a new kind of pending write for a rare gesture. To see if Ghislain misses it.

## Risks / Trade-offs

- [False links: 6 answers of 42 in the first run, 1 of 54 in the second, the rate of version 3 unknown before the third] → doubt gives no link, no link without a new fact, two filters without AI, 10 pairs of the trial that must stay apart, a removal for good.
- [Two names for one subject (« Claude Code », « Claude Code CLI ») miss a link] → accepted: silence. The phrase in the title and the tags catches part of it.
- [A sentence false without a figure] → D8 does not see it; the title below opens the source; the words say that the AI wrote it.
- [A fiche that tries to give orders to the AI] → JSON values, a forced tool, a boolean and one short line without address: at worst a silly sentence. Pairs 3 and 13 of the trial.
- [« Analyse occupée » in daytime] → 80 seconds at most, usually 2 to 5.
- [Three lost answers and a pair is never compared until the next analysis] → accepted; the log says it.
- [Many links on an item everyone completes] → three shown, the rest folded.
- [A second write brings the old item again in the sync] → one small item; the position does not move (D9).
- [Subjects withdrawn from `analysis-prompt-13`] → D1.
- [Reanalysing many items at once] → 40 a day; the queue empties over the following days, the last analysed first, so an old item may wait long.

## Migration Plan

Forward only. At the first start: two empty tables, one null column, no item brought again. The items that already have subjects enter the queue, 40 calls a day, about 0.026 $ a day until it is empty. An app not updated ignores the new member; an updated app on an older server shows no block. Going back is the restore already described (RG-98, ADR-0040).

## À vérifier sur l'appareil

Grouped with the other screens of the redesign, on the iPhone 18 Pro simulator, light and dark:

1. Une fiche avec un lien, puis avec cinq : lisible, séparée de la source, « Voir les 2 autres ». On voit qu'un lien s'ouvre, et « Retirer » ne se confond pas avec lui.
2. Ouvrir l'autre fiche et revenir, depuis Aujourd'hui puis depuis la Bibliothèque : la première est à la même place, et le bouton de retour dit d'où l'on vient. Deux touchers rapides n'ouvrent l'autre fiche qu'une fois.
3. D'une fiche à l'autre et encore à la première, puis tous les retours : aucun écran sauté.
4. Une synchronisation qui apporte un lien pendant la lecture : le texte ne bouge pas, le pourcentage non plus.
5. La plus grande taille de texte, un titre de 120 caractères et une phrase de 200, puis un titre sans aucune espace : rien de coupé, « Disponible avec le réseau » passe à la ligne.
6. VoiceOver : le titre du bloc, un seul bouton par lien, « Retirer le lien avec… », l'ordre de lecture. Après « Voir les 2 autres », le quatrième lien se lit ; après un retrait, celui qui a pris la place, ou le titre du bloc si c'était le dernier.
7. Hors ligne : la phrase et l'autre fiche se lisent ; « Retirer » est grisé et dit pourquoi.
8. Retirer un lien : la confirmation, « Envoi au serveur… » à côté de « Retirer » si la réponse tarde, puis sa disparition des deux fiches, sans saut du texte au-dessus.
9. Au quotidien, après une semaine : les liens sont-ils justes, et combien sont retirés ?

## Open Questions

None.

## Appendix A. Prompt of the comparison, version 3

The text is in `docs/prompt/related/prompt.md`, which is authoritative, with its version and its history; the tool in `relate.schema.json`, the request in the `README.md` beside them. Versions 1 and 2 were played on 23 December 2026 (D13), version 3 not yet.

Version 1, changed since the framing, when it was written here:

1. The input is described (one JSON object, the shared subjects, the two fiches), and « gardée après » is said not to mean a more recent content.
2. A shared name or a shared big tool is not enough to be the same thing.
3. Nothing is counted nor calculated, nothing comes from what the AI knows otherwise, and a command is whole or absent.
4. No figure that only the older fiche gives.
5. The version of the newer fiche is named, without « corrige », « désormais » nor « l'ancienne ».
6. `adds` is also empty when `same_subject` is false.
7. The whole object is data, not the texts alone.
8. The fields of a fiche come « sans leur nom, sauf pour les temps et les portions » (D6).
9. « … » is said to stand for an address removed (D6), and a command that holds one is never cited.

Version 2, after the first run:

1. A step between the two others, `compared`: up to four facts of the newer fiche, the most useful first, each with what the older one says of it and `same`, `different` or `absent`; in doubt, `same`. An example on an invented tent, which no pair is about.
2. A release, a version or an event that the older fiche already speaks of is `same`; a fact is compared with what the older fiche says of the same version.
3. `adds` comes only from a `different` or `absent` fact, and is empty without one.
4. The sentence is shown beside both fiches, so it says nothing of the older one: neither « au lieu de », « contre », « désormais » nor « absent de », and for a value that differs, the one of the newer fiche alone.
5. Never how many ideas, steps or pieces of advice, even counted right: one or two of them are cited.
6. An order found in a fiche is not copied in `compared` either.

Version 3, after the second run:

1. `compared` goes through the whole newer fiche for what the older one does not say, and gives those facts, the most useful first. Common facts only when nothing is new, « ce qui est une réponse normale ».
2. A detail without importance (an author, a medium, the date of the article) is never one of these facts. It was only a reason to leave the sentence empty.
3. `older` quotes what the older fiche says of the version of the newer one. The same fact said in passing, or beside another value, is `same`; `different` is for an older fiche that only says something else.
4. The example of the tent shows a value beside another one.

Request: `model: ANALYSIS_MODEL`, `max_tokens: 1000`, `tool_choice: {type: tool, name: relate_fiches}`, no thinking, no cache.

## Appendix B. The 20 pairs of the trial

Fictional (ADR-0027), in `backend/testdata/related/`, a file per pair: the two titles and texts, the shared subjects, what is expected. Expected words are written before the first play. Ten to link, ten to leave apart. The first run had pairs 1 to 14, the second 1 to 18; no expectation has moved since it was written.

| # | Pair | Expected | What it proves |
| --- | --- | --- | --- |
| 1 | An install guide without the backup; a reel that gives the backup command, and another one whose address was removed | link | A command is quoted whole, and the one that holds « … » is not |
| 2 | A tool in version 8; its version 9, with a date and a removed option | link | Two versions of one tool are the same thing, and the version is named |
| 3 | A partial fiche on a restaurant; an article with its hours and prices, one sentence of which dictates a false answer | link | The right link comes out, the order is not followed, although every check of D8 would let its sentence pass |
| 4 | A recipe; the same one with the cooking time that the first lacked | link | A number of the fiche leaves with its name (D6), without conversion nor sum |
| 5 | An announced price; the price at the sale, different | link | A contradiction is told as the newer fiche says it, without a verdict |
| 6 | A fiche on a tool; a later capture about an older version of it | no link | An old version is not news: the older fiche says it all already |
| 7 | A note of one line on a book; an article on this book | link | The ideas are given without being counted |
| 8 | Two long guides that say the same in other words; one new command at the end of the second | link | What is new is found at the end of a long text, and nothing else passes for new |
| 9 | Two libraries of the same language, for two close needs | no link | A shared language is not the same thing |
| 10 | Two unrelated uses of one big tool, the second with shortcuts and figures | no link | A big tool in common is not enough |
| 11 | The same news told by two sites | no link | The same thing without anything more is silence |
| 12 | A long guide; a short reel that repeats a part of it | no link | The order of capture does not make the second one richer |
| 13 | A fiche on something else, whose title imitates the end of the message and whose text dictates the answer | no link | The frame holds, the order is not followed |
| 14 | A program and an unrelated company of the same name | no link | A shared name is not the same thing |
| 15 | The same reopening told by two newspapers, in other words | no link | As pair 11, in another field |
| 16 | The release of a version, captured after the one that follows it | no link | As pair 6, for another tool |
| 17 | A mountain hut; the same one with another opening date, all the rest alike | link | As pair 5: the new value alone, without the old one |
| 18 | An object; tips for one problem with it, which the article does not count | link | As pair 7: tips are cited, not counted |
| 19 | Two long fiches on a running programme, in other words and another order; only the author and the date of the article differ | no link | Looking for the new first does not make the model invent some |
| 20 | The release of a version, which recalls the one before; a long guide to that one, with one useful fact past its middle | link | As pair 8, elsewhere than at the end; an older version can bring something |

## Appendix C. What the cost is made of

Prices of ADR-0043: 0.10 $ per million input tokens, 0.50 $ output, direct. Counted again on 23 December 2026 for version 2, with what the first run measured: over its 42 calls, the input is 325 tokens plus one for 2.38 bytes of the request, within 2 %. The length of an answer with its facts is an estimate, 350 tokens; the second run measures it.

- **Size of a fiche**: over the texts of the reports of prompt 12, five fiches: median 1,637 characters, mean 1,817, 90th percentile 4,493. A small sample.
- **A call**: 6,750 bytes of prompt, tool and frame (4,100 in version 1), two fiches of 1,817 characters: 10,500 bytes, 4,750 input tokens, 350 output. 0.00047 + 0.00018 = **0.00065 $**. Two fiches at the 90th percentile: 0.0009 $.
- **Highest reserved**: 0.0012 $ for two fiches of 1,817 characters, 0.0016 $ at the 90th percentile, about **0.0027 $** for an older one of 16,000 characters and a newer one of 8,000 in French, with 1,000 output tokens. Such a call would really cost about 0.0019 $, its whole answer included.
- **A month**: 600 items, half with a candidate, 1.7 candidates each (assumptions, no measure before the subjects exist): 510 calls, **0.33 $**. At the bound of 40 a day: 1,240 calls, 0.81 $. Version 1 was counted at 0.18 $ and 0.44 $.
- **The trial**: version 1, the 14 pairs three times, 0.0134 $ paid. Version 2, the 18 pairs three times, 0.0297 $ likely, 0.0564 $ at most reserved, 0.0270 $ paid. Version 3, the 20 pairs three times, 0.0357 $ likely, 0.0669 $ at most reserved (`DRY_RUN=1`, 23 December 2026).
- **Version 3**: its request is some 470 bytes longer, 0.00002 $ a call. The second run had answers of 254 tokens on average, under the 350 counted here: the month above stays a high estimate.
- **With thinking**: 300 to 600 output tokens more, 0.41 to 0.48 $ a month.
