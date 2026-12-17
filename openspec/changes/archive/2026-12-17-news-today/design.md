# Design

## Context

See `proposal.md` for the why and the decisions of Ghislain. What the code gives on 2026-12-16:

- **NAS**: `editions`, `edition_stories`, `edition_articles`, `edition_sentences`, `edition_sentence_sources` (migrations 00017 and 00020), written once by `store.SaveEdition`, deleted whole by `PurgeEditions` after 30 days, by cascade. No code of the service reads one whole: only `storetest` does. A title not written is NULL, « show the first article's »; `edition.shownTitle` applies that rule to count words. `editions.unread` means that the **sources** could not be read, nothing about the reader.
- **App**: the screens read the copy (`hippo-cache.db`, version 2) through `useCopyQuery`, filled by `SyncEngine.runOnce` from `GET /api/sync`. Offline writes are in `hippo-writes.db` (version 2) and sent by `Replayer`, item writes first, then captures. Nothing syncs on a timer (ADR-0018).
- **Links**: `OpenOriginal` and `FicheLink` each test `^https?:\/\/` and call `Linking.openURL`, and show an alert when it fails. The collector already keeps `http` and `https` links only (`capture.ProvisionalTitle`, `news/collect.go:174`).
- **Time**: `ui/dates.ts` already reads the date in Paris with `Intl` (`formatNextMonthStart`), whatever the zone of the phone.

`graphify affected`: `EditionStory` reaches `store`, `edition`, `newswriting` tests and `cmd/tryedition`, so it does not change here; `ReviewBlock` reaches `TodayScreen` only; `applyPage` and `openQueue` reach every offline test through `harness.ts`, hence the rule for the fake server in D4.

## Goals / Non-Goals

**Goals:**
- Read the morning in a few minutes, on either iPhone, without network once it was loaded.
- Never say something false about an edition: awaited, absent, not loaded yet and empty are four different things.
- The library never waits for the watch, nor fails because of it.
- Nothing of an edition survives it, on the NAS or on the iPhone.

**Non-Goals:** see the proposal. Also: no change to `GET /api/sync`, to its sequence nor to its tombstones; no state of the unfolded events kept between two launches.

## Packages, contract, migration, prompt

- **Go**: `internal/store` (new `editions_read.go`, migration), `internal/edition` (new `reader.go`, `topics.go`), `internal/httpapi` (new `editions.go`, `server.go`), `cmd/hippo` (wiring).
- **`api/openapi.yaml`**: operations `listEditions`, `getEdition`, `markEditionRead`; schemas `EditionList`, `EditionHead`, `Edition`, `EditionStory`, `EditionImportance`, `EditionSentence`, `EditionArticle`; parameter `EditionDate`; tag `editions`. Next minor version.
- **App**: new `features/edition`; `features/offline` (`schema.ts`, `sync.ts`, `replay.ts`, new `editions.ts`, `queue/queueSchema.ts`, new `queue/EditionReads.ts`); `features/today` (`TodayScreen`, `ReviewBlock`); routes `(tabs)/(today)/editions/index.tsx` and `editions/[date].tsx`; `ui/links.ts`, `ui/dates.ts`, `ui/Screen.tsx`.
- **Migration**: one new file, `00021_edition_read.sql`, the next free number after 00020 on 2026-12-16; checked again just before the merge (« Migration Plan »).
- **Prompt, fiche schemas**: unchanged; no eval set run.
- **Dependencies, configuration, `infra/`**: none.

## Decisions

### D1. The editions have their own routes, not a place in `/api/sync`

`GET /api/editions` gives the heads of the last 7 days (day, when made, when read). `GET /api/editions/{date}` gives one whole. An edition never changes once made, but for its reading date: the app loads each one once, and the small list tells it the rest (what is new, what is gone, what was read on the other iPhone).

Size of one edition in JSON, computed on the shape of D2: 27 KB for 18 events of 3 articles, 90 KB for 20 events of 13 articles, 180 KB with the longest titles kept. The list: under 1 KB.

| | Own routes (chosen) | Entries of `/api/sync` | All 7 on the last page, as `last_review_at` |
| --- | --- | --- | --- |
| Sent at each opening | the list, under 1 KB | nothing | 190 KB, 630 KB on full days |
| Server | three queries, one column | `change_seq` on `editions`, a fifth rank in the cursor, its place in `limit` | one query |
| Purge at 30 days | the list no longer holds it | a tombstone kept 30 more days (a trace, which Ghislain refuses), or a special rule in the one mechanism every item relies on | nothing to do |
| Full resync | the editions stay | a seventh table in the next copy | nothing to do |
| A failure | the library syncs all the same | an unreadable edition fails the page of the items | the same |
| RG-113 | its sentence stays true | contradicts it | contradicts it |
| Price | one more request after a sync | none | the size |

**RG-113** says that an article of the watch is « absent de la synchronisation ». With this choice the sentence stays exact for `GET /api/sync`. But a reader of `metier.md` now sees editions on the iPhone: the rule is **completed, not changed**, with the wording of « Rules to write », for Ghislain to read. ADR-0041 speaks of `feeds` and `feed_entries`, which stay off the API; ADR-0035 describes the synchronised tables, which do not change.

*Also rejected*: one route with all 7 editions and an `ETag` (one reading date changes the whole); the edition of the day only (the 7 mornings must be there offline without having been opened one by one).

### D2. The contract holds what the screen shows, nothing else

```yaml
/api/editions:                  # listEditions → 200 EditionList
/api/editions/{date}:           # getEdition → 200 Edition, 400, 404
/api/editions/{date}/read:      # put, markEditionRead, no body → 200 EditionHead, 400, 404

EditionHead:     {date, made_at, read_at: date-time|null}
EditionList:     {editions: [EditionHead]}              # latest first, 7 at most, not paginated
Edition:         {date, made_at, read_at, sources_failed: boolean, reading_minutes: integer|null,
                  general: [EditionStory], tech: [EditionStory]}
EditionStory:    {title, importance: EditionImportance|null, topic: string|null,
                  sentences: [EditionSentence], articles: [EditionArticle]}
EditionImportance: info|notable|important|major          # a schema of its own: a nullable enum is a reference (conventions)
EditionSentence: {text, sources: [integer ≥ 1]}         # positions in articles, from 1
EditionArticle:  {media, title, url}
```

- `title` is resolved by the server: the written one, else the one of the first article, the rule by which the length of the edition was counted. Two places that resolve it could disagree.
- `topic` is the **name** to show. The key is stored and the names are in `edition/topics.go`; an unknown key gives null. *Alternative*: the key alone, with the five names copied in the app, which `news-sources` would have to undo.
- `sources_failed`, not `unread`: on a screen about reading, the name of the column would be read the other way round.
- `reading_minutes` by `edition`, with the words and the speed it already uses to cut at 6 minutes (`wordCount`, 230 a minute). *Alternative*: counted in the app, a second definition of a word.
- Left out, since nothing shows them: the name of the source, the date of an article, the normalised link, a flag « made without the AI » (a section without any sentence says it).
- `getEdition` answers any edition still kept, the list only 7 days: an edition listed at 23:59 and read at 00:01 is answered.
- The three `200` declare `Cache-Control: no-store`, as `getAsset` and `exportArchive` declare theirs. React Native uses the URL session of iOS, whose cache may be on the disk; whether iOS would store these answers without the header is unverified, and the header settles it.
- `{date}` is a `format: date`: the generated binding refuses what is not one, which the server answers `400` as for any parameter (`oapi-codegen/runtime` v1.10.0, `types/date.go`, `Date.Bind`; `server.go:166`).
- Collections are paginated (conventions of the contract): the list of 7 is a second exception, said in the header of the contract beside `getReview`.

### D3. Read is a date on the edition, set once

```sql
-- 00021_edition_read.sql
ALTER TABLE editions ADD COLUMN read_at TEXT;   -- ISO 8601 UTC; NULL: not finished (RG-123). Not `unread`, which tells the sources
```

```go
// package store
type EditionHead struct { Date string; MadeAt time.Time; ReadAt *time.Time }
type KeptEdition struct { Edition; ReadAt *time.Time }
func (s *Store) EditionHeads(ctx context.Context, userID, from, to string) ([]EditionHead, error)
func (s *Store) KeptEdition(ctx context.Context, userID, date string) (KeptEdition, error)      // ErrNotFound
func (s *Store) MarkEditionRead(ctx context.Context, userID, date string) (EditionHead, error)  // ErrNotFound

// package edition
type Reader struct{ … }                                   // NewReader(store, now, location): the zone of the days, as edition.Options
func (r *Reader) Recent(ctx context.Context, userID string) ([]store.EditionHead, error)        // today and 6 days before, in Paris
func (r *Reader) Read(ctx context.Context, userID, date string) (Reading, error)                // titles, topic names, minutes
func (r *Reader) MarkRead(ctx context.Context, userID, date string) (store.EditionHead, error)
```

- `MarkEditionRead` takes its date from the clock of the store. It writes only where `read_at IS NULL`, in one transaction with the read of the answer: sent twice, or by both iPhones, it keeps the first date. No body: nothing to validate, nothing that an old phone could send wrong.
- The date goes with its edition: no trace to purge apart.
- `KeptEdition` reads its five tables in one read-only transaction: the purge cannot cut it in two.
- `httpapi.Options.Editions` is always given, with the watch on or off: what is kept stays readable.

*Alternatives*: a key in `settings`, as the date of the review (one date cannot say which of 7 mornings were read, and it would outlive them); `POST …/done` with the time of the phone (a wrong clock would be stored, and nothing shows that time); a way back to « not read » (the folded line already opens the edition again).

### D4. The app refreshes the editions at the end of a sync, apart from its result

After a run of `SyncEngine`, once the library is settled and when the server answered (up to date, or failed otherwise than by the network or the token), unless another sync follows at once, whose own end does it:

1. `GET /api/editions`. `404` (a server older than the app): stop, nothing changes.
2. The heads out of the seven days of the iPhone are ignored. The finishes accepted before step 1 leave the queue (D5), then one transaction drops the editions not listed and updates the read ones. An edition listed with another `made_at` stays as it is until step 3 replaces it.
3. Each head that the copy does not hold with the same `made_at`, the latest first: `GET /api/editions/{date}`, checked down to each event, article and sentence, stored in its own transaction, the screens told at once.
4. When nothing is missing any more: `sync_state.editions_checked_ms`, the time when the list was answered, which D7 needs. The screens are told of it only when editions are listed without the one of the edition day: nothing else they show depends on it, and telling them at each sync would read the whole copy again.

An edition that the server cannot give (an error, not an edition, not JSON) is skipped: the next ones are asked, step 4 is not reached, and the next sync asks it again. The check goes that deep because the app has no error boundary: a `null` event would take Aujourd'hui down at each opening. An edition is checked again when it is read from the copy: one that does not pass, left by an earlier build, is « Cette édition n'est plus disponible. » and is not asked again, its `made_at` being held. An unusable list, no answer or a failed write ends the refresh in silence; the next sync goes on from there. Each request has the 30 seconds of a page.

**The library never waits for the watch.** The refresh is not part of the run: the promise of `sync()`, which « tirer pour rafraîchir » and Réglages wait for, ends with the library, and the replay starts at once beside the refresh. « À jour », published before step 1, speaks of the library, and D7 says what is true of the edition. One refresh at a time: a sync that starts cancels the one under way, and the refresh after it takes only what is missing. The background cancels both. The price: each write accepted during a refresh asks a sync, which makes the edition being received be asked again.

`made_at` is the version: a database put back from a backup may make the edition of the same day again.

```sql
-- schema.ts, entry 3, outside the tables a full sync replaces
CREATE TABLE editions (
  date TEXT PRIMARY KEY, made_at TEXT NOT NULL,
  read INTEGER NOT NULL CHECK (read IN (0, 1)), body TEXT NOT NULL) STRICT;
ALTER TABLE sync_state ADD COLUMN editions_checked_ms INTEGER;
```

- `body` is the `Edition` as answered; only `read` tells whether it is read. The editions are not in `tablesOf`: a full resync leaves them. `openCopy` empties them for another fingerprint. The engine, which has the clock, drops those out of their 7 days when it opens the copy and at the start of each sync, before any request.
- **Nothing readable in the file either**: SQLite leaves deleted text in its free pages and in its write-ahead log. Every write of the editions sets `PRAGMA secure_delete = ON` (the setting is the connection's, and each write of `expo-sqlite` opens its own), marking one read included, since it writes the row again. The engine empties the log (`PRAGMA wal_checkpoint(TRUNCATE)`) once, at the opening, before it gives the copy to anyone: outside the write chain, as the `VACUUM` of a new copy, because no other writer exists yet. An edition deleted by a sync may thus stay in the log until the next opening.
- **The fake server of the tests** answers `/api/editions…` by path, an empty list by default, and does not count these requests among those of the sync: 48 test files of the app script the answers in order, and several count them.

*Alternatives*: a refresh by `useQuery` from Aujourd'hui (the 7 mornings would depend on the screen shown, and it would race with the sync for the copy); before the pages of the library (an error of the watch would delay what Ghislain captured).

### D5. « J'ai terminé » goes through the queue

```sql
-- queueSchema.ts, entry 3
CREATE TABLE edition_reads (date TEXT PRIMARY KEY, written_ms INTEGER NOT NULL, accepted_ms INTEGER) STRICT;
```

- A table of its own beside `writes` and `captures`: a row of `writes` belongs to an item, and its list of kinds is closed by a `CHECK`.
- `engine.finishEdition(date)`: the row in the queue, then `read = 1` in the copy, then the screens, then the replay. The same thing is done with or without network, as for the writes of RG-102. At the opening, the rows of the queue are applied again to the copy: it repairs an app killed between the two.
- In step 2 of D4, an edition is read when the server says so **or** when the queue holds its day. A sync can start while a replay is sending: a list read just before the mark would unfold the edition again. The row therefore stays after the answer `2xx`, with its date of acceptance, and leaves at the first list asked later, just before that list is applied: a list that holds the mark already says it. An app killed between the two loses nothing, the copy still shows the edition read.
- Replay: after the item writes, before the captures (an image of 20 MB must not hold it). `404` (purged, or never there) and any other refusal drop the row without a word: nothing is lost that the user could do again. `408`, `429`, `5xx` or a body that is not JSON keep it, and the replay goes on with the captures: a mark that the server fails on for days must not hold back what Ghislain captures. `401` or silence keep it and stop the replay, as for everything else it sends. The item writes keep their own rule, where a `5xx` stops the replay.
- **Cases**: finished offline and sent two days later, the edition is out of the list but still marked; sent 31 days later, `404`, dropped; finished on both iPhones, the first date stays; a backup put back without the mark shows the edition to read again, as RG-98 says of everything else. A mark names a day only: finished offline, then made again by a backup put back the same morning, the new edition would be marked without having been read. Accepted: it takes both on one morning, and « Matins précédents » keeps it at a touch.

*Alternative*: an online write as « Terminer » of the review. The review needs the network anyway; the edition is read in the metro.

### D6. The screen, in titles

`features/edition` holds `EditionBlock` (Aujourd'hui), `EditionView` (header, sections, end; shared with the previous mornings), `StoryRow`, `SourceLinks`, `PastEditionsScreen`, `PastEditionScreen`, and pure modules: `texts.ts`, `shown.ts` (D7), `stories.ts` (number of media, articles cited by no sentence, surplus).

```
Revue de la nuit   6 éléments rangés            >
L'édition du matin
16 événements · 6 min de lecture
Actualités
  Arvenel : le budget adopté après trois semaines   >
  Important · 5 médias
  …
  Voir les 3 autres
Veille tech
  Brumal 5.0 active les tâches légères par défaut   v
  Java et JVM · À la une · 2 médias
     Les tâches légères n'ont plus besoin d'être activées.
       Octet   La Dune
     Aussi dans  Le Marais
C'est tout pour ce matin
Prochaine édition vers 6 h 15.
[ J'ai terminé ]
Matins précédents
```

- **A title alone when folded**, without the first sentence that the mockup shows under it: Ghislain decided « tout se parcourt en titres », and 10 visible events with an extract make five screens.
- **The media are written after each sentence**, not as the numbers of the mockup: a number needs a list to be understood, and is a target of 10 points. Each is a link of its own, 44 points high; the row wraps. An article keeps one name in the whole event: the second one of « Octet » is « Octet (2) » under every sentence, and in « Aussi dans ».
- **« Aussi dans »**: the articles that no sentence names, link-only media above all. Without it their links would be nowhere.
- **Importance**: Important and Majeur in words, in the caption of the event; no colour alone, no icon, no red. The order already tells the two others. An unknown level shows nothing.
- **« À la une »**: the first event of a tech watch, when it has a topic. A word in the caption, not a bigger card.
- **Surplus**: 6 and 4, the numbers of the mockup of a busy day. Folded only from 2 events on: a button in place of one title saves nothing. The state lasts as long as the screen, keyed by day and `made_at`.
- **The review on one line**: `ReviewBlock` keeps its texts, its label and its route; its two texts move into one row that wraps, its title at the size of the body text: at the size of a section, the title and « 6 éléments rangés » do not fit on the width of an iPhone. At the accessibility sizes the moon is not drawn: beside it, « éléments » is cut.
- **`ui/links.ts`**: `isOpenable(url)`, the one place for `^https?:\/\/`, taken by `OpenOriginal`, `FicheLink` and `SourceLinks`: a third copy of a safety rule is one too many. Each keeps its own error text. The article opens in the browser, as the original of an item does. The error is never kept: it can hold the address (ADR-0027).
- **Finishing**: the block folds, then the screen goes to its top, `-useHeaderHeight()` with `scrollToOverflowEnabled` (conventions, « Retour en haut d'une liste »), without animation with reduced motion: a page five times shorter would leave the reader in the void. `Screen` takes an optional `ref` for that, and `ui/ScrollToTop`, alone and drawing nothing, follows the height of the header: the top is minus its height with the large title unfolded, the tallest one seen at this text size. After a jump, iOS unfolds the title and moves the content down by as much: the screen settles once more when the header tells its full height (seen on the simulator). At minus the height of the folded one, iOS stops there and leaves « Aujourd'hui » in the bar. The edition folds at the press, before the copy says it is read, and unfolds again if it could not be kept.
- **The screen also goes to its top when the edition shown changes without a press**: it gives way to another day or to none, is made again, or is read on the other iPhone. At once, without animation: nobody asked for a movement. It stays where it is when the edition shown is the same, at midnight included, and when an edition arrives where there was none.
- **Focus of VoiceOver** (`ui/useFocusWhen`): a control that goes away gives it to what takes its place, the folded line after « J'ai terminé », the first event shown after « Voir les N autres ». The line says « Édition du matin lue » itself, so nothing is announced beside it: it would be read twice. React Native 0.88 sends this event before it mounts what was just drawn (`Scheduler.cpp`), hence a later task.
- **One line, when there is no edition to unfold** (to come, late, none, calm day, sources not read, gone): the `Notice` the app already has, with the symbol of a newspaper.
- **Motion**: the arrow of an event, as on the shelves, and the return to the top. What unfolds appears at once: it is done twenty times in a morning.
- **Long titles**: 120 characters when written, up to 300 for the title of an article (`maxFeedTitle`). Four lines while folded at the standard sizes, whole in the label, once unfolded, and at the accessibility sizes: one more exception to write in the conventions, beside the cards.
- **The title of the block** takes the size of a section at the accessibility sizes: as a heading, « L'édition du matin » is wider than the screen at the largest one.
- Accessibility: `accessibilityRole="header"` on the titles, `accessibilityState.expanded` on an event, `FoldArrow` and `useReducedMotion` as on the shelves.

*Alternatives*: an edition on a screen of its own (direction B, rejected by Ghislain); one open event at a time (the page would jump under the finger when the one above folds).

### D7. Which edition Aujourd'hui shows, and what it says without one

One pure function, from now, the editions of the copy and `editions_checked_ms`. The **edition day** is the date in Paris, the day before until 5:00.

| In the copy | Before 5:00 | From 5:00 on |
| --- | --- | --- |
| Edition of the edition day, to read | « L'édition d'hier », whole, with « J'ai terminé » | « L'édition du matin », whole |
| The same, read | « Édition d'hier lue » | « Édition du matin lue » |
| The same, without event | one line: calm day, or sources not read | the same |
| Not there, but another morning is | « Prochaine édition vers 6 h 15. » | the same until 6:15; then « L'édition de ce matin n'est pas encore arrivée. »; « Pas d'édition aujourd'hui. » when the last complete refresh is of today after 12:00 |
| No edition at all | nothing | nothing |

- **Between midnight and the edition**: at 00:10 the edition of the evening is still the one being read; it must not vanish under the eyes. At 5:00 the new one is being made: the one of the day before becomes a previous morning, one tap away. Without that cut, a first look at 7:00 would show yesterday's news for the second the sync takes, or the whole morning without network.
- **Unreachable NAS, old copy**: the sync line already says « Hors ligne · copie d'hier, 22:10 ». The block adds only what is true: not arrived yet. « Pas d'édition » needs an answer of the server given after noon, since the NAS makes none from then on (RG-114).
- **First opening**: the gate of the first sync stays as it is; the editions come right after the library. Nothing is said before they were received once.
- **A watch turned off, or a new NAS**: an empty list shows nothing (RG-100), not a promise.
- 6:15 is the time Ghislain was promised on 2026-12-15: an edition without the AI is made before 6:30 at worst, about 5:10 on a normal day.
- `useNow` is read at midnight and when the app comes back: an app left open at 5:00 changes at the next return, when it syncs too.

*Alternatives*: the edition of the day before kept until the new one (old news at breakfast); nothing at all before the new one (the block would look broken on the one morning it is late).

### D8. The previous mornings

The seven days are counted by date, the one of the day included: on the NAS for the list, on the iPhone for what is shown and kept. By date and not « the last 7 editions »: after two weeks of a stopped NAS, news of last month would still be there.

Two screens in the stack of Aujourd'hui, as the review: `editions` lists the mornings with their number of events (`json_array_length` on the body, no fiche is parsed), `editions/[date]` shows one with `EditionView`, without « J'ai terminé ». Both are declared among the direct children of the stack, as `review`. A list left without any morning while it is open says « Aucun matin précédent. ». A day is written from its date alone (« Mardi 15 décembre »), never through the zone of the phone; a calm day says « Aucun événement ». Nothing marks which ones were read: without a way to finish them, the mark would stay wrong for ever. *Alternative*: one screen where each morning unfolds, then its events: two levels of unfolding, hard to follow with VoiceOver.

### D9. Guarantees on the paths touched

- **RG-90**: the three queries take `user_id` on every table they read; the date alone never finds an edition. The isolation sweep gets an entry for each operation, an edition of the same day for both users with their markers, and the editions in « the other user's state ».
- **RG-12, RG-121**: nothing reaches the AI; `edition-knows-no-ai` covers `reader.go`.
- **RG-113**: the test of `news-edition` on the routes of the items keeps its checks.
- **No trace**: `read_at` in the row the purge deletes; nothing in `settings`; on the iPhone, deleted at the opening and at each sync, in a folder outside the backups; `no-store`. The backups of the NAS keep an edition until they are erased (RG-98), and `edition_calls` keeps the day and the cost of the calls (RG-121): neither holds anything it told.
- **ADR-0027**: no log in the app; on the server, the route pattern only, as today.

### D10. No ADR

The choice of D1 can be undone with the next version of one app and one server, and contradicts no accepted ADR. `docs/spec-v1.md` says it where the routes are described.

## Adversarial pass (2026-12-16)

What broke a first version of this design, and what changed:

| Attack | Result |
| --- | --- |
| A sync starts while the replay sends the mark; its list says « not read » | the edition unfolded again: the row now stays until a later refresh (D5) |
| `GET /api/sync` answers `500` for one unreadable fiche | no edition until repaired: the refresh now runs after a failed library too (D4) |
| The list comes, the edition does not, at 12:30 | « Pas d'édition aujourd'hui. » was false: the time is written only once nothing is missing (D4, D7) |
| Yesterday's edition never finished | it covered the page every morning before the sync: the cut at 5:00 (D7) |
| An iPhone offline for a month | the copy kept editions beyond 30 days, as long as no list came: deleted at the opening and at the start of each sync, without network (D4) |
| A backup put back, the edition of the day made again | same day, another text: `made_at` is compared (D4) |
| The tombstone of a purged edition in `/api/sync` | a trace for 30 more days: one more reason for D1 |
| `unread` in the contract | read as « not read yet » : `sources_failed` (D2) |
| Link-only media in an event with text | their links were nowhere: « Aussi dans » (D6) |
| « Aucune trace » against `edition_calls` | the day and the cost stay: said in RG-124, not hidden |
| An empty edition with « J'ai terminé » | a gesture for nothing, every calm day: no button (D6) |
| Existing tests count the requests of a sync | the fake server answers the editions apart (D4) |

What remains, accepted: « Risks ».

## Rules to write in `docs/metier.md` (French)

- **RG-122 — Lire l'édition.** Aujourd'hui montre l'édition du jour sous la revue de la nuit, qui tient sur une ligne, et au-dessus des lectures : les Actualités, la Veille tech, puis une fin. Elle se parcourt en titres : un événement replié montre son titre, sans phrase ; le toucher le déplie sur place. Chaque phrase est suivie des médias dont elle vient, et chacun ouvre son article ; les autres articles de l'événement sont donnés après. Un événement sans texte montre les titres de ses articles et leurs liens. Un événement sans titre à lui porte celui de son premier article. L'importance n'est écrite que pour Important et Majeur. Un événement de la Veille tech porte le nom de son sujet, et le premier est dit « à la une », sauf dans une Veille tech faite sans IA (RG-116). Au-delà de 6 événements en Actualités et de 4 en Veille tech, les autres se replient sous « Voir les autres », sauf s'il n'y en a qu'un. L'édition dit combien d'événements elle contient et en combien de minutes elle se lit. Une section ou une édition vide le dit, sans remplissage. De minuit à 5 h, Aujourd'hui garde l'édition de la veille ; ensuite, tant que celle du jour n'est pas sur l'iPhone, une ligne le dit, même s'il n'y a rien d'autre à montrer. Un iPhone qui n'a aucune édition des 7 derniers jours ne montre rien. Seuls les liens `http` et `https` s'ouvrent.
- **RG-123 — Édition lue.** Une édition est lue quand l'utilisateur touche « J'ai terminé », à sa fin, jamais par le défilement. Elle se replie alors sur une ligne, qui la rouvre d'un toucher, et les lectures remontent. Cela vaut sur tous ses iPhone, dès leur synchronisation suivante, et se fait aussi sans réseau (RG-102). La première fois compte ; la marque d'une édition supprimée entre-temps est abandonnée sans rien dire. Une édition vide n'a rien à terminer.
- **RG-124 — Matins précédents.** Les éditions des 7 derniers jours, celle du jour comprise, restent lisibles, hors ligne aussi, depuis une ligne discrète à la fin de l'édition, ou sous la ligne qui dit qu'elle manque. L'iPhone en garde une copie, hors de ses sauvegardes (RG-92), et efface les plus anciennes à l'ouverture de l'appli. Une fois une édition supprimée, il ne reste rien d'elle ni de ses articles : ni lien, ni sujet, ni date de lecture. Seuls restent le jour et le coût des appels à l'IA (RG-121), et les sauvegardes jusqu'à leur effacement (RG-98).
- **RG-113, completed**, after « … de la synchronisation et de l'export » : « L'édition du matin, qui a sa propre copie des titres et des liens (RG-114), se lit dans l'appli à part des éléments (RG-124). »
- **RG-114, completed**, at the end: « Rien n'en est gardé ensuite (RG-124). »
- **RG-102, completed**: « « J'ai terminé » (RG-123) suit les mêmes règles, sauf que la première fois compte et qu'un refus au retour est abandonné sans message. »
- **RG-100, completed**: « Un bloc d'Aujourd'hui sans contenu ne s'affiche pas ; l'édition du matin a sa propre règle (RG-122). »
- **§ 8**: « Les articles non gardés sont supprimés après 30 jours (RG-113), sans aucune trace (RG-124). »

Each is dated « 16 décembre 2026, avec Ghislain » once he has read it.

## Vocabulary

| Term | Code | Change |
| --- | --- | --- |
| Édition lue | `read_at`, `markEditionRead`, `edition_reads` | new: finished by « J'ai terminé » (RG-123). Not « Lu », the reading status of an item, nor `editions.unread`, which tells the sources |
| Matins précédents | `PastEditionsScreen` | new: the editions of the last 7 days but the one shown (RG-124) |
| Jour d'édition | `editionDay` | new: the date in Paris, the day before until 5:00; it decides which edition Aujourd'hui shows |
| Trace de lecture | `edition_trace` | removed, with the light trace |
| Événement | `EditionStory` in the contract | the existing word: `story` once kept |

## Where to cut

About 900 added lines of Go with their tests, 2,200 of TypeScript. Two slices reviewed apart, **one pull request**: groups 1 to 3 (rules, contract, server), which nothing calls yet, then groups 4 to 8 (app). The app is built by hand: an old app ignores the new routes, a new app on an old server shows nothing (D4).

## Risks / Trade-offs

- [The readings move down when the edition arrives a second after the opening] → as the review block today; a finger could press the wrong card, which opens a fiche. Watched in daily use.
- [iOS loads nothing in the background] → the app must be opened once with the network in the morning; the line of D7 says so when it was not.
- [A phone with a wrong clock] → ahead, it neither asks nor keeps the editions out of its own seven days; behind, it shows a line instead of the edition. No data is lost.
- [An app never opened again keeps its copy] → out of reach; the folder is outside the backups, and iOS may empty it.
- [A link of a feed may lead anywhere on the web] → opened in the browser, only on a press; the name shown is the one of the media, not of the site (Hacker News leads to others).
- [`secure_delete` overwrites what is deleted, not always what SQLite moved before] → when it balances its pages, a piece of a few hundred bytes may stay in the file (1 to 3 simulations out of 80). Accepted: only a `VACUUM` would remove it, and it writes the whole copy again.
- [Height, wrapping and the return to the top are not seen by jest] → tried on the simulator (iPhone 18 Pro), task 8.2.

## Migration Plan

1. #95 merged; branch `feat/news-today` from the updated `main`. Just before the merge, `main` merged in, the number 00021 checked against `main` and every open pull request; no `gh pr merge --auto` while another one carries a migration (goose refuses a version that arrives late).
2. The nightly update installs the server; then the app is built and installed. The editions already made appear as previous mornings, not read.
3. The next morning: the edition of the day in Aujourd'hui, « J'ai terminé » on one iPhone, one line on the other after its sync.

Rollback: the previous image with its backup (runbook, section 8); the new app then shows no new edition. An older app drops a queue of a newer version, and what waits in it.

## Open Questions

None blocks the work.
