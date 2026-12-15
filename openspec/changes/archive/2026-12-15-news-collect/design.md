# Design

## Context

See `proposal.md` for the why and the decisions of Ghislain. What the code already gives:

- `internal/extraction` is the only package that contacts sites: its `fetcher` (`fetch.go`) holds the address policy of RG-27 in `net.Dialer.Control`, one deadline of 15 s, 10 redirects, no proxy, a cookie jar per call, no `Referer`. depguard keeps `golang.org/x/net` there (`backend/.golangci.yml`, rule `page-reading-only-in-extraction`).
- `internal/schedule` computes the instant of a wall-clock time of Paris across clock changes (`Daily.RunAt`). Its `Run` skips a wake-up more than 10 minutes late (RG-30), which is the opposite of what a reading needs.
- `cmd/hippo` starts the background tasks with their own context and stops them before the store closes; `maintenance.go` purges the tombstones at start-up and before the nightly backup.
- The nightly update refuses to install a version whose `.env.example` has an uncommented variable missing from the `.env` of the NAS (`infra/hippo-update.sh:195`, `:472`).

`graphify affected newFetcher`: `NewWorker` and the tests of the package only. An added mode touches no caller.

Adversarial pass done on 2026-12-15 (structuring change: migration, new mechanism, new way out of the NAS); its objections are resolved in the proposal and below.

## Goals / Non-Goals

**Goals:**
- Lose no article of a feed that covers 6 hours while its site, or the network of the NAS, fails for less than 4 hours: two reading times missed at most, 6 hours between two readings.
- Read nothing twice between two reading times, whatever restarts the service.
- Leave no way from the watch to the AI, nor from an article to an item.

**Non-Goals:** see the proposal. Also: no due date stored, no `Retry-After` (D4), no table nor column that only a later change would read, except what RG-110 states of a source (section, name).

## Packages, contract, migration, prompt

- **Go**: new `internal/news`; `internal/extraction` (new `feed.go`, `feedparse.go`, `feedguard.go`; one mode and four fields in `fetch.go` and `page.go`); `internal/store` (new `feeds.go`, a migration); `internal/config`; `cmd/hippo` (new `news.go`, `maintenance.go`, `main.go`). No app folder.
- **`api/openapi.yaml`**: no operation nor schema changes; nothing to generate.
- **Migration**: yes, a new file, `00015_news.sql` (next free number on 2026-12-15, see Migration Plan).
- **Prompt, fiche schemas**: unchanged; no eval run.
- **Dependencies**: none.

## Decisions

### D1. The collector lives in `internal/news`, the feed reader in `internal/extraction`

`extraction` exports a reader that downloads a feed and answers plain entries; `news` decides what is due, filters, and saves. `news` imports `extraction`, `store`, `schedule` and `capture` (`Normalize`, `ProvisionalTitle`: RG-05 has one implementation; `analysis` already imports `capture`). New depguard rule `news-knows-no-http` (tests aside, which serve their feeds by `httptest`): deny `net/http`, `internal/httpapi`, `internal/assetfs`, `internal/analysis`, the Anthropic SDK.

```go
// package extraction
func NewFeedReader(opts FeedReaderOptions) *FeedReader // Policy, Resolver, RootCAs, Version, Timeout
func (r *FeedReader) Read(ctx context.Context, req FeedRequest) (Feed, error)

type FeedRequest struct{ URL, ETag, LastModified string }
type Feed struct {
	NotModified, Partial bool
	ETag, LastModified   string
	Entries              []FeedEntry
}
type FeedEntry struct {
	URL, Title, Summary string    // plain text
	PublishedAt         time.Time // zero when absent or unreadable
}
type FeedError struct { // its message holds the class and the status only
	Reason   string // status, timeout, not_feed, unreachable, network, blocked
	Status   int    // 0 without answer
	Answered bool   // the site sent a status
}
```

*Alternatives*: a reader in `news` (needs `net/http` and `x/net` there, two places that contact sites); moving `fetch.go` to a package of its own (cleaner, but the Reels session changes that package now).

### D2. Two tables

```sql
CREATE TABLE feeds (
    id              INTEGER PRIMARY KEY,
    user_id         TEXT    NOT NULL REFERENCES users (id),
    key             TEXT    NOT NULL,                              -- the source in the starting list
    name            TEXT    NOT NULL,
    section         TEXT    NOT NULL CHECK (section IN ('general', 'tech')),   -- RG-110
    url             TEXT    NOT NULL,
    link_only       INTEGER NOT NULL CHECK (link_only IN (0, 1)),              -- RG-112
    active          INTEGER NOT NULL DEFAULT 1 CHECK (active IN (0, 1)),
    etag            TEXT,
    last_modified   TEXT,
    last_attempt_at TEXT,                                          -- NULL: to read at once
    last_success_at TEXT,
    failing_since   TEXT,
    failure_reason  TEXT,
    UNIQUE (user_id, key),
    UNIQUE (id, user_id, link_only),                               -- target of the key below
    CHECK ((failing_since IS NULL) = (failure_reason IS NULL))
) STRICT;

CREATE TABLE feed_entries (
    id             INTEGER PRIMARY KEY,
    user_id        TEXT    NOT NULL REFERENCES users (id),
    feed_id        INTEGER NOT NULL,
    link_only      INTEGER NOT NULL,
    url            TEXT    NOT NULL,
    normalized_url TEXT    NOT NULL,                               -- RG-05
    title          TEXT    NOT NULL CHECK (length(title) BETWEEN 1 AND 300),
    summary        TEXT    CHECK (length(summary) BETWEEN 1 AND 1000),
    published_at   TEXT    NOT NULL,
    collected_at   TEXT    NOT NULL,
    UNIQUE (user_id, feed_id, normalized_url),
    CHECK (link_only = 0 OR summary IS NULL),                      -- RG-112
    FOREIGN KEY (feed_id, user_id, link_only)
        REFERENCES feeds (id, user_id, link_only) ON UPDATE CASCADE
) STRICT;
```

- `link_only` is copied into the article so that the database itself refuses a summary of a link-only source. A trigger would do it without the copy, but the search index holds the only triggers of the schema (conventions, « Stockage SQLite »). Checked on SQLite 3.54.1 on 2026-12-15: the cascade re-checks the child's `CHECK` and refuses while a summary remains, and an article whose copy differs from its source is refused; a store test pins both on the driver of `go.mod` ([foreign keys](https://www.sqlite.org/foreignkeys.html), sections 4.1 and 4.3).
- Integer identifiers, as categories and tags: internal, never in a URL of the API.
- Not synchronised: no `change_seq`, no tombstone, no write of `sync_sequence`.
- No index for the deletion (D9): one scan a day of about 30,000 rows.

### D3. The starting list is code, written over the sources at each start

`news.StartingSources` holds key, name, section, address, link-only (table below). When the switch is on, `store.SyncFeeds(ctx, userID, list)` runs for each user before the first round, in one transaction:

| Case | Effect |
| --- | --- |
| key unknown | inserted, active |
| key known | name, section, address and link-only take the values of the list; `active` is left alone |
| address or link-only changed | also: validators, last attempt and failure cleared, so that the source is read at once and in full |
| becomes link-only | its summaries are erased first, then the cascade of D2 passes |
| key gone from the list | `active = 0`; the row and its articles stay |

A key is never reused nor renamed. One put back in the list stays inactive: `active` belongs to the user's data, and nothing tells a source the list turned off from one the user did. *Alternatives*: insert only when the key is missing (a corrected address would never reach the NAS); the list in a migration (each correction a migration, and nothing for a second user).

Starting list, checked on 2026-12-15 with the user agent `Hippo/dev (personal read-later)`: every answer `200`, UTF-8, dated, the largest 1.1 MB (Kubernetes).

| Key | Name | Section | Address | Link-only |
| --- | --- | --- | --- | --- |
| `la-croix` | La Croix | general | https://www.la-croix.com/RSS/UNIVERS | |
| `euronews` | Euronews | general | https://fr.euronews.com/rss | |
| `vert` | Vert | general | https://vert.eco/feed | |
| `public-senat` | Public Sénat | general | https://www.publicsenat.fr/feed | |
| `liberation` | Libération | general | https://www.liberation.fr/arc/outboundfeeds/rss-all/?outputType=xml | |
| `france-inter` | France Inter | general | https://www.radiofrance.fr/franceinter/rss | |
| `courrier-international` | Courrier international | general | https://www.courrierinternational.com/feed/all/rss.xml | |
| `the-conversation` | The Conversation | general | https://theconversation.com/fr/articles.atom | |
| `bbc-world` | BBC World | general | https://feeds.bbci.co.uk/news/world/rss.xml | |
| `deutsche-welle` | Deutsche Welle | general | https://rss.dw.com/rdf/rss-en-all | |
| `al-jazeera` | Al Jazeera | general | https://www.aljazeera.com/xml/rss/all.xml | |
| `franceinfo` | franceinfo | general | https://www.francetvinfo.fr/titres.rss | yes |
| `le-monde` | Le Monde | general | https://www.lemonde.fr/rss/une.xml | yes |
| `le-figaro` | Le Figaro | general | https://www.lefigaro.fr/rss/figaro_actualites.xml | yes |
| `rfi` | RFI | general | https://www.rfi.fr/fr/rss | yes |
| `france-24` | France 24 | general | https://www.france24.com/fr/rss | yes |
| `next` | Next | tech | https://next.ink/feed/free | |
| `numerama` | Numerama | tech | https://www.numerama.com/feed/ | |
| `le-monde-informatique` | Le Monde Informatique | tech | https://www.lemondeinformatique.fr/flux-rss/thematique/toutes-les-actualites/rss.xml | |
| `developpez` | Developpez | tech | https://www.developpez.com/index/rss | |
| `linuxfr` | LinuxFr | tech | https://linuxfr.org/news.atom | |
| `the-register` | The Register | tech | https://www.theregister.com/headlines.atom | |
| `infoq` | InfoQ | tech | https://feed.infoq.com/ | |
| `the-new-stack` | The New Stack | tech | https://thenewstack.io/feed/ | |
| `hacker-news` | Hacker News | tech | https://hnrss.org/newest?points=200 | |
| `spring` | Spring | tech | https://spring.io/blog.atom | |
| `inside-java` | Inside Java | tech | https://inside.java/feed.xml | |
| `postgresql` | PostgreSQL | tech | https://www.postgresql.org/news.rss | |
| `kubernetes` | Kubernetes | tech | https://kubernetes.io/feed.xml | |
| `cncf` | CNCF | tech | https://www.cncf.io/feed/ | |
| `docker` | Docker | tech | https://www.docker.com/blog/feed/ | |
| `github-changelog` | GitHub Changelog | tech | https://github.blog/changelog/feed/ | |
| `openai` | OpenAI | tech | https://openai.com/news/rss.xml | |
| `deepmind` | Google DeepMind | tech | https://deepmind.google/blog/rss.xml | |
| `hugging-face` | Hugging Face | tech | https://huggingface.co/blog/feed.xml | |
| `simon-willison` | Simon Willison | tech | https://simonwillison.net/atom/everything/ | |
| `ars-technica` | Ars Technica | tech | https://feeds.arstechnica.com/arstechnica/index | yes |

`hnrss.org` is a third party, not Hacker News itself: when it stops, its source fails and the list is corrected.

### D4. What is due follows from the last attempt, without a stored due date

The reading times are the 12 odd hours of Paris, each computed with `schedule.Daily{Hour: h}.RunAt`, clock changes included. A source is due when its last attempt

- is absent, or later than now (a clock that was wrong), or
- is before the last reading time, the source failing for 24 hours at most or not at all, or
- is more than 22 h 30 before the last reading time, the source failing for longer.

Both ages of a failing source, 24 hours and 22 h 30, are measured at the last reading time, not at the time of the round: rounds come every 15 minutes (D5), so a plain « more than 22 h 30 old » would ask the source between two reading times, over an hour earlier each day. 22 h 30 and not 24 h: an attempt made a few seconds after a reading time would otherwise slip by 2 hours each day.

Odd hours put a reading at 5:00, before the edition, and none during the batch (2:00) or the update (4:00). The backup (3:00) reads its own snapshot: both can run together.

A last attempt later than now also tells that the source was read under a wrong clock, which may have refused its articles as too old or deleted them: no validator is sent, so that the site gives the whole feed and not `304`. A failure of that request clears the stored validators, since it also replaces the date that told.

*Alternatives*: « 2 hours after the last success » (no reading is guaranteed before the edition, and the time drifts); waits that double, 2, 4, 8 hours (an outage of a little over 2 hours would leave 8 hours between two readings of a feed that covers 6); honouring `Retry-After` (an exception to RG-111 and one more stored date, when the next request is already up to 2 hours away).

### D5. One loop, one round

`Collector.Run` repeats: a round, then a wait on `schedule.Clock` until the next reading time, 15 minutes at most. `Collector.Collect(ctx)` is one round: for each user (`store.UserIDs`), it reads the due sources one after the other and returns once everything is saved. A round without any due source asks nothing and logs nothing.

The next reading time is computed from the start of the round, so that one reached while the round ran is not skipped. The short wait is the only retry mechanism: a source left unrecorded (no network, a write refused) is still due at the next round, and a suspended NAS or a corrected clock is noticed within 15 minutes.

`Collect` is the round that `news-edition` can start and wait for; today only `Run` calls it, so it has no lock of its own.

### D6. No answer from any site: the network of the NAS is at fault

A failure without any answer (`Answered` false) is held until the end of the user's round. If at least one site answered, whatever the status, the held failures are recorded. Otherwise none is, and the sources stay due. `network` and `unreachable` cannot decide alone: a router without Internet often answers « no such host » for every name (`fetch.go`, `classify`).

### D7. `modeFeed` in the fetcher

`fetchRequest` gains the two validators, `response` the two the site gave; a new mode reads the body in memory whatever its declared type, up to 2 MiB decompressed (`MaxFeedSize`), and beyond keeps what was read with `TooLarge` set, where the other modes drop it. `304` already returns before the body (`fetch.go:217`); to a request that carried no validator, it is a failure of class `status`, since nothing says what did not change. The address policy, the deadline and the user agent are shared, not copied. A connection cut in the middle of the body is a failure, `unreachable`: nothing read is kept, as at the deadline, and the next reading time asks again. `FeedReader` has its own `fetcher`, without temporary folder: no PDF is ever streamed in this mode.

### D8. One token loop reads the three formats

`encoding/xml` with `Strict = false`, `Entity = xml.HTMLEntity` (Go 1.27.3, `encoding/xml/xml.go:149-186`) and, for the character set, `charset.NewReaderLabel` (`golang.org/x/net` v0.65.0, `html/charset/charset.go:127-131`). The loop walks the tokens and collects the text of a few named elements, by namespace, so that the `atom:link` of an RSS feed is not its link.

- **Root**: `rss`, `RDF`, `feed`; another root, or an error before it, is `not_feed`.
- **An entry counts once closed.** An error or the end of the 2 MiB stops the loop: the entries already closed are kept and the feed is `Partial`. The entry under way is dropped, including when the decoder itself closes it: on a closing tag that does not match, `Strict = false` closes the elements left open in its place, at the same `InputOffset`, and fails if none matches.
- **An entry left open is dropped, the next ones are read**, and the feed is `Partial`, so that no validator hides the loss. Two signs: an `item` or `entry` of the same namespace opened right inside the entry under way (one deeper, or of another namespace, is part of the entry), or an entry closed at the same offset as the element around it. Any other element left open makes the feed `Partial` too (a title left open hides the link after it), except inside a title or a summary: there it is HTML written as is, and nothing is lost.
- **Depth**: beyond 100 open elements, the loop stops and the feed is `not_feed`. Unbounded, 2 MB of nested elements would hold about 45 MB in the decoder (computed from its `stack` record, `xml.go:380`).
- **Tags**: a tag over 256 KiB stops the loop before the decoder builds its attributes, and the feed is `Partial` (`not_feed` when it is the root): one of 2 MiB took 100 to 126 MiB. The limit leaves room for an image embedded in an attribute (`data:`), which the XHTML of some feeds holds. The decoder reads through a `ByteReader` of ours (`feedguard.go`) that counts the bytes of the token under way and spares texts, CDATA sections and comments. The loop resets it after each token, so it needs no reading of XML of its own, and it counts after the conversion of the character set.
- **Character set**: declared once. Each declaration stacks its buffers on the ones before: 2 MiB of them took 585 MiB and 30 s. A second one stops the loop, the feed is `Partial`.
- **Entries**: 5,000 at most, `Partial` beyond: 300,000 empty ones took 100 MiB. The longest feed of the starting list had 1,470 on 2026-12-15.
- **Fields**: the first 128 KiB of a title, a summary or a content are read; a title to escape took 77 MiB. A summary that starts with an embedded image longer than that is therefore empty, and nothing tells it. Accepted.
- **Link**: RSS `link`; Atom `link` with `rel` `alternate` or absent. **Date**: `pubDate`, `dc:date`, `published`, else `updated`. **Summary**: `description` or `summary`, else the beginning of `content:encoded` or `content`: some feeds (Spring) give no summary, and the beginning is what they announce.
- **Time zones**: Go reads an unknown abbreviation as offset zero (`time.Parse`, `time/format.go:1017-1025`). The abbreviations of RFC 822, `CET`, `CEST` and `BST` (British) are replaced by their offset first; any other makes the date unreadable.
- **Plain text**: the HTML tokenizer of `x/net` drops tags, scripts and styles, entities are decoded, white space is collapsed, the cut falls on a whole word (title 300 characters, summary 1,000).

It runs in the service, not in a child: no tree is built, and these bounds hold the memory. The hostile feeds of 2 MiB of the tests peak at 39 MiB of heap above the body (tags full of attributes, just under the limit; 46 under the race detector), and the tests refuse more than 60.

### D9. One short transaction per source, after the download

`store.SaveReading(ctx, userID, feedID, reading)` writes the articles and the facts of the source together, or nothing. No transaction is open during a download, so a capture waits at most for the write of one feed (`busy_timeout` 5 s). It is given the context of the service: a stop rolls it back and the source stays due.

- Before it, `news` drops the entries without title, link or date, those published more than 7 days before, brings a future date back to now, and keeps the first of two entries with the same normalised link.
- `ON CONFLICT (user_id, feed_id, normalized_url) DO UPDATE` sets the title and the summary only, and only where one differs. `published_at` and `collected_at` are written once: `news-edition` selects on the collection, so that an article published at 4:55 and announced at 5:10 is in one edition and only one.
- Validators are stored by a complete reading, cleared by a partial one, left alone by a `304` or a failure, except under a clock that was wrong (D4, D10). They are never stored without the articles they stand for.
- A failure keeps the date of the first one since the last success; a date later than the attempt, left by a clock that was wrong, becomes the one of the attempt.

The 7 days also keep a deleted article from coming back while its feed still announces it: its publication date is at least 30 days old.

### D10. The deletion is maintenance, not collection

`store.PurgeFeedEntries(ctx, before)` joins `purgeTombstones` in `maintenance.go`: at start-up and before the nightly backup, whether the reading is on or not. Like it, it runs across every user, the documented exception to RG-90: it reads no content and answers no client.

In the same transaction, it clears the validators of the sources not asked for more than 7 days. An active source is asked every day at least (D4), so this happens after a stop of several days, at the cost of one whole reading, or under a clock set far ahead, where the deletion takes articles still announced. An article that can still be collected is at most 7 days old, so the clock that deletes it at 30 days is at least 23 days ahead: 7 days of silence always catch it. The date of the last attempt (D4) is not enough: a NAS without the right time often has no network either, and then records no attempt.

*Alternative*: at the end of each round; the articles would stay for ever once the switch is off.

### D11. `NEWS_ENABLED`, a literal in each compose file

`Config.NewsEnabled`, false by default: the tests of `cmd/hippo` run the real `run()`, and `make dev` stays offline. Only `true` and `false` are accepted.

- `infra/docker-compose.yml`: `NEWS_ENABLED=true`; `infra/docker-compose.local.yml`: `NEWS_ENABLED=false`. Literals, not `${NEWS_ENABLED:-…}`.
- `infra/check-compose.sh`: the name joins `PROD_SET_VARS` (`"true"`) and `LOCAL_SET_VARS` (`"false"`), the existing lists of variables a compose sets itself; each file is checked against its own value.
- `infra/.env.example`: a comment line only, beside `HTTP_ADDR`. Neither `check-compose.sh` nor `hippo-update.sh` reads a commented line, so the nightly update needs nothing in the `.env` of the NAS (`variable_names`, `infra/hippo-update.sh:190`).

Cost accepted: turning the reading off on the NAS takes a pull request (or pinning the previous image), since the nightly update replaces the compose file. *Alternative*: an optional variable read from `.env`, which needs a third list in `check-compose.sh` for a switch nobody is expected to use.

### D12. Logs

| Line | Level | Fields |
| --- | --- | --- |
| `news sources synchronised` | info | `added`, `changed`, `deactivated` (at start) |
| `news round` | info; warn for `network` | `outcome` (`ok`, `network`), `read`, `unchanged`, `partial`, `failed`, `added`, `updated`, `ignored`, `duration` |
| `news source failing` | warn | `feed` (key), `reason`, `status`: on the change only |
| `news source recovered` | info | `feed` (key), `reason` (the class it leaves): on the change only |
| `news source read in part` | warn | `feed` (key) |
| `news reading not saved` | error | `feed` (key), `error` (the store's, which names no value): the source stays due |
| `news round failed` | error | `error`: the sources or the users cannot be read, tried again at the next round |
| `purge news articles` | info; error when it fails | `count`; `error` |

A source counts once, in `read` (a whole feed), `unchanged`, `partial` or `failed`; without network, nothing is recorded and `failed` is 0. A round that a stop interrupts writes no line.

`ignored` counts the entries without title, link or date, not those older than 7 days. A key comes from the public starting list, never from the user. `*url.Error` names the address: only the class of D1 leaves `extraction`.

### D13. Guarantees on the paths touched

- **RG-90**: every query of `feeds.go` takes the user, except the purge (D10); both tables tie their rows to the user by the composite key of D2.
- **RG-12, RG-112**: no item is read; `news` cannot import `analysis` (depguard), and `analysis` selects from `items` only, which a test of the nightly pass pins.
- **RG-81**: no AI call on this path, so no budget check.
- **RG-92**: the request is the one of the extraction, plus the validators the same site gave.

## Vocabulary

To add to `docs/glossary.md`, section Veille:

| Term | Code | Meaning |
| --- | --- | --- |
| Veille | `news` (package, `NEWS_ENABLED`) | the general news and the tech watch together |
| Article de veille | `feed_entries`, `store.FeedEntry` | what a source announced: title, link, dates, summary; not an item |
| Section | `section`: `general`, `tech` | Actualités, Veille tech |
| Source en lien seul | `link_only` | source of which only title, link and dates are kept |
| Relevé | `Collector.Collect` | one round over the due sources. « Reading » stays free in the code: it already names the reading of an item (`read_progress`, `reading.go`) |
| Liste de départ | `news.StartingSources` | the sources given to each user |

« Source de veille » (`feed`) exists and gains the starting list. « Article » stays a word to avoid for an item; « article de veille » is the exception to write there.

## ADR to write

**Title**: Les articles de veille sont à part des éléments. **Concerns**: Données, métier. **Narrows** the V2 decision « les articles de veille passent par le même pipeline que les captures » (`metier.md` § 8, `spec-v1.md`), which holds for a kept article only.

**Context**: about 1,000 articles a day are collected so that 10 to 20 can be shown; nearly all are deleted unseen. An item is synchronised to the phone, searched, exported, reviewed, and analysed at a cost.

**Decision**: articles live in their own tables, outside the API of the items, the synchronisation, the search, the export and the nightly batch. An article becomes an item, with source `rss`, only when the user keeps it. A link-only source is marked in the data, and the database refuses its summaries.

**Consequences**: no existing query of items has to filter articles out, so none can forget to. Keeping an article is an explicit copy, with its own rules (`news-keep`). An article has no reading status, category nor fiche. Deleting articles leaves no tombstone.

**Alternatives rejected**: an item with source `rss` and a hidden state (30,000 rows a month in the synchronisation and the search index, a filter in every query, a tombstone for each deletion, and the pipeline extracts and analyses every item: 3.60 $ a month by the framing's estimate for only 15 a day); a second SQLite file (no foreign key to the user, a second file for the backup and the restoration to keep consistent); nothing stored, the feeds read once at 5:00 (the feed of Le Monde covers 6 hours).

## Risks / Trade-offs

- [Database and backups grow: about 32 MB with summaries of 300 characters, 68 MB at the cap, in each of the 14 backups (simulated on 2026-12-15)] → summaries capped, deletion before the backup, the size logged by each backup.
- [The network falls in the middle of a round: the last sources are recorded as failing] → cleared at the next reading time, 2 hours later; only facts are stored, nothing is shown.
- [A site changes its `robots.txt` after the check by hand] → nothing goes to the AI in this change; `news-edition` settles it.
- [A site rewrites the date of an old article after its deletion] → collected again as new. Accepted.
- [One illegal character breaks a feed at the same place at each reading] → the articles before it are kept and the partial reading is logged with its key.
- [A clock far ahead deletes every article] → those published less than 7 days before and still announced come back at the first reading with the right time, asked without validator (D4, D10). The older ones are lost. Same exposure as the tombstones.
- [A feed always written with an element left open is `Partial` at each reading] → it is asked in full each time and logged with its key. The `partial` count of a real round (task 6.1) tells whether the starting list holds one.
- [An unusual time zone name makes the dates of a source unreadable] → `ignored` grows in the log of the round. The starting list was checked.

## Migration Plan

1. Merge `main` into the branch just before merging; if `00015` is taken, renumber `00015_news.sql` (not applied anywhere yet) and run the CI again. No `gh pr merge --auto` while another open pull request carries a migration: goose refuses a duplicate version (`provider_collect.go:73`, v3.29.0) and one that arrives late (`provider_options.go:177`), and the service of the NAS would not start.
2. The nightly update installs the image and the compose file of the same commit. The first start creates the tables, the 37 sources, and reads them all at once: articles of the last 7 days.
3. The next morning: one `news round` line per reading time, the sources that fail named by their key.

Rollback: restore the backup made just before the update, with the previous image (runbook, section 8). To stop the reading only: `NEWS_ENABLED=false` in the compose file, by a pull request.
