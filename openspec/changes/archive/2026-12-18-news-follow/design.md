# Design

## Context

See `proposal.md` for the why and the six decisions of Ghislain. What the code gives on 2026-12-18 (`main` at 7b92e62, migration 00026, contract 0.17.0, ADR-0047):

- **The edition** (`internal/edition`): `Maker.makeFor` reads the facts, the candidates, `ToldStories` (two days) and the topics, then `try.run`: `askSites`, `sort` general, `sort` tech (told the general headlines), `prepare` + `write` general, `prepare` + `readPages` + `write` tech, `shorten`, `storiesOf`. `SaveEdition` writes everything in one transaction, or nothing. A try that the AI leaves silent before 6:00 is postponed (`errPostponed`) and saves nothing.
- **The sorting** (`events.go`): `tie` makes events of the answer, `hasNews` decides whether one may enter, `generalNews` keeps 10 by importance and media, `techWatch` 2 per topic and 10 in all. `SortRequest.Keep` orders what is kept when a request is too long: only the tech watch has one (`byTurns`).
- **The writer** (`internal/newswriting`): `sortBody` and `writeBody` build the JSON message; `readSorting` and `readTexts` read the answer with `encoding/json/v2`; `check` removes a sentence for its form, a link, no source, a forecast, or a figure its sources do not hold. `told` is never a source.
- **An event has no identifier** in the contract: `general` and `tech` are arrays, an event is its place in one. `edition_stories` has `UNIQUE (edition_id, section, position)`.
- **Everything of an edition cascades** with `editions` after 30 days (`PurgeEditions`, called at start and before the nightly backup by `cmd/hippo/maintenance.go`).
- **The app**: `StoryText` draws an unfolded event and ends with `KeepRow`; `EditionView` draws the sections, then the end; `EditionBlock` draws « Matins précédents » and « Régler ta veille ». The copy (`offline/schema.ts`, version 5) holds the editions as JSON bodies; the queue (`queue/queueSchema.ts`, version 4) holds the item writes, the finishes (`EditionReads`), the shopping changes and the captures; `replay.ts` sends them in that order.
- **Names already taken**: « suivi » is the follow-up of a batch (`Pass.Follow`, glossary « Suivi du batch ») and « thème suivi » (`topic`). See « Vocabulary ».
- **The fixed parts of the prompts**: sorting 4,511 bytes, writing 7,223 bytes, 8,000 at most (`cmd/schemabundle/edition.go`, `maxEditionFixed`).

## Goals / Non-Goals

**Goals:** follow an event in one gesture, offline too; on the morning of a new fact, its next step at the top of the edition with what the media disagree on and what was known before; a thread that outlives the editions; nothing private, nothing of a link-only article and no identifier of the database sent to the AI; the counters of a follow changed only with the edition that decided them.

**Non-Goals:** those of the proposal.

## What it touches

- **Go**: `internal/store` (migration, new `follows.go`, `editions.go`, `editions_read.go`), `internal/edition` (`edition.go`, `try.go`, `events.go`, `writer.go`, `turns.go`, new `follows.go`), `internal/newswriting` (`request.go`, `answer.go`, `checks.go`, `newswriting.go`, `prompt`), `internal/httpapi` (new `follows.go`, `editions.go`, `problem.go`), `cmd/hippo/maintenance.go`, `cmd/tryedition` (`main.go`, `replay.go`, `record.go`, `report.go`, `estimate.go`).
- **`api/openapi.yaml`**: new operations `listFollows`, `getFollow`, `followEvent`, `changeFollow`; new schemas `FollowList`, `FollowHead`, `Follow`, `FollowStep`, `FollowOrigin`, `NewFollow`, `FollowChange`, `EditionFollow`; changed `Edition` (`followed`, `followed_quiet`), `EditionStory` (`follow`), `EditionSentence` (`kind`); the conventions (identifiers: a follow is a ULID chosen by the app) and the meaning of `news-limit` and `ai-refused`; a new tag `follows`; next minor version.
- **Prompts** (through `prompt-engineer`, D6 to D8): `docs/prompt/edition/sort-prompt.md` version 2, `sort-general.schema.json`, `sort-tech.schema.json`; `write-prompt.md` version 4, `write-events.schema.json`; `docs/prompt/edition/README.md` (requests, answers, checks, trial). The paid trial (D15) before anything ships.
- **App**: new `features/follow` (`FollowRow`, `FollowsScreen`, `ThreadScreen`, `follows.ts`, `texts.ts`), routes `app/(tabs)/(today)/follows/index.tsx` and `follows/[id].tsx`; `features/edition` (`StoryText`: one line for `FollowRow`; `EditionView`: « Tu suis »; `EditionBlock`: the line « Nouvelles suivies »; `stories.ts`, `texts.ts`; new `StepText`, `Disagreement`); `features/offline` (`schema.ts` version 6, new `follows.ts`, `useFollows.ts`, `sync.ts`, `editions.ts`, `replay.ts`, `queue/queueSchema.ts` version 5, new `queue/FollowWrites.ts`).
- **Migration**: one new file, `00027_news_follow.sql` (D2, D10, D11); the number is checked again just before the merge.
- **ADR**: one new, ADR-0048 (D2), written by task 1.1.
- **Dependencies, configuration, `infra/`**: unchanged.

The other session that redesigns « Aujourd'hui » is told of the files of `features/edition` touched here: `StoryText.tsx` (one line), `EditionView.tsx`, `EditionBlock.tsx`, `stories.ts`, `texts.ts`, and the new `StepText.tsx` and `Disagreement.tsx`. `FollowRow` lives in `features/follow` and takes everything it needs by its props: it moves with `KeepRow`.

## Decisions

### D1. A follow is a row of its own, named by the app

A follow is not an item (ADR-0041 holds for it as for an article): it lives in `follows`, outside the items API, the sync, the search, the export and the nightly batch. Its identifier is a **ULID chosen by the app**, like a line of the shopping list: the app can stop or take up again, offline, a follow that the server has not answered yet, and the identifier is the key that makes a replayed gesture apply once. The same identifier of another user is another follow (RG-90).

*Alternative (the starting idea)*: an integer of the server and a `client_id` for the replay. An offline « Ne plus suivre » after an offline « Suivre » would have no identifier to name: the queue would have to rewrite its waiting writes once the creation is answered.

### D2. The thread is a copy, one JSON row per step (ADR-0048)

```sql
-- 00027_news_follow.sql (sketch; the comments of the real file follow 00023)
CREATE TABLE follows (
    seq             INTEGER PRIMARY KEY,
    id              TEXT    NOT NULL,                        -- ULID chosen by the app (D1)
    user_id         TEXT    NOT NULL REFERENCES users (id),
    origin_date     TEXT    NOT NULL,                        -- the event followed (D3)
    origin_made_at  TEXT    NOT NULL,
    origin_section  TEXT    NOT NULL CHECK (origin_section IN ('general', 'tech')),
    origin_position INTEGER NOT NULL CHECK (origin_position >= 1),
    title           TEXT    NOT NULL CHECK (length(title) >= 1),  -- shown title of its last step
    created_at      TEXT    NOT NULL,
    last_step_date  TEXT    NOT NULL,
    steps           INTEGER NOT NULL CHECK (steps >= 1),
    quiet_mornings  INTEGER NOT NULL DEFAULT 0 CHECK (quiet_mornings BETWEEN 0 AND 14),
    stopped_at      TEXT,
    stopped_by      TEXT CHECK (stopped_by IN ('user', 'quiet')),
    CHECK ((stopped_at IS NULL) = (stopped_by IS NULL)),
    UNIQUE (user_id, id),
    UNIQUE (user_id, origin_date, origin_section, origin_position),
    UNIQUE (seq, user_id)                                    -- target of the composite keys
) STRICT;

CREATE TABLE follow_steps (
    user_id    TEXT    NOT NULL,
    follow_seq INTEGER NOT NULL,
    date       TEXT    NOT NULL,                             -- Paris day of its edition
    body       TEXT    NOT NULL CHECK (json_valid(body)),
    PRIMARY KEY (follow_seq, date),                          -- one step a morning
    FOREIGN KEY (follow_seq, user_id) REFERENCES follows (seq, user_id) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;
```

The body of a step is what the edition held of the event that morning: the title the AI wrote (`""` without any), the section, the importance, the name of the topic, the sentences with their kind and the positions of their sources, and the articles with their media, title, link, publication date and `link_only`. It is written once, read whole, never searched nor changed: a JSON row is the copy, and four tables mirroring `edition_stories`, `edition_articles`, `edition_sentences` and `edition_sentence_sources` would only copy rows that the code checked when the edition was saved. Go builds it from a `store.EditionStory` already saved, and reads it back into the same type: one shape, checked once by `SaveEdition`'s rules. `json_valid` is built into the SQLite of the pinned driver (`modernc.org/sqlite v1.64.0`, SQLite 3.54.1 per news-keep design): unverified on that build, a migration test proves it.

`follows.title`, `last_step_date` and `steps` are written with each step: the list reads no JSON, and `steps` is the version the app compares (D13).

*As built (tasks 1.3, 2.1)*: the unique key of the origin holds `origin_made_at` too, `UNIQUE (user_id, origin_date, origin_made_at, origin_section, origin_position)`: an edition made again is another edition (D3), and the lookup of « the same event under another `id` » (D4) matches the four values. An index `edition_story_follows (follow_seq)` serves the `NOT EXISTS` of the purge and the check of `NO ACTION`. The body of a step holds `title`, `section`, `importance`, `topic`, `topic_name`, `sentences` (`text`, `kind`, `sources`) and `articles` (`media`, `title`, `url`, `published_at`, `link_only`): neither the name of the source nor the normalised link, which the thread never shows. `store.encodeStep` writes it, `decodeStep` reads it back into a `store.EditionStory`. `store.EditionSentence` gains `Kind` now, read and written in `edition_sentences.kind` (`""` saved as `fact`), because the copy of a step carries it.

*Alternative*: keep the editions that hold a step beyond 30 days. A thread would then hold the whole edition of each of its mornings, and RG-124 would have two kinds of editions.

**ADR-0048** (« Une nouvelle suivie garde sa propre copie de ce que les éditions en ont dit »): Context, the decision Q4 of Ghislain, this table, the consequences (a thread lives as long as its follow plus 30 days, in the backups until they are erased; the exception to RG-124; one more place to purge), the alternatives above.

### D3. An event of an edition is named by its day, its making, its section and its place

`POST /api/follows` takes `{id, date, made_at, section, position}`: `position` is the place of the event in the array `general` or `tech` that `getEdition` answered, from 1. The server finds that edition of the user, checks `made_at` (an edition made again after a restored backup is another one, and a queued gesture must not follow the event that now has its place), then takes the event at that place among the events of its section that are no next step (D5). Anything else answers `404 about:blank`, another user's edition included (RG-90).

*Alternative*: an identifier on `EditionStory`. The editions already in the copies have none and would have to be asked again (news-keep D11), and the integer of the database would leave the NAS for nothing.

### D4. The gestures: follow, stop, take up again

- `followEvent` (`POST /api/follows`): `201` with the head of the new follow, its thread holding one step, the event copied (D2). `200` with the follow, unchanged, when `id` is known to the user: a replay. `200` with the existing follow when the event is the origin of one of the user's follows, under another `id` (two iPhones): taken up again when it was stopped, as a second « Suivre » means. `409 ai-refused` when every article of the event is `link_only` (RG-112, RG-121): the meaning of the type gains « or every medium of an event refuses it: it cannot be followed (RG-128) ». `409 news-limit` when the user already follows 10 events: the type gains « or 10 events are followed (RG-128) ». Both reuse a type whose words already say it; the app tells them apart by the route.
- `changeFollow` (`PATCH /api/follows/{follow_id}`): `{stopped: true}` stops it, by the user, now; `{stopped: false}` takes it up again: `stopped_at`, `stopped_by` and `quiet_mornings` cleared, `409 news-limit` at 10 active. The same state again changes nothing and answers `200`: a replay. `404` for an unknown, deleted or another user's follow.
- The count of 10 and the checks are made in the transaction that writes, so two iPhones cannot pass it together (SQLite serialises the writers).
- `400 about:blank` for a body that breaks the contract (strict JSON, an `id` that is no ULID, a section unknown, a position below 1).
- *As built (task 2.1)*: in the transaction, in this order: a known `id` (`200`, before anything is read of the edition, as « whatever it says »), the edition, its `made_at` and the event (`404`), the same event under another `id` (`200`), the media (`409 ai-refused`), the count (`409 news-limit`), then the writes.

A follow is never deleted by the user: « Ne plus suivre » stops it, and it is deleted 30 days later (D11).

### D5. What the API answers of the follows and of the steps

- `listFollows` (`GET /api/follows`): the heads of every follow of the user, active and stopped, without their thread: `id`, `title`, `started_on` (date of the first step), `last_step_on`, `steps`, `quiet_mornings`, `stopped_at`, `stopped_by`, `origin` (`date`, `made_at`, `section`, `position`). Not paginated: 10 active, and the stopped ones of 30 days.
- `getFollow` (`GET /api/follows/{follow_id}`): the head and `thread`, its steps the latest first, each with `date`, the title to show (the one written, else the one of its first article), `sentences` (`EditionSentence`, with `kind`) and `articles` (`EditionArticle`).
- `Edition.followed`: the next steps of that morning, apart from `general` and `tech`, those sorted in the general news first, each in its order. `general` keeps its 10 at most and `tech` its 10, as the contract says today: the positions D3 uses are those of these arrays. In the database, the steps are written after the other events of their section, and the read takes them out by their link (D11).
- `EditionStory.follow`: `null`, or `{id, since, previous}` on a step: the follow it continues, the date of its first step, and `{date, title}` of the step before this one in the thread, or `null`. Read from the thread when the edition is read: a step is only ever added after the others, so the answer of a kept edition does not change.
- `EditionSentence.kind`: `fact` or `disagreement`.
- `Edition.followed_quiet`: how many of the events followed when the edition was made had no next step that morning; `0` when none was followed; `null` when the AI could not look for all of them (D10). The editions made before the update answer `0`.
- All four with `Cache-Control: no-store`, as the editions.

*As built (task 1.2)*: `previous` is a named schema, `PreviousStep` (`date`, `title`): a nullable inline object would break the rule of the contract on nullability; the enumerations are named too, `EditionSection`, `EditionSentenceKind` and `FollowStopper`. `Follow` repeats the members of `FollowHead`, beside `thread`, as `Item` does those of `ItemSummary` (the contract has no `allOf`). `listFollows` answers the latest made first. The `instance` of every problem of the follows is `/api/follows`, never a path that holds an identifier; an identifier in the path that is no ULID answers `404`; a `null` body of `followEvent` or `changeFollow` answers `400` (its zero value would be a gesture: `{stopped: false}` takes a follow up again). Until task 4.8, `getEdition` answers `followed` empty, `followed_quiet` 0 and `follow` null.

A server older than the app answers neither `followed` nor the follows routes: the app offers no « Suivre » on an edition without `followed` (D14), and a `404` of `listFollows` leaves the copy as it is.

*Alternative*: keep the steps in `general` and `tech` with a mark. An old app would still show them, but every count of the new one (the 10, « Voir les N autres », the empty section) would have to leave them out, and an old app cannot follow anything: it has no step to show.

### D6. What the sorting is told of a follow

Each sorting request gains `followed`, in both sections (a flaw followed from Ta veille may come back in the general news):

```json
"followed": [
  {"id": 1, "title": "…", "sentences": ["…"]},
  {"id": 2, "titles": ["…"]}
]
```

- `id`: a number of the request, from 1, never `seq` nor the ULID.
- The last step of each follow active when the try starts. Its `title` and `sentences` are the text the AI wrote, facts and disagreements: Hippo's own text, from articles that accepted the AI that morning.
- **A step without any text** (followed from an edition of titles, or whose writing failed): `titles`, those of its articles that were not `link_only` that morning **and** whose site lets the AI read the page this morning, asked through the `Sites` of the try (cached by host): an edition without the AI marks only the sources (news-keep D4), so a page that refused may not be marked. A follow left with nothing to send is not sent, and is not counted that morning (D10). *As built (verify, 18 December 2026, decided by the coordinator after RG-128, « seuls comptent les matins où l'IA a pu chercher la suite de toutes les nouvelles suivies »)*: such a follow makes the whole morning unlooked: no follow gains a quiet morning, and `followed_quiet` is `NULL`.
- Never the title of an article `link_only`, and never the shown title of a step without a written one: it is the title of its first article, which may be one.
- The tech watch is not told the follows that the general news continued (D7). Their next step is already in its `told`, by its headline.
- The answer may name `follows` on an event: the number of one of them. The form of that member (absent, `null` or required) is the prompt engineer's, measured by the trial. A number the request does not hold is ignored.

*As built (tasks 4.2, 4.3)*: an article of a step without text is also left out when its host is now the one of a link-only source of the user, or of a page such a source announced (`store.ActiveFollows`, by `hostOf`, without « www. »): the step only knows whether the article was link-only that morning, and a source marked link-only later, by the user or the catalogue, would otherwise see its titles leave (RG-112). The `robots.txt` of the other ones are read in `askSites`, after those of the articles and before the line « news edition sites », which counts them. The numbers start at 1 in each request: the tech watch, told fewer follows, numbers them again. `edition.Followed` carries `title` and `sentences`, or `titles`, and the JSON omits what is empty: no `followed` at all for a user who follows nothing. A `follows` that is absent, `null`, not a number or below 1 counts as none. The titles of a step without text are asked of the `Sites` of the try once its rules are read (`followedOf`), and a site that cannot answer refuses.

### D7. What makes a next step

In `tie`, an event that names a follow is a candidate next step. Then, section by section:

- It enters when `hasNews` says so, whatever its number of media (RG-129): one medium is enough. An event whose articles were all set aside, as already told or as price forecasts, does not enter, as today.
- It takes neither one of the 10 places of the general news nor one of the 2 places of a topic: `generalNews` and `techWatch` receive the events without the steps. In the tech watch its topic is kept when the request held it, dropped otherwise; the step still enters.
- One step per follow and per morning: the first event that names a follow in the general news; in the tech watch, the first event naming one that the general news did not continue. A second event naming the same follow is an ordinary event, with the rules of its section.
- Its importance, in the general news, is judged as for any event.
- `try` keeps the steps beside `general` and `tech` (`[]*event` with the follow), writes them with their section (D8), and `storiesOf` gives `EditionStory.Follow` (the `seq`) to `SaveEdition`.

*As built (task 4.3)*: « the first event that names a follow » is the first, in the order of the answer, that names it **and has something new** (`nextSteps`): an event of the answer all set aside does not keep a later one from being the step, so the order of the events of the answer loses no step. The sorting prompt asks the AI to mark the event that moves the story most, once; the code does not judge that, it only keeps the first one that may enter. An event whose articles all went to an earlier event of the answer is not made, and its mark goes with it, as today.

### D8. The writing of a next step

- The step is an event of the writing request of its section, after the others, with `"previous": {"title": "…", "sentences": ["…"]}`: the last step as D6 gives it (its text, or its titles). Like `told`, it is never a source: a figure found in `previous` only removes the sentence (`facts` does not read it).
- A sentence may carry `"disagreement": true`. `checkSentence` reads it: on a step, a disagreement whose sources are not of 2 media at least is removed (reason `disagreement`); on another event the mark is dropped and the sentence checked as a fact: a sentence that says who affirms what is already allowed (write prompt, « Si les articles se contredisent »), and nothing true is lost. Every other check holds for it, figures and forecast included.
- `EditionSentence.Kind` is saved in `edition_sentences.kind`. In an event, the facts come first and the disagreements after, each in the order written: the first sentence, the one never removed for length, is a fact when the event has one.
- A disagreement counts among the 3 or 5 sentences of its section (RG-114): it is a sentence.

*As built (task 4.5)*: only `true` marks a disagreement. The writer checks it after the sources and before the forecasts (`ReasonDisagreement`, counted as `removed_disagreement` in the log of a writing); the edition puts the facts first, and drops a mark that reaches an ordinary event, a second guard.

*Alternative (the starting idea)*: remove a disagreement written for an ordinary event. It would remove a true sentence that today's prompt asks for.

### D9. Length: the next steps are shortened last

`shorten` keeps its rule, over `slices.Concat(steps, general, tech)` instead of `general, tech` (as built: the steps of the general news, then those of the tech watch): the last sentences of the tech watch go first, those of the steps last, and every event keeps its first sentence. The number of sentences of a step is the one of its section. Ten steps of three sentences fit in the 1,380 words with the first sentence of every other event.

### D10. The quiet mornings, in the transaction of the edition

- The maker reads the active follows of the user with their last step (`store.ActiveFollows`) at the start of the try, after the topics: a follow that reaches the server after that counts from the next edition. That is « avant 5 h » of the mockups, exactly.
- `store.Edition` gains `Followed []int64` (superseded, see As built: the `seq` of the follows sent to every sorting asked, D6) and `Looked bool` (every sorting asked of that morning answered; a section without any article asked nothing, and counts as answered).
- `SaveEdition`, in its transaction: writes each step after the other events of its section, its link (D11), appends its copy to `follow_steps`, and sets `title`, `last_step_date`, `steps` and `quiet_mornings = 0` on its follow. Then, when `Looked`, each follow of `Followed` without a step and still active gains a quiet morning, and at 14 is stopped, `stopped_by = 'quiet'`, `stopped_at` the time the edition was made. `editions.followed_quiet` is the number of those, or `NULL` when not `Looked` and `Followed` is not empty.
- **Nothing is counted otherwise**: a morning without the AI (no key, cap, budget, a silent AI after 6:00), a try postponed, an edition that cannot be saved, a day without edition. One sorting that failed leaves the follows it could have continued uncounted, the steps the other one found are kept.
- **A follow stopped while the edition is made** keeps the step of that morning: the user sees it in « Tu suis » and in the thread, it stays stopped, and gains no quiet morning. *Alternative*: drop the step; the event would then have been written as a step for nothing, and would have to be put back among the others, past their 10 places.
- **A request cut for its size** (D12) counts as looked: the likely articles were kept first.

The log line « news edition made » gains `followed`, `steps`, `quiet` and `stopped`.

*As built (tasks 4.1, 4.7, 4.9)*: `store.SaveEdition` returns `SavedEdition{Steps, Quiet, Stopped}`, the counts of the log line, written in its transaction; its other callers (`storetest.AddEdition`, the replay of `cmd/tryedition`, a hooked store of `httpapi`) take the new signature. `ActiveFollows` is read by the maker before the try, without a Writer too. `Followed` always holds every follow active when the try started. `Looked` is true only when the AI could look for each of them (RG-128): every sorting asked answered, **and** every active follow was sent to a sorting. It is false without the AI (no key, no time left, no site readable), when a follow had nothing to send, and when no sorting was asked because no section had an article to send: `followed_quiet` is then `NULL` as soon as a follow is active, and 0 without any (verify, 18 December 2026). The log's `followed` counts the follows sent to a sorting: 0 on a morning without the AI. `followed_quiet` counts the follows that gained a quiet morning: one stopped by the user during the making is neither counted nor quiet. `KeptEdition` reads `followed_quiet` beside the edition (`KeptEdition.FollowedQuiet`), the follow of each event (`EditionStory.Follow`, its `seq`) and, for a step, `EditionStory.Continues`; `storetest.Editions` reads `Follow` and the kind of each sentence. `storetest.AddStep` now saves an edition of its date that holds the step alone, through `SaveEdition`: no copy of `encodeStep` is left in the tests.

### D11. The link of a step, and the purge

```sql
CREATE TABLE edition_story_follows (
    story_id   INTEGER PRIMARY KEY,
    user_id    TEXT    NOT NULL,
    follow_seq INTEGER NOT NULL,
    FOREIGN KEY (story_id, user_id) REFERENCES edition_stories (id, user_id) ON DELETE CASCADE,
    FOREIGN KEY (follow_seq, user_id) REFERENCES follows (seq, user_id)    -- NO ACTION
) STRICT;
ALTER TABLE edition_sentences ADD COLUMN kind TEXT NOT NULL DEFAULT 'fact' CHECK (kind IN ('fact', 'disagreement'));
ALTER TABLE editions ADD COLUMN followed_quiet INTEGER DEFAULT 0 CHECK (followed_quiet >= 0);
```

- *Alternative (the starting idea)*: `edition_stories.follow_id … ON DELETE SET NULL`. A key added by `ALTER TABLE ADD COLUMN` can only be a column constraint, so it could not name `user_id` beside the follow (https://www.sqlite.org/lang_altertable.html, « ADD COLUMN »), and `SET NULL` on a composite key sets every child column to `NULL`, `user_id` included, which `NOT NULL` refuses (https://www.sqlite.org/foreignkeys.html, section 4.3). A table of its own carries both keys, each with `user_id` (RG-90).
- **The purge**: `PurgeFollows(before)` deletes the follows stopped before `before` that no kept edition links, called by `maintenance.go` right after `PurgeEditions`, with the same `EditionRetention`. A follow's last step is never later than its stop (D10), so its editions are always purged first; `NO ACTION` makes the database refuse the opposite, and the `NOT EXISTS` makes the purge skip a follow rather than fail. Across users, like `PurgeEditions` (the documented exception to RG-90).
- `follow_steps` cascade with their follow. The backups keep them until they are erased (RG-98).
- No sequence advances: nothing here is synced.
- *As built (task 4.8)*: `previous` is the latest step of the thread dated before the edition, read when the edition is read; `since` the earliest step. A step is never added before another one, so both stay what they were.

### D12. The likely articles are kept first when a request is too long

`SortRequest.Keep` is given to both sections when the user follows something: first the groups whose titles match the last step of a follow (its written title, else its titles, at `matchingPlaces` places, the rule of `join`), then the usual order: `byTurns` in the tech watch, the order of the groups in the general news. It changes nothing when everything fits, which is every morning measured so far. *Alternative*: lower the threshold for these groups; at 2 places, other events of the same country entered (framing note, 17 December 2026).

### D13. The copy and the queue of the iPhone

- **Copy, version 6**: a table `follows (id TEXT PRIMARY KEY, steps INTEGER, head TEXT, thread TEXT)`. After the editions, each refresh asks `listFollows`, then `getFollow` for each follow not held or whose `steps` changed, and drops those not listed; same rules as the editions (`offline-cache`): it never holds the library back, a failure keeps what is held. A full resync keeps them; another server or token empties them (RG-90). The migration from version 5 keeps everything: no edition is asked again, the editions held have no step.
- **Queue, version 5**: a table `follow_writes (seq, follow_id, body, written_ms, accepted_ms)`, one row per gesture (`follow`, `stop`, `resume`). The replay sends them after the finishes and before the captures, in order. What is shown is the copy with the waiting gestures laid over it, as the shopping list. An accepted gesture stays laid over until a refresh of the follows started after it (as `EditionReads`).
- **Answers**: `409` (`news-limit`, `ai-refused`) and `404` of a creation drop the gesture and say it once (RG-102); `404` of a change drops it silently (the follow was deleted, or its creation refused); `401` or no answer stop the replay; `408`, `429`, `5xx` or an unreadable body keep it without holding back the captures. A `200` of a creation that answers another `id` (D4) replaces the local follow by that one, and its waiting changes are dropped.
- **Read, never stored** (as news-keep D6): whether an event is followed is read from the copy (`origin`, and `follow` on a step) and the waiting gestures, matched by `date`, `made_at`, `section` and `position`.

*As built (tasks 6.1 to 6.4)*: a head enters the copy with the list, `steps` 0 and an empty thread, and the thread follows: the event shows « Suivie » even when its thread cannot be read yet; `steps` is the number of steps of the thread held, so a thread that failed is asked again. `refreshFollows` runs after `refreshEditions` in the same `FollowUp`, even when the editions failed. A gesture is laid over until a refresh started after its acceptance (`dropAccepted` once the list is read, as `EditionReads`). A `200` with another `id` rewrites the creation's row to that `id`, accepted, and drops the waiting gestures of the app's `id`: the copy needs no write before the next refresh. A gesture the server fails on (`later`) keeps the gestures after it waiting, so that a stop is never sent before its creation. The refusals of one replay run are said in one alert, those of the item writes and the shopping list included. Proposed texts beyond the spec: a creation refused otherwise (`400`) says « Une nouvelle n'a pas été suivie. »; a gesture the queue cannot keep, « Enregistrement impossible » and « Le geste n'a pas pu être gardé sur l'iPhone. Réessaie. ». The texts of the refusals put a no-break space before the colon, as the edition's.

### D14. The screens

- **`FollowRow`** (`features/follow`): props `story`, `at` (`date`, `made_at`, `section`, `position`), `state`; no dependency on the unfolding nor on `KeepRow`. `StoryText` draws it under `KeepRow`, when the edition answered `followed`. States, texts from the mockups:

| State | Unfolded | Folded caption |
| --- | --- | --- |
| Not followed | « Suivre », « La suite, les matins où il y a du nouveau. » | — |
| Every medium refuses the AI | no button; « Pas de suivi possible : ses médias refusent l'IA. » | — |
| 10 followed | « Suivre »; pressed: « Tu suis déjà 10 nouvelles. Arrête-en une pour suivre celle-ci. » and « Voir les nouvelles suivies » | — |
| Waiting, offline | « Suivie », « Sur cet iPhone. Partira au retour du réseau. », « Ne plus suivre » | Suivie |
| Followed today | « Suivie », « Dès la prochaine édition », « Ne plus suivre » | Suivie |
| Followed, or a next step | « Suivie », « Depuis le 15 décembre », « Ne plus suivre » | Suivie; on a step « Du nouveau depuis hier » or « depuis le 12 décembre » |
| Stopped | as « Not followed »; « Suivre » takes it up again (D4) | — |

« Ne plus suivre » asks no confirmation: the follow stays 30 days in « Arrêtées ». Three texts are not in the mockups and are proposed here: the refusal line, the 10 line and the line of a morning not looked (below); Ghislain judges them in use.
- **« Tu suis »** (`EditionView`): first, when the edition has a step or `followed_quiet` is not `0`; its steps, then one line: « Rien de nouveau sur les 2 autres nouvelles que tu suis. » (« sur l'autre nouvelle », « sur les 3 nouvelles », « sur la nouvelle », without a step); when `followed_quiet` is `null`: « L'IA n'a pas pu chercher la suite des nouvelles que tu suis. » (« des autres nouvelles » beside a step). An edition without `followed_quiet`, received from an older server, shows no line.
- **An unfolded step** (`StepText`): the facts with their media; « Les médias ne disent pas la même chose », then the disagreements with their media (`Disagreement`); then « Hier » or the date, and the previous title, from `follow.previous`; then « Voir le fil ». Then the line of who wrote it, `KeepRow` and `FollowRow`.
- **The line** « Nouvelles suivies · N » under the edition, before « Matins précédents », in every state where the block shows something, when the copy holds a follow: N is the number of active ones.
- **`FollowsScreen`**: « Nouvelles suivies », « 3 sur 10 au plus. Pas de notification. », « Suivies » (with news this morning first, then the latest step first: « Du nouveau ce matin », « Rien de nouveau depuis hier », « Rien de nouveau depuis le 12 décembre · s'arrête seule le 26 » once two mornings are quiet, the date being the edition day plus the quiet mornings left), « Arrêtées » (« Sans nouvelle pendant 14 jours · effacée le 9 janvier »; « Arrêtée le 18 décembre · effacée le 17 janvier »). Empty: « Tu ne suis aucune nouvelle. Déplie un événement de l'édition et touche « Suivre ». ».
- **`ThreadScreen`**: the title, « Suivie depuis le 15 décembre » or « Arrêtée · effacée le 16 janvier », the steps latest first (the day, the title, the sentences with their media, the disagreements; titles and links for a step without text), « Textes rédigés par l'IA à partir des médias cités. », « Ne plus suivre » / « Suivre de nouveau », « S'arrête seule après 14 jours sans nouveauté. » / « Tu peux la reprendre pendant 30 jours. ». A follow the copy no longer holds: « Cette nouvelle suivie n'est plus disponible. ». A follow still waiting to be sent shows its one step from the edition of the copy.
- Accessibility: as the edition (`edition-screen`): headers, one button per row with its whole label, 44 points, the focus on « Suivie » after « Suivre » and on « Suivre » after « Ne plus suivre ».
- Conventions: `docs/dev/conventions-app.md` (copy, queue, texts, accessibility); no log in these folders.

*As built (tasks 7.1 to 8.4)*:

- **`useFollow(story, edition)`** (`features/follow/useFollow.ts`, asked by the coordination with the redesign of « Aujourd'hui » on 18 December 2026): `{ state, follow(), unfollow(), pending }`, the states `none`, `refused`, `notFollowed`, `limit`, `followed` and `waiting`, `follow()` answering `kept`, `limit` or `nothing`. The redesign will offer « Suivre » and « Ne plus suivre » in a swipe and in the long-press menu, outside `FollowRow`, which is now one client of the hook among others; `stateLine` (`texts.ts`) says each state in one line for a toast (« Suivie · Dès la prochaine édition »). The hook has its own tests, `FollowRow` keeps its.
- **`FollowRow` takes `story` and `edition` only**, not `at` and `state`: the place of the event (D3) is found by its identity in the edition it was read with (`placeOf`), and the state is read by the hook. `StoryText` gains the prop `edition`, and so do `StoryRow` and `EditionSection`, which pass it down; `KeepBox` takes a `testID`.
- **« Dès la prochaine édition »** for a followed event whose only step is of the edition day and that has no quiet morning (no edition has looked yet), and for a creation not yet in the copy; « Depuis le 15 décembre » otherwise, the day of its first step; « Sur cet iPhone. Partira au retour du réseau. » while the creation waits, with or without network (the event and the list say the same).
- **A next step whose followed event the copy does not hold** (not refreshed yet) shows « Suivie » and « Depuis » its `since`, and « Ne plus suivre » stops it by its `id`; stopped, « Suivre » takes it up again. The overlay keeps such a gesture: `laidOver` adds the followed event without origin nor title (`origin` null), so the step shows the stop at once, and the list leaves it out. A step is never the origin of a new follow. A creation whose event the copy already follows under another `id` is not laid over, so it is never counted twice.
- **`placeOf`** finds the event by its identity in the edition, else by its content (`JSON.stringify`), for an event and an edition of two reads of the copy; a test of the hook gives it a copy.
- **The section of a next step** is not in the contract (`followed` mixes both): a step with a `topic` is drawn as one of Ta veille, its topic in its caption, never « À la une » (`StoryRow` gains `front`).
- **The count** of « N sur 10 » and of « Nouvelles suivies · N » is that of the active rows of the list (`listedFollows`); the limit of ten counts every active followed event, those the copy cannot name included.
- **VoiceOver**: the limit is announced (`useAnnounced`: a role « alert » says nothing on iOS), and so is the new state of a thread once « Ne plus suivre » or « Suivre de nouveau » shows in it; the limit is said only while it holds. The step before a next step is read as one element, « Avant, hier : <its title> ». The pressed rows and « Suivre » fade, as `RowAction`, instead of a background that took their captions under 4.5:1. The texts put no-break spaces inside the guillemets, between a number and its noun, and before « · »; the failure of a link says « Impossible d'ouvrir l'article. Réessaie. ».
- **A taking up again refused** says the limit for `news-limit` only, else « Une nouvelle n'a pas été reprise. ».
- **Folded marks**: « Suivie » on a followed event, « Du nouveau depuis hier » (or « depuis le 12 décembre », « Du nouveau » without a previous step) on a next step, in the accent with the symbol `point.topleft.down.curvedto.point.bottomright.up`, before « Gardée ».
- **« Tu suis »** is `FollowedSection`, a new file of `features/edition`, drawn by `EditionView` before « Actualités »; the counts of « Matins précédents » include the next steps too. The box of the disagreements is tinted with the warning colour at 12 %, where the warning, the text and the accent keep 4.5:1 in both themes (a test).
- **The line « Nouvelles suivies · N »** shows as soon as the copy or the queue holds a followed event; `N` counts the active ones, waiting creations included.
- **The thread** draws the step of each morning on a line of dots, the latest in the accent; the limit of ten applies to « Suivre de nouveau » too, which then says it and sends nothing.

### D15. The trial

`cmd/tryedition` gains `-follow N`: after the first morning, it follows the first N events of the general news that have a text and an article not link-only, then plays the next mornings with the real maker, writer and sites. The report gains, for each morning after the first: « Tu suis » (each step: its follow, its title, its sentences, its disagreements and their media), the follows without step, and for each of these the titles of the events of that morning that share words with its last step, so that Ghislain can judge what was missed. The ledger stays as it is: 0.50 $ for all the trials, 0.2965 $ spent, so a run stops before 0.2035 $. *As built (task 5.1)*: `FOLLOW=N` in `make try-edition`; the follows have ULIDs of the trial, chosen by their place as an app would; « near » lists the titles of the articles of the morning, in the edition or not, that share two words of five letters or more with the last step; a dry run follows the events without text, since it writes none, and prints how many it follows. *Task 5.2 (dry run, 18 December 2026)*: the base of articles ends on 16 December 2026 at 17:36 UTC, so the morning of 17 December lacks its night; the mornings of 15 and 16 December with `-follow 3` are likely 0.049 $, 0.147 $ at most when each request leaves once. Expected (as measured by task 5.2, the run of task 5.3): 2 mornings, 15 and 16 December 2026, the first one followed by 3 events; 0.049 $ likely, 0.147 $ at most. What passes: no false next step among those shown, no disagreement that its sources do not support, nothing of the trap, and the criteria of today (`docs/prompt/edition/README.md`, « Essai »).

### D16. Guarantees on the paths touched

- **RG-90**: every statement of `follows.go` filters `user_id`; the composite keys of `follow_steps` and `edition_story_follows` tie a row to its user; `ActiveFollows` reads one user's; the isolation sweep gains the four operations; scenarios with another user's edition, follow and identifier.
- **RG-12**: nothing of an item can reach a follow: a step is copied from an edition, which holds none (`news-edition`). `newswriting` still reads no row of the database. The test of `news-writing` (« An edition sends nothing of the items ») gains a follow.
- **RG-112, RG-121**: D6; a test with a marker in the title of a link-only article of a followed step, and one whose site refuses that morning.
- **RG-81, RG-121**: no new call: `followed` and `previous` are bytes of the four requests, under `maxBody`, reserved and counted as today.
- **RG-124**: only the thread of a follow outlives its edition (ADR-0048).
- **ADR-0027**: counts only in the logs; no title, sentence, link nor identifier of a follow.
- **Backend conventions**: `docs/dev/conventions-backend.md` (store, handlers without logic, tests on a real SQLite, problem types).

### D17. Numbers to settle before the merge

Migration 00027, contract 0.18.0, ADR-0048, sorting prompt version 2, writing prompt version 4, copy version 6, queue version 5: those that follow `main` on 18 December 2026. Each is checked again against `main` and the open pull requests just before the merge (task 9.4).

## Adversarial pass (2026-12-18)

`architect` read the proposal and the starting ideas against the code. Blocking:

1. **`ON DELETE SET NULL` on a key with `user_id`** sets `user_id` to `NULL` and fails, and `ALTER TABLE` cannot add a composite key: a link table (D11).
2. **An integer and a `client_id`** leave an offline « Ne plus suivre » without anything to name: a ULID chosen by the app (D1).
3. **The shown title of a step without text is the title of its first article**, which may be link-only, and the marks of an edition without the AI are only the sources': what goes to the AI is the written text, else titles checked again that morning (D6).
4. **A sorting that failed in one section** would have counted quiet mornings it never looked at: counted only when every sorting answered (D10).

To clarify, settled: the event named by its place and its making (D3); the thread asked per follow, not with each list (D13); the steps apart in `followed` (D5); a follow stopped during the making (D10); the order of the purges (D11); a follow continued by both sections (D7); the old app and the old server (D5, D14); the first sentence a fact (D8); a disagreement on an ordinary event keeps its sentence (D8).

Minor: « s'arrête seule le 26 » is an estimate a morning without the AI moves; the export leaves the threads out, as it leaves out everything that is not an item (RG-91); a follow stopped from the other iPhone before its creation reached the server is lost with its gesture (D13).

## Rules to write in `docs/metier.md` (French)

« et pour les 7 derniers matins » in RG-128: answered yes by Ghislain on 2026-12-18 (Open Question 1).

- **RG-128 — Suivre une nouvelle.** Au bas d'un événement déplié, sous « Garder », « Suivre » en fait une **nouvelle suivie** : chaque matin, Hippo cherche sa **suite** et garde son **fil**, une étape par matin où elle a bougé, la première étant l'événement suivi. Une nouvelle suivie n'est pas un élément : elle est absente de la bibliothèque, de la recherche, de la synchronisation et de l'export. On suit un événement, jamais un thème, une personne ou une entreprise. Dix nouvelles suivies au plus. Un événement dont tous les médias refusent l'IA (RG-112, RG-121) ne se suit pas : rien de lui ne partirait à l'IA, qui ne pourrait pas reconnaître sa suite ; l'événement le dit. Suivre se fait aussi sans réseau (RG-102) et pour les 7 derniers matins ; le geste compte dès l'édition commencée après son arrivée sur le serveur. « Ne plus suivre », sans confirmation, depuis l'événement ou depuis son fil, l'arrête. Une nouvelle suivie sans suite pendant 14 matins s'arrête seule ; seuls comptent les matins dont l'édition est faite et où l'IA a pu chercher la suite de toutes les nouvelles suivies. Une nouvelle arrêtée se reprend pendant 30 jours, dans la limite des dix, et ses 14 matins repartent de zéro. Trente jours après son arrêt, elle est effacée avec son fil ; elle reste dans les sauvegardes jusqu'à leur effacement (RG-98). Le fil garde de chaque étape son jour, son titre, ses phrases avec leurs médias, et les titres, médias et liens de ses articles, même quand l'édition d'où vient l'étape est supprimée (RG-124). Aucune notification. Sous l'édition, une ligne « Nouvelles suivies » ouvre la liste des nouvelles suivies et arrêtées, et chacune son fil. Tout se lit sans réseau, et vaut sur tous les iPhone de l'utilisateur dès leur synchronisation suivante. *(Ajoutée le 18 décembre 2026 avec Ghislain.)*
- **RG-129 — La suite d'une nouvelle suivie.** Chaque matin, le tri de chaque section reçoit la dernière étape de chaque nouvelle suivie (RG-121), et l'IA dit quel événement en est la suite. Une suite a un fait nouveau (RG-114) ; un seul média suffit, sources en lien seul comprises ; elle ne prend ni l'une des 10 places des Actualités, ni l'une des 2 places d'un thème (RG-115, RG-118). Une nouvelle suivie a une suite par matin au plus : celle des Actualités d'abord, puis le premier événement qui la nomme. Les suites viennent en tête de l'édition, dans « Tu suis », celles des Actualités d'abord ; une ligne dit combien des autres nouvelles suivies n'ont rien de nouveau. Un matin sans IA, l'édition ne relie rien aux nouvelles suivies, et une ligne le dit ; de même quand l'IA n'a pu chercher que dans une section. La rédaction d'une suite commence par ce qui est nouveau ; elle reçoit l'étape précédente, qui n'est jamais une source (RG-119). Pour une suite seulement, l'IA dit sur quoi les médias ne disent pas la même chose : un **désaccord** est une phrase qui dit qui affirme quoi, avec des sources d'au moins deux médias, et les mêmes contrôles que les autres phrases ; sinon, il est retiré. Une suite dépliée montre ses désaccords à part, puis le titre de l'étape précédente, tel que le fil le garde, jamais réécrit par l'IA, et « Voir le fil ». Les suites comptent dans les 6 minutes de lecture (RG-114) : quand l'édition est trop longue, les autres événements sont raccourcis d'abord. C'est l'IA qui reconnaît une suite, et elle peut se tromper : le fil montre chaque étape avec ses sources, et « Ne plus suivre » y met fin. *(Ajoutée le 18 décembre 2026 avec Ghislain.)*
- **RG-92**, at the end of the fourth exception: Le texte que l'IA a écrit des nouvelles suivies part aussi à l'IA chaque matin (RG-121, RG-129) : elle apprend quelles histoires l'utilisateur suit. Pour une étape sans texte, Hippo redemande le `robots.txt` du site de ses articles. *(Complétée le 18 décembre 2026 avec Ghislain : les nouvelles suivies.)*
- **RG-114**, after « un événement n'y entre que s'il a du nouveau depuis l'édition précédente. »: La suite d'une nouvelle suivie y entre avec un seul média, en tête de l'édition (RG-129), et compte dans les 6 minutes. And « Rien n'en est gardé ensuite (RG-124). » becomes « Rien n'en est gardé ensuite, sauf le fil des nouvelles suivies (RG-124, RG-128). » *(Complétée le 18 décembre 2026 avec Ghislain : les nouvelles suivies.)*
- **RG-115**, after « Deux sources d'un même média comptent pour un. »: La suite d'une nouvelle suivie n'y prend aucune place : elle est dans « Tu suis » (RG-129). *(Complétée le 18 décembre 2026 avec Ghislain.)*
- **RG-118**, after « Il n'y a ni quota ni remplissage. »: La suite d'une nouvelle suivie ne prend aucune de ces places : elle est dans « Tu suis » (RG-129). *(Complétée le 18 décembre 2026 avec Ghislain.)*
- **RG-121**, in the list of what goes to the AI, after « ce que les dernières éditions ont raconté, »: la dernière étape de chaque nouvelle suivie, c'est-à-dire le titre et les phrases que l'IA en a écrits, ou, sans texte, les titres de ses articles lus en entier dont le site accepte encore l'IA ce matin-là (RG-129), And after « rien d'une source en lien seul (RG-112) »: , ni le titre d'un article en lien seul d'une nouvelle suivie. *(Complétée le 18 décembre 2026 avec Ghislain : les nouvelles suivies.)*
- **RG-122**, after « Aujourd'hui montre l'édition du jour … puis une fin. »: Les suites des nouvelles suivies viennent avant les Actualités, dans « Tu suis » (RG-129). And before « Seuls les liens `http` et `https` s'ouvrent. »: Les désaccords d'une suite se montrent à part, sous « Les médias ne disent pas la même chose ». Au bas d'un événement déplié, « Suivre » vient sous « Garder » (RG-128). And « Sous l'édition, une ligne ouvre la page Ta veille (RG-126). » becomes « Sous l'édition, une ligne ouvre les nouvelles suivies (RG-128), une autre la page Ta veille (RG-126). » *(Complétée le 18 décembre 2026 avec Ghislain : les nouvelles suivies.)*
- **RG-124**: « sauf les éléments que l'utilisateur a gardés (RG-125) » becomes « sauf les éléments que l'utilisateur a gardés (RG-125) et le fil des nouvelles qu'il suit (RG-128) ». *(Complétée le 18 décembre 2026 avec Ghislain : les nouvelles suivies.)*

## Vocabulary

For `docs/glossary.md`, through the skill `domain-modeling`:

- **Nouvelle suivie**: `follow`, table `follows`, `FollowHead` in the contract. An event of an edition that the user follows, then each next step of it (RG-128). Never « favori », « abonnement » nor « alerte ». Not a **thème suivi** (`topic`, a centre of interest), and not the **suivi du batch** (`Pass.Follow`, `follow-up`): no code of the watch calls a followed event `followUp`, and no code of the analysis calls a batch `follow`.
- **Suite**: `step` on an `EditionStory` (`follow` non-null), « next step » in the artefacts. The event of a morning that the AI recognises as continuing a nouvelle suivie (RG-129). In the screens, « Tu suis » is the section of the suites.
- **Fil**: `thread`, table `follow_steps`. The steps of a nouvelle suivie, one per morning it moved, the first being the event followed, the latest first on screen; a copy that outlives its editions (RG-128, ADR-0048). « Étape » names one of its entries.
- **Arrêtée**: `stopped_at`, `stopped_by` (`user`, `quiet`). A nouvelle suivie that the user stopped, or that stopped by itself after 14 **matins calmes**; it can be taken up again for 30 days, then is deleted.
- **Matin calme**: `quiet_mornings`, `followed_quiet`. A morning whose edition was made and whose sorting looked for every nouvelle suivie, without finding its suite. A morning without the AI is none.
- **Désaccord**: `kind = 'disagreement'` of `edition_sentences`. A sentence of a suite that says what the media do not say alike, who affirms what, from at least two media (RG-129). Not an opinion of Hippo.

## Risks / Trade-offs

- [The AI joins a next step to the wrong follow] → only the trial and the use can tell; the thread shows every step with its sources, « Ne plus suivre » ends it, and the report of the trial lists the near misses.
- [The fixed part of the writing prompt is 7,223 bytes, and `previous` and the disagreements need words] → the prompt engineer trims elsewhere; `schemabundle` refuses more than 8,000.
- [A follow that moves every morning makes a long thread] → one request per follow whose `steps` changed; a step is a few kilobytes.
- [Ten steps can take most of the 6 minutes] → the others keep their first sentence; the user chose them.
- [A request cut for its size counts a quiet morning for a follow whose articles were left out] → its likely articles are kept first (D12); no morning measured so far was cut.
- [An old app beside a new server shows no step] → it cannot follow either; the steps of a follow made on the other iPhone wait for its update.
- [A gesture lost between two iPhones (D13)] → the follow is still in the list, where it can be stopped.

## Migration Plan

The migration adds three tables and two columns and touches no row: the editions already kept answer `followed_quiet` `0` and their sentences `fact`. No sequence advances. Going back to an older image needs the backup made before the update (`docs/runbook-nas.md`, section 8): an older backend would ignore the follows and their steps would come back into `general` and `tech`. The number 00027 is checked against `main` and every open pull request just before the merge; one pull request with a migration merges at a time.

## Open Questions

None left. 1. **Following an event of a previous morning**: answered by Ghislain on 2026-12-18, yes, as for « Garder » (RG-125); the thread starts on that morning, the mornings between are not linked.
