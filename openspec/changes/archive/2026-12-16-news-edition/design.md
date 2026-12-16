# Design

## Context

See `proposal.md` for the why and the decisions of Ghislain. What the code already gives:

- `news.Collector.Run` is one loop: a round over the sources that are due, then a wait until the next reading time, 15 minutes at most (`internal/news/news.go`). A source whose site did not answer stays due when no site of the round answered, and nothing is recorded of it (`collect.go`). `feeds.last_attempt_at` therefore tells, after a restart too, whether the sources were read since a given time.
- `published_at` and `collected_at` of an article are written once; its title may change at a later reading, and it is deleted 30 days after its collection.
- `cmd/hippo/maintenance.go` deletes the old articles at start-up and before the nightly backup, whether the reading is on or not.
- `naming.CategoryKey` lower-cases a text and removes its accents; `golang.org/x/text` stays in `naming` (depguard).

`graphify affected`: `NewCollector` is called by `startNews` and tests only; `SyncFeeds` by `news` and tests only.

Adversarial pass done on 2026-12-16 on the whole morning edition; its objections on this half are resolved below.

## Goals / Non-Goals

**Goals:**
- No false « 2 media »: an event that only one media told must not enter the general news because of a wrong grouping. Missing a group costs less.
- One edition a day without any stored schedule, whatever restarts or puts the NAS to sleep.
- Tables that `news-writing` extends by its own migration, holding nothing today that only it would read.

**Non-Goals:** see the proposal. Also: no grouping across languages or sections, no better title chosen for a group, no second pass that merges groups.

## Packages, contract, migration, prompt

- **Go**: new `internal/edition`; `internal/news` (media in the starting list, a hook after each round); `internal/store` (`feeds.go`, new `editions.go`, a migration); `cmd/hippo` (`news.go`, `maintenance.go`). No app folder.
- **`api/openapi.yaml`**: nothing changes; nothing to generate.
- **Migration**: yes, a new file, `00017_editions.sql` (next free number on 2026-12-16, see Migration Plan).
- **Prompt, fiche schemas**: unchanged; no eval run.
- **Dependencies, configuration**: none.

## Decisions

### D1. The edition has its own package, called by the loop of the collector

`internal/edition` decides when an edition is due, groups and orders; `store` reads and writes. `news.Options` gains `AfterRound func(context.Context)`, called at the end of every turn of the loop once the sources are synchronised, rounds without any due source included; `cmd/hippo` passes it `edition.Maker.Make`. Neither domain imports the other.

One goroutine does both: an edition never runs beside a reading, so neither needs a lock, and the window cannot miss an article being written. The short wait of the loop is the only retry, as for the sources.

depguard rule `edition-knows-no-ai`: deny `internal/analysis` (and its sub-packages), the Anthropic SDK, `net/http`, `internal/extraction`, `internal/httpapi`, `internal/assetfs`. *Alternative*: the edition inside `news`; it would mix what is collected with what is told, and `news-writing` needs a package that can be fed without a collector.

### D2. Whether an edition is due follows from the database

At each call, for each user (`store.UserIDs`), with `now` in Paris:

1. Before 5:00 or from noon on: nothing.
2. An edition of that date exists: nothing.
3. An active source was asked since 5:00 (`last_attempt_at`): make it. An attempt is recorded only when at least one site answered.
4. Otherwise the network is down. `Maker` remembers when it first found it so that morning; it makes the edition one hour later, or at once from 11:30 on: the next turn may come 26 minutes later, the wait of 15 minutes then a round whose 44 requests all time out, and would pass noon.

5:00 is `schedule.Daily{Hour: 5}.RunAt`, clock changes included. The wait of step 4 is the only thing kept in memory: a restart starts the hour again, noon bounds it. A round of 44 sources that all time out takes 11 minutes: the edition is there before 5:15 on a normal day. Without network it is made at the first turn of the loop one hour after the first one that found no answer: 6:00 when the requests fail at once, about 6:30 when they all time out.

A catch-up round begun just before 5:00 (a start at 4:55) may ask its last sources after 5:00: step 3 then holds at the end of that round, and the edition is made just before the reading of 5:00, which follows at once. Accepted: every source was read in the minutes before, and what the reading of 5:00 adds is new for the next edition.

*Alternative*: a schedule of its own at 5:05. It would race with a long round, and `schedule.Run` skips a wake-up more than 10 minutes late.

### D3. The window

The articles of the active and inactive sources of the user with `collected_at` and `published_at` at most 48 hours ago, and whose page is in no edition kept: `normalized_url` is compared with the one of `edition_articles`, so that a page another source announces later does not come back. The bound on the publication matters when a source is new: its first reading brings 7 days.

An article is **new** when it was collected after the previous edition was made. A group enters only with one new article at least:

- An event one media announced at 4:00 and another at 6:00 is in no edition the first morning; the second article is new the next morning, and brings the first one with it.
- An event left out the day before (one media only, or beyond the 10) does not come back while nobody adds to it.

The previous edition is the last one not dated later than now, and all the articles are new without any.

`unread` is set when no source has a `last_success_at` after the previous edition, or in the last 48 hours. An answer that nothing changed counts as a success.

*Alternative*: only the articles collected since the previous edition. Simpler, but an event announced on both sides of 5:00 was in no edition at all.

### D4. Two titles tell the same event when they share three separate places

The words of a title: `naming.CategoryKey`, split on anything but letters and digits, cut to 6 characters. Left out: words under 4 letters, numbers under 3 digits, years, and a list in the code of 240 words, the common words of French and English, the days and months, and the usual words of the news (countries in general terms, « guerre », « accord », « milliards », « open source »…). A word is looked up in the list in the singular, the irregular « -aux » included, so that « accords mondiaux » counts no more than « accord mondial ». A number written in groups of digits (« 10 000 », « 10,000 ») is one word, and a number is never cut.

Shared words that follow each other in both titles, as written, are one **place**: « Prénom Nom » is one, not two. **Three places** make a match. The rule reads two titles and nothing else: no statistic over the day, so it gives the same answer on a quiet day, and a test needs two titles.

The articles are taken by publication date. Each joins the group with the highest share of matching titles, if that share is at least one half; otherwise it starts a group. One section at a time, after the articles with the same normalised link were reduced to the first published: an aggregator and the site it points to are one article (2 cases in the 904). A page announced in both sections stays in the general news, whatever the dates: one publisher may announce it in both (the two BBC sources), and only the general news count the media.

**Measured on 2026-12-16** on 904 real articles of 37 sources, one reading of the evening of 2026-12-15, kept outside the repository. General news, last 24 hours: 398 articles. I read every title and noted 48 events told by at least 2 sources; then I read every group formed.

| Rule (general news, 24 h, groups of 2 media or more) | Groups | Wrong | Events found, of 48 |
| --- | --- | --- | --- |
| **Three places, the whole list of words: the code** | **31** | **0** | **27** |
| Three places, the whole list, its plurals counted | 32 | 0 | 28 |
| Three places, common words of the languages only | 35 | 2 | 30 |
| Two places, the whole list, its plurals counted | 52 | 12 | 39 |
| Three places, words cut to 5 / 7 characters, plurals counted | 34 / 31 | 0 / 0 | 30 / 27 |

The last four rows come from a prototype in Python, made before the plurals and the grouped digits were handled. The group lost by the code was a right one: it held by the plural of a listed word and by the « 000 » of a number.

- **Tech watch**: 162 articles in 24 hours, 3 groups, none wrong. Over the 7 days of the feeds, 377 articles, 10 groups, none wrong (11 and 1 wrong without the words of the news), counted before identical links are reduced (9 groups after: one of the 10 was the same page announced twice).
- **General news over 7 days**: 527 articles, 34 groups, none wrong.
- **Doubtful**: 2 groups of the 31, one that gathers three articles on one subject rather than one event, and one with two pieces of news about one film.
- **Missed**: 21 events of 48, whose titles share fewer than three places, or are in two languages. Wanted: the goal is no false « 2 media ».
- **Split**: 3 events are in several groups, two of them once in French and once in English. The third, the most covered of the day, is in three groups and therefore ranks too low.
- **Link-only sources**: 20 of the 31 groups reach 2 media thanks to one; none of the 34 pairs of a link-only and a full article is wrong. The same rule serves both: no separate step attaches the link-only titles.
- **48 hours**, the window of an edition (D3): 454 and 279 articles, 32 and 7 groups, none wrong.
- **Speed**: about 10 ms for the 560 articles of 24 hours on the Mac; the cost is quadratic.

**Second measure, on another day**, with the Go code, on the articles collected at noon on 2026-12-16, which played no part in choosing the rule: 394 articles of general news and 139 of tech watch over 24 hours, 31 and 5 groups of 2 media or more, the same before and after the plurals and the grouped digits. I read the 36: 2 are wrong (one subject taken for one event, one company with two announcements), 3 are doubtful (a round-up of the night or of the week's films joined to one of its items, two pieces of news about one film). Over 48 hours, 438 and 244 articles, 32 and 9 groups, 1 wrong: the company's two announcements are parted by a closer title. The events missed were not counted that day.

**What these figures are worth**: two days, labels by one reader, and a list of words completed after seeing the errors of the first evening. The second day, which played no part in it, is the honest guess: about 1 wrong group in 20.

*Alternatives*: two places, or a score weighted by the rarity of the words in the day (more events, but wrong groups of up to 3 media, and a threshold that moves with the number of articles); joining any group with one matching title (with the shorter list, it chained 10 articles of three events); comparing the summaries (link-only sources have none).

### D5. Media, order and caps

`feeds.media` names the publisher. `StartingSources` gives it for every source: the name of the source, but `BBC` for BBC World and BBC Business. It is the fifth fact the list owns (`SyncFeeds`). The size of a group is its number of distinct media. Radio France, France Télévisions and France Médias Monde keep one media per title: different newsrooms. Groups never cross the sections, so today no group could hold both BBC sources; the rule is written for the lists to come, and a test list proves it.

Order in both sections: number of media, then the latest `published_at` of the group, then the lowest article identifier, so that the order is always the same. General news: groups of 2 media or more, 10 at most. Tech watch: any group, 10 at most. On the first day measured, over 24 hours: 10 of 31 groups kept, and 3 groups of 2 media then the 7 latest articles.

### D6. Three tables, and one column on the sources

```sql
ALTER TABLE feeds ADD COLUMN media TEXT NOT NULL DEFAULT '';   -- then: UPDATE feeds SET media = name

CREATE TABLE editions (
    id      INTEGER PRIMARY KEY,
    user_id TEXT    NOT NULL REFERENCES users (id),
    date    TEXT    NOT NULL,                              -- Paris date, YYYY-MM-DD
    made_at TEXT    NOT NULL,                              -- ISO 8601 UTC; what is collected later is new
    unread  INTEGER NOT NULL CHECK (unread IN (0, 1)),     -- the sources could not be read (RG-114)
    UNIQUE (user_id, date),
    UNIQUE (id, user_id)
) STRICT;

CREATE TABLE edition_stories (
    id         INTEGER PRIMARY KEY,
    user_id    TEXT    NOT NULL,
    edition_id INTEGER NOT NULL,
    section    TEXT    NOT NULL CHECK (section IN ('general', 'tech')),
    position   INTEGER NOT NULL CHECK (position >= 1),     -- in its section
    UNIQUE (edition_id, section, position),
    UNIQUE (id, user_id),
    FOREIGN KEY (edition_id, user_id) REFERENCES editions (id, user_id) ON DELETE CASCADE
) STRICT;

CREATE TABLE edition_articles (
    user_id        TEXT    NOT NULL,
    story_id       INTEGER NOT NULL,
    position       INTEGER NOT NULL CHECK (position >= 1), -- the first published first
    source         TEXT    NOT NULL,                       -- name of the source that morning
    media          TEXT    NOT NULL,
    title          TEXT    NOT NULL,
    url            TEXT    NOT NULL,
    normalized_url TEXT    NOT NULL,                       -- RG-05; a page given is not given again (D3)
    published_at   TEXT    NOT NULL,
    PRIMARY KEY (story_id, position),
    FOREIGN KEY (story_id, user_id) REFERENCES edition_stories (id, user_id) ON DELETE CASCADE
) STRICT, WITHOUT ROWID;
```

- `edition_articles` is a **copy**, without any key to `feed_entries`: an article of the day before is deleted one day before the edition, its title may change, and neither may touch what was told. `normalized_url` has no index: the pages given are read once for each edition, a few thousand rows at most.
- The number of media and an empty edition are read from the rows, not stored. `unread` cannot be deduced: an empty edition looks the same.
- Not synchronised: no `change_seq`, no tombstone. `news-today` settles how the app reads an edition.
- `news-writing` adds its columns and tables to these (text, importance, topics, calls), by its own migration. Nothing is reserved for it here.
- `ON DELETE CASCADE` needs foreign keys on, which `dsn` sets on every connection (`internal/store/store.go`). It is the first use of it: an edition is only ever deleted whole. A store test pins it on the driver of `go.mod`; [foreign keys](https://www.sqlite.org/foreignkeys.html), sections 4.1 and 4.3.

### D7. One transaction per edition

`store.SaveEdition(ctx, userID, edition)` writes the edition, its stories and their articles together. A write refused or a stop leaves nothing, and the next turn of the loop finds no edition of the day. The unique key on the user and the date refuses a second one whatever the code does.

### D8. The deletion is maintenance

`store.PurgeEditions(ctx, before)`, 30 days on `made_at`, joins `purgeNewsArticles` in `maintenance.go`: same two moments, whether the reading is on or not, and the same documented exception to RG-90 (it reads no content and answers no client).

### D9. Starting sources added

Checked on 2026-12-16: dated feeds, `robots.txt` read. All in the tech watch.

| Key | Name | Media | Address | Link-only |
| --- | --- | --- | --- | --- |
| `bfm-entreprises` | BFM Entreprises | BFM Entreprises | https://www.bfmtv.com/rss/economie/entreprises/ | |
| `bbc-business` | BBC Business | BBC | https://feeds.bbci.co.uk/news/business/rss.xml | |
| `the-quantum-insider` | The Quantum Insider | The Quantum Insider | https://thequantuminsider.com/feed/ | |
| `maddyness` | Maddyness | Maddyness | https://www.maddyness.com/feed/ | |
| `mit-technology-review` | MIT Technology Review | MIT Technology Review | https://www.technologyreview.com/feed/ | |
| `techcrunch` | TechCrunch | TechCrunch | https://techcrunch.com/feed/ | |
| `la-tribune` | La Tribune | La Tribune | https://www.latribune.fr/feed.xml | yes |

### D10. Logs

| Line | Level | Fields |
| --- | --- | --- |
| `news edition made` | info; warn when `unread` | `date`, `unread`, `considered`, `general`, `tech` (groups), `articles` (kept), `duration` |
| `news edition failed` | error | `error`: the store's errors name tables and statements, never a value |
| `purge news editions` | info; error on a failure | `count`; `error` |

No title, address, source nor media.

### D11. Guarantees on the paths touched

- **RG-90**: every query of `editions.go` takes the user, except the purge (D8); the composite keys of D6 tie a story and an article to the user of the edition.
- **RG-12, RG-112**: no item is read. No path leads to the AI (D1). A link-only article gives its title, link and date to the edition, which stays on the NAS; `news-writing` must select what it sends from `feed_entries`, where `link_only` is, never from `edition_articles`.
- **RG-81**: no AI call, no budget check. **RG-92**: nothing new leaves but the request for seven more feeds.
- **Public repository (ADR-0027)**: the test titles are fictional; the figures of D4 quote none of the real ones.

## Vocabulary

To write in `docs/glossary.md`, section Veille:

| Term | Code | Change |
| --- | --- | --- |
| Édition | `edition`, table `editions`, package `internal/edition` | replaces « Digest » (`digest`) and « L'essentiel du jour » (`daily_brief`), which go to « Mots à éviter » |
| Média | `media` | new: the publisher of one or more sources; what RG-115 counts |
| Groupe | `story`, table `edition_stories` | now exists: the articles of one section about the same event, one at least; no longer « une seule fiche » |
| Trace de lecture | `edition_trace` | was `digest_trace`; still to settle with `news-today` |

« Place » is a word of D4 only: a comment in the code, not a term of the domain.

## Risks / Trade-offs

- [Two events gathered by chance enter the general news as one] → three places; about 1 group in 20 expected on another day; each article keeps its own title and link, so the error is visible. `news-writing` checks the groups.
- [The most covered event of the day is split and ranks low] → accepted until `news-writing`, which merges groups. Measured: 3 events of 27.
- [A general event told only in titles too different, or in two languages, is missing] → accepted: 21 of 48 that day.
- [The list of words ages] → it is code, with one test per rule and not per word; a wrong group seen in real use adds a word.
- [In the tech watch, the latest articles fill the places left, whatever their interest] → relevance is `news-writing`.
- [A page announced in both sections, told by one general media only, is in neither section] → accepted: it would otherwise take its media away from an event of the general news.
- [A page given in the tech watch is announced the same day as general news, and a second media tells the event] → the page is not given again, so the event has one media the next day and stays out. Accepted: the page was already read.
- [An event already given comes back when several media publish new pages about it] → accepted: it has something new. Only the pages are compared, not the events.
- [A clock that was ahead makes the edition of a later day] → once it is put right, that edition stays: its pages are not given again, its day gets no other one, and an event collected between the day before and that edition enters the one after only if a new article joins it. An article collected under the wrong clock is in no edition before the date it carries. Accepted: one edition and its articles; a test pins it.

## Migration Plan

1. Merge `main` into the branch just before merging. Done on 2026-12-16: `00016` was taken by `category-icons`, the migration became `00017`. If that number is taken too, renumber `00017_editions.sql` (applied nowhere yet) and run the CI again. No `gh pr merge --auto` while another open pull request carries a migration: goose refuses a duplicate version and one that arrives late (`provider_collect.go:73`, `provider_options.go:177`, v3.29.0), and the service of the NAS would not start.
2. The nightly update installs the image around 4:00. The first start adds the seven sources and reads them at once; the first edition follows at 5:00, on 48 hours of articles.
3. The next morning: one `news edition made` line. Read that edition in the database and count the wrong groups: the first check of D4 on another day.

Rollback: restore the backup made just before the update, with the previous image (runbook, section 8).
