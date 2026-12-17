# Design

## Context

See `proposal.md` for the why and the decisions. The visual reference is `v2-news-sources-mockups.html`, kept outside the repository. What the code gives on 2026-12-17:

- **Sources**: `news.StartingSources` (44 feeds). `store.SyncFeeds` writes it over the rows of `feeds` at each start: five facts rewritten, a key gone from the list turned off, `active` left alone. Nothing but a test turns a source off.
- **Topics**: `edition.startingTopics`, five constants; `edition.TopicName` names the key kept in `edition_stories.topic`.
- **One goroutine** reads the sources, then makes the edition. Nothing else writes `feeds` or `feed_entries`.
- `EditionCandidates` takes the articles of inactive sources too.
- `techWatch` has no limit of its own: 5 topics of 2 events gave 10.
- `feed_entries` keeps 30 days, and ignores an entry published more than 7 days before its reading: the date of the last article of a quiet source is known nowhere.

`graphify affected`: `FeedSource` reaches the tests of `news`, `edition`, `newswriting` and `cmd/tryedition`; `SyncFeeds` the tests of `store` and the same harnesses; `startingTopics` only `try.run` and `TopicName`. No path from `Maker` to a feed reader. Hence, for `SyncFeeds`: add its successor, move the callers, remove.

## Goals / Non-Goals

**Goals**
- What the user chose is never undone by a start, an update or a correction of the catalogue.
- The morning after the update is the same edition as without it: same sources, same topics, same words.
- An address typed on the iPhone can make the NAS reach nothing but the public internet, for a bounded time and size.
- The user is never told something false: cut, unused, failing, silent and link-only are five different things.

**Non-Goals**: see the proposal.

## Packages, contract, migration, prompt

- **Go**: `internal/store` (new `topics.go`, `news_choices.go`, `feed_choices.go`; `feeds.go`; small changes in `editions.go`, `editions_read.go`), `internal/news` (`sources.go` becomes `catalogue.go`; new `choices.go`), `internal/extraction` (new `feedfind.go`; `feedparse.go` reads the facts of the channel), `internal/edition` (`topics.go`, new `turns.go`; a few lines in `try.go`, `events.go`, `edition.go`, `reader.go`), `internal/newswriting` (the cap), `internal/httpapi` (new `news.go`), `cmd/hippo`, `cmd/tryedition`.
- **`api/openapi.yaml`**: ten operations, tag `news` (D6). Next free minor version.
- **App**: new `features/news`; `features/edition` (`texts.ts`, `EditionBlock`); `features/settings` (one row); routes; `api` unchanged.
- **Migration**: one new file, `000NN_news_choices.sql`. The number is taken just before the merge: 00022 is on `main`, `news-keep` carries one too.
- **Prompt, schemas, fiche schemas**: none changes; the eval set and the paid trial are not played (D9).
- **Dependencies**: none. `golang.org/x/net/publicsuffix` is in the module already used by `extraction` (`golang.org/x/net` v0.65.0, `publicsuffix/list.go:173`), where depguard keeps it.

## Decisions

### D1. The catalogue proposes, the database decides

The catalogue (`news.Catalogue`) is everything Hippo knows: 16 topics and about 105 sources, each source with its section, the topics it is proposed for, its language, its usual pace, a short note (« Officiel », « Vend aussi du conseil ») and whether it is ticked when the topic is followed. The 44 sources and 5 topics of today are its **starting** part.

At each start, `ApplyCatalogue` does, for each user, in one transaction:

| Case | Effect |
| --- | --- |
| The user never got the starting list (no `news_started` in `settings`) | The starting sources not held yet, the five topics and their links are written, then `news_started`. A source already held keeps its `active`: this is how the NAS of today moves over |
| A topic of that key or name, or a source, held before `news_started` (chosen while the reading was off) | Left as it is, and so are the links between two of those; what is given beside them is tied to them. A starting source at an address the user follows already, compared as RG-05 compares links, is the one they have, whatever its key: it is not added a second time (RG-127) |
| A source of the catalogue that the user has | Name, media, site, language follow the catalogue. Address and link-only too, **unless the user changed the address** (`own_address = 1`). A start may make a source link-only, never the contrary: the mark may come from a refusal seen when the source was added, which the catalogue does not know (RG-127). A new look at its address, by the user, says what its site says then; rules that cannot be read that day say nothing, and the mark of an address that does not change stays. A new address or link-only value resets validators, last attempt and failure, as today; a source that becomes link-only loses its summaries first. An address that another source of the user has already, cut or not and compared as RG-05 compares links, is not taken: the source keeps its address and its link-only value, so that one address is read once (RG-127); the next start tries again |
| `active`, links, section, words of a topic | Never written |
| A source or topic new in the catalogue | Written for nobody: it is proposed in the app |
| A source gone from the catalogue | Left as it is: it is the user's. Today it would be turned off |
| A source the user added | Never touched: its key, `own-` and 12 random characters, is in no catalogue |

When the user's address and the catalogue's become the same, `own_address` returns to 0.

*Alternatives*: a copy of the user's choices laid over the list at each start (two truths to merge in every query); the whole catalogue written in `feeds`, off (60 rows that the user never chose, to hide everywhere, and no way to tell « cut » from « never taken »); a hash of the last list applied, to detect what the user touched (the only fact both may write is the address: one flag is enough).

### D2. Tables and migration

```sql
-- 000NN_news_choices.sql: additive; no row of feed_entries nor of an edition is deleted
ALTER TABLE feeds ADD COLUMN site TEXT NOT NULL DEFAULT '';          -- host shown, « thenewstack.io »
ALTER TABLE feeds ADD COLUMN language TEXT;                          -- « fr », « en »; NULL: not said
ALTER TABLE feeds ADD COLUMN own_address INTEGER NOT NULL DEFAULT 0 CHECK (own_address IN (0, 1));
ALTER TABLE feeds ADD COLUMN last_article_at TEXT;                   -- date of the latest entry ever announced
UPDATE feeds SET etag = NULL, last_modified = NULL;                  -- the next reading is whole, and gives last_article_at
CREATE UNIQUE INDEX feeds_id_user ON feeds (id, user_id);            -- target of the key of feed_topics

CREATE TABLE topics (
    id         INTEGER PRIMARY KEY AUTOINCREMENT,                    -- never given again: a DELETE sent twice
    user_id    TEXT NOT NULL REFERENCES users (id),
    key        TEXT,                                                 -- in the catalogue; NULL: created by the user
    name       TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 40),
    name_key   TEXT NOT NULL,                                        -- naming.CategoryKey
    text       TEXT NOT NULL CHECK (length(text) BETWEEN 1 AND 500),
    created_at TEXT NOT NULL,
    UNIQUE (user_id, key), UNIQUE (user_id, name_key), UNIQUE (id, user_id)
) STRICT;

CREATE TABLE feed_topics (
    user_id TEXT NOT NULL, topic_id INTEGER NOT NULL, feed_id INTEGER NOT NULL,
    PRIMARY KEY (topic_id, feed_id),
    FOREIGN KEY (topic_id, user_id) REFERENCES topics (id, user_id) ON DELETE CASCADE,
    FOREIGN KEY (feed_id, user_id) REFERENCES feeds (id, user_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX feed_topics_feed ON feed_topics (feed_id);

ALTER TABLE edition_stories ADD COLUMN topic_name TEXT CHECK (topic_name IS NULL OR length(topic_name) BETWEEN 1 AND 40);
UPDATE edition_stories SET topic_name = CASE topic WHEN 'java' THEN 'Java et JVM' /* … the five of today */ END WHERE topic IS NOT NULL;
```

- **A row of `topics` is a followed topic.** Stopping one deletes it and its links; a proposed one is then proposed again, in the words of Hippo. *Alternative*: a `followed` flag that keeps words and links. It gives a third kind of topic, stopped but mine, to show and to delete somewhere. The app asks before, and says what is forgotten.
- **An edition copies the name of the topic**, as it copies titles and links (RG-114): a topic renamed or stopped changes no past morning. `topic` still holds the key, so that the previous image names the five. `edition.TopicName` goes away.
- The key and the composite keys tie a link, its topic and its source to one user (RG-90). Tried on SQLite 3.54.0 of the Mac on 2026-12-17: a link across two users refused, the cascade, `link_only` still writable; a store test pins them on the driver of `go.mod` (modernc.org/sqlite v1.64.0).
- **Why the validators are cleared**: a quiet blog answers « nothing changed » for ever, so `last_article_at` would stay empty precisely for the silent sources. Price: 44 whole readings instead of some `304`, once.
- `topics` and `feed_topics` are not synchronised: no `change_seq`, no tombstone.

**The base of the NAS**: the migration, then `ApplyCatalogue` at the same start. The 44 rows keep their ids, articles and failures. A source already inactive stays so.

**Going back to the previous image**: goose ignores a version it does not know, and the old `SyncFeeds` would turn off every source that is not in its list and take back the addresses changed by hand. `docs/runbook-nas.md` (section 8) already asks to restore the backup made just before an update that holds a migration; the pull request says it again. The choices made since are lost, like the captures. Nothing of the watch breaks if the restore is forgotten: the sources turned off are in « Coupées », one gesture away.

**Starting links**. Every source of the second section serves a topic, so that the first morning reads exactly what it read the day before; a test of the catalogue proves it.

| Topics | Sources |
| --- | --- |
| The five | Hacker News |
| Java | Spring, Inside Java |
| Java, IA | InfoQ |
| Java, IA, Bases de données | Developpez |
| IA | OpenAI, Google DeepMind, Hugging Face, Simon Willison |
| IA, Infra | The New Stack, GitHub Changelog |
| IA, Entreprises | Next, Numerama, MIT Technology Review, TechCrunch |
| Infra | Kubernetes, CNCF, Docker, LinuxFr |
| Infra, Entreprises | The Register |
| Infra, Bases de données, Entreprises | Le Monde Informatique |
| Bases de données | PostgreSQL |
| Entreprises | BFM Entreprises, BBC Business, The Quantum Insider, Maddyness, Ars Technica, La Tribune |

**The other sources of the catalogue** are those of the table tested on 2026-12-17, with these points: « Le Revenu » not ticked; BFM Économie and BFM Entreprises take one media, « BFM », and BBC Economy the media « BBC » (RG-115); LinuxFr is also proposed for Linux; Zonebourse and jardin-eden.com never enter the list. The mockup named Variety for cinema: the tested list has IndieWire.

### D3. A link decides what is read, not where an article goes

A source is read when it is not cut and, outside the general news, when a followed topic uses it. The sorting still receives every article with every followed topic, and ties an event to the topic that suits it, whatever its source. The topic page says so.

This is what the prompt does today, so nothing changes in it, and nothing is lost: an InfoQ article about Kafka enters « Bases de données » although InfoQ is tied to Java and IA. It also gives the sentence of the mockup for free: a topic without a source is looked for in all the others.

*Alternative*: after the answer, drop an event whose articles all come from sources not tied to its topic. A link would be a real filter, but the event is then lost for every topic, in silence, and paid for. About 20 lines in `events.go` if Ghislain wants it (« Open question »). Sending the links of each article to the AI is a change of prompt.

### D4. What an edition reads of the choices

One SQL condition, `readFeeds` (not cut, and general or tied to a topic), is written once in `store/feeds.go` and used by `ActiveFeeds`, `EditionFacts`, `EditionCandidates` and the limit of D7. So a source cut at 23:00 is out of the edition of 5:00 with the articles already collected; turned on again, they count again within their 48 hours.

- The link-only mark of a page still looks at every article kept, cut sources included: cutting Le Monde must not open its pages to the AI through an aggregator (RG-112).
- The topics are read with the candidates, at the start of a try; a change made while an edition is being made counts the next day.
- **No source to read at all: no edition.** Otherwise the edition would wait an hour for a network, then say « Les sources n'ont pas pu être lues », which is false.
- `techWatch` keeps 10 events, in the order of the AI: the limit of RG-118, which 5 topics gave by themselves. The length of 6 minutes and its cut do not change.
- Without the AI (RG-116), nothing sorts: the section holds the 10 latest or most shared groups of all the sources of the topics.

### D5. When a request is full, every source keeps its turn

The groups that do not fit are dropped from the end. Today the end is the oldest lone article. With PC Gamer, Gematsu and IndieWire publishing all night, it would be the announcement the AMF or PostgreSQL made the afternoon before: the rare sources, for which a topic is followed, would vanish first and in silence.

For the second section only, `edition/turns.go` gives the order in which the groups are kept (`SortRequest.Keep`): those that hold a new article first (a lone old one cannot enter by itself); the most media; then by turns, the latest article of each source, the second latest of each, and so on. The cut then falls on the fifteenth article of the most talkative. The general news keep their order.

That order decides **what is left out, never how the rest is sent**: the groups kept stay in the order of the edition, as today. A request that fits is therefore the same, byte for byte, as without this change, and the first morning is too (task 4.5). The first version of this design put the groups themselves in that order, which changed every request of the section for nothing.

*Alternatives*: two sorting calls (twice the fixed part, a second bill, and two orders of relevance to merge into one); shorter summaries (the sorting judges on them); a limit of articles for each source (removes some even on quiet days).

### D6. The contract

Glossary: a source of the watch is a `feed`, a followed topic a `topic`.

```yaml
/api/news:                                  get    getNewsChoices      → 200 NewsChoices, no-store
/api/news/topics:                           post   followTopic         → 201 NewsTopic; 400, 409
/api/news/topics/{topic_id}:                patch  updateTopic         → 200 NewsTopic; 400, 404, 409
                                            delete unfollowTopic       → 204; 404
/api/news/topics/{topic_id}/feeds/{feed_id}: put   linkFeed            → 204; 400, 404, 409
                                            delete unlinkFeed          → 204; 404
/api/news/feeds/lookup:                     post   lookupFeed          → 200 FoundFeed; 400, 409
/api/news/feeds:                            post   addFeed             → 201 NewsFeed; 400, 409
/api/news/feeds/{feed_id}:                  patch  updateFeed          → 200 NewsFeed; 400, 404, 409
/api/news/feeds/{feed_id}/retry:            post   retryFeed           → 200 NewsFeed; 400, 404, 409

NewsChoices:    {topics: [NewsTopic], feeds: [NewsFeed], catalogue: {topics: [CatalogueTopic], general: [CatalogueFeed]},
                 editions_cost_usd: number, editions_cap_usd: number}
NewsTopic:      {id, key: string|null, name, text, feed_ids: [integer]}
NewsFeed:       {id, name, media, site, url, section: general|tech, language: string|null, link_only,
                 status: read|cut|unused|failing|silent, articles_per_week, retained,
                 last_article_at, last_success_at, last_attempt_at, failing_since: date-time|null,
                 failure: NewsFeedFailure|null}                       # the class of `failure_reason`
CatalogueTopic: {key, name, text, feeds: [CatalogueFeed]}             # the 16, followed or not
CatalogueFeed:  {key, name, site, language, articles_per_week: integer|null, note: string|null, ticked, feed_id: integer|null}
TopicFollow:    {key?: string, name, text, feed_ids: [integer], catalogue_feeds: [string]}
TopicPatch:     {name?, text?}
FeedLookup:     {address}
FoundFeed:      {url, name, site, language, articles_per_week, titles: [string], link_only, feed_id: integer|null}
FeedAdd:        {url? | catalogue_feed?, section, topic_ids: [integer]}
FeedPatch:      {active?, address?}
```

- **One answer for the whole page**: both sides show the same links, and a single query cannot disagree with itself. About 45 KB with everything followed. The app derives the proposals (a catalogue topic whose key is followed by nobody in `topics`), what a topic could still take, and the groups of the Sources side.
- Following and creating are one operation: a proposal is a form already filled. `key` says which one.
- `PUT` and `DELETE` of a link are idempotent. **Linking a source that was cut turns it on**: ticking it under a topic can only mean « read it ». Unlinking never cuts.
- `followTopic` ties under the same rules as `linkFeed`, the two below: they are one function of the store. A source of the catalogue that the user has by its key, or at its address, is the one they have; `catalogue.feed_id` names it, so that the app never proposes it as new.
- A general source cannot be linked (`400 about:blank`): it belongs to the Actualités (RG-110).
- **A link-only source is linked only to a topic the catalogue proposes it for** (Ars Technica and La Tribune, for « Entreprises et innovations »), so that one unticked there can be ticked again. To any other topic, one the user created included: `409 ai-refused`, nothing written, for nothing would tell whether its articles suit it (RG-127). The topic is known by its `key`, the source by its own: no new column.
- `cut`, then `unused`, win over `failing` and `silent`: Hippo does not judge what it does not read.
- `NewsFeed.name`, `titles` and the rest come from a site: plain text, cut, never HTML.
- Limits: 20 topics, 120 sources read (D7), `409 news-limit`. No list of a body is longer than these: each identifier costs a write under the lock of the database. They bound what the user adds. The starting list is given without counting: 5 topics and 44 sources can only pass them for choices made while the reading was off (`NEWS_ENABLED=false`), then turned on; nothing is refused nor lost, and the next addition answers `news-limit`.

| New type | Status | When |
| --- | --- | --- |
| `address-not-public` | 400 | The address, or where it leads, is local or private (RG-27) |
| `unknown-feed`, `unknown-topic` | 400 | A body names one that is unknown or another user's (RG-90) |
| `already-followed` | 409 | The proposal is followed, or the feed of that address is already held |
| `no-feed` | 409 | The site answers, but gives no feed |
| `site-unreachable` | 409 | The site gives no usable answer in time |
| `ai-refused` | 409 | The site refuses the AI: not for a topic, but one the catalogue proposes its source for (RG-127) |
| `news-limit` | 409 | 20 topics or 120 sources read |

`invalid-url` and `name-taken` exist, and their description grows. Never `502` nor `504` for a site that fails: the app reads them as « no answer of the NAS ».

**Conflicts**: two iPhones that change one topic, the last one wins; a topic or a source gone is a `404`; a lost answer sent again gives `already-followed`, and the page read again shows the source. Every check that reads the database is in the transaction that writes.

*Alternatives*: `GET /api/sync` (online only was decided, and RG-113 keeps the watch out of it); separate lists of topics and sources (three requests for one screen, and two states between them).

### D7. Finding a feed from an address, safely

`extraction.FeedFinder`, the one new thing that contacts a site, with the client, the address policy, the user agent and the limits of the extraction:

```go
func (f *FeedFinder) Find(ctx context.Context, address string) (FoundFeed, error) // from the address of a site or of a feed
func (f *FeedFinder) Read(ctx context.Context, address string) (FoundFeed, error) // that feed only
func (f *FeedFinder) Ask(ctx context.Context, address string) error               // does it answer? without robots.txt: a retry
type FindError struct{ Reason string } // invalid, not_public, unreachable, no_feed: never an address nor a network error
```

1. **Address**: spaces removed, `https://` added when there is no scheme; `http` and `https` only, a host with a dot or an IP address, which the policy then judges, a port that is one, no user name nor password, 2,000 characters at most as it is asked. It is kept in one form: host in lower case and in ASCII (`idna`, of the module already used), without the usual port of its scheme.
2. **Ask it once.** A feed: done. A page: its first 5 `<link rel="alternate">` of a feed type, in order, read by the tokenizer that already reads summaries, without building a tree. The first `<base>` that has an address counts alone, as HTML says: each one resolved on the one before makes it longer, and a page of 2 MB took minutes of a core. The reading of the page stops with the search. None declared: `/feed`, `/rss.xml`, `/feed.xml`, `/atom.xml`. The first that is a feed wins; one at a local address is passed over, and is the reason given only when nothing else is found. So 6 requests of feeds at most, whatever the page declares. A `404` or a `410` is a site that answers without a feed; any other error status is a site that gives nothing usable.
3. **May the AI read it?** `robots.txt` as each morning (RG-121), for the pages of the three latest articles, or the site without any. All refused by a rule: link-only. A file that cannot be read is not a lasting refusal: the source is added whole, and the check of each morning protects its articles.
   What the catalogue gives as link-only is link-only, whatever the rules of its site say that day.
4. 30 seconds in all, the wait for the search before included, 10 for a request, one search at a time for the service; a second one waits. The stop of the service ends it (`Abort`, as the immediate analysis); cancelled that way or by the app, it answers `503` and logs no error. The app gives up after 40 seconds, the server's own limit is 60 (`cmd/hippo/main.go:316`).

**What protects**, all existing and reused: the policy is checked on the address really dialled, so a name that resolves to `192.168.…`, a DNS that changes its mind and a redirect are refused alike; 2 MiB after decompression, 10 redirects; 5,000 entries, depth and length of tags bounded by `parseFeed`; titles are plain text. Nothing is stored by a lookup.

**`addFeed` trusts nothing the app sends**: it reads the address again, and what it stores is what it just read. An address of the catalogue, typed by hand, gets the key and the name of the catalogue, so that following its topic later finds it. An address already held, compared as RG-05 compares links, is `already-followed`, and so is one that redirects to it. The address stored is the one asked, not the one it leads to, which may be of a day. `catalogue_feed` adds one of the catalogue without asking its site.

**The media of an added source** (RG-115) is the one of a source held or in the catalogue whose site has the same registrable domain, otherwise its own name: a second feed of Libération must not make an event of two media. Known gaps: `bbc.com` and `bbci.co.uk`; two authors of one platform that is not in the public suffix list, taken for one media.

**The pace** is the number of articles of the last 7 days; a feed that holds less than a week is taken to go on as it does, over a day at least.

**120 sources read.** A round asks them one by one, 15 seconds each at worst: 30 minutes when all time out. `lastCall` goes from 30 to 45 minutes, so that such a round on a late wake-up still ends before noon. With the sixteen topics and all their sources, the catalogue gives 105.

*Alternatives*: the app sends back what the lookup found (the phone would decide what is link-only); the page read in the child process (needed by Readability, not by a tokenizer); all feeds of a page shown for a choice (most declare the articles, then the comments; the address of a precise feed can be pasted).

### D8. Failing, silent, retry

- **Failing**: without an answer for more than 24 hours, the threshold at which RG-111 slows down. One missed round at 7:00 is not shown as a failure; the page of the source gives the last attempt.
- **Silent**: the site answers, and its latest article is more than 30 days old. Information, never in « À regarder ». `last_article_at` is the latest date of the whole feed at each reading, before the 7-day filter; unknown is not silent. The mockup says « habituel pour ce blog »: not known from 30 days of articles, so the text says « Ce n'est pas une panne. » and the date.
- **Retained**: the articles of `feed_entries` whose page is in an edition. Both are kept 30 days from about the same day, so the count is exact; a page announced by two sources counts for both. No table.
- **Retry**: asks the feed. It answers: the failure, the last attempt and the validators are cleared, and the loop reads it within 15 minutes. It does not: nothing is written, the reason is answered. The handler **never saves articles**: one saved beside an edition being made would be in neither that one, nor new for the next.
- **New address**: searched like an addition; validators, attempt and failure cleared, articles kept, `own_address` set, unless it is the one the catalogue gives to this source. Found link-only: summaries erased for a general one; refused for any other, whether a topic uses it or not, but at the address of the catalogue. Otherwise a source proposed for one topic could be sent to any site that refuses the AI, and keep its place there.
- **A source changed while the collector reads it**: before each request the collector reads the source again, and asks nothing to one that is cut. `SaveReading` and `SaveReadingFailure` carry the source as it was when asked, and write nothing when its address or its last attempt changed since: a retry that succeeded is not undone by the failure of the round under way. Without it, the validators of the former site would be sent to the new one, and the new one would wait for the next reading time.
- **Read again**, turned on or used by a topic again: its last attempt is cleared, so that it is asked within 15 minutes, failing or not (RG-111).

### D9. The prompts do not change

Read again for cinema, gardens and shares, word by word:

| Instruction | Still right? |
| --- | --- |
| « Nomme seulement ce qui est vraiment utile à un sujet suivi », following its `text` | Yes: the text carries the subject |
| « Utile : le lecteur apprend quelque chose de précis. Une version, une faille, une méthode, un contrat… » | Yes: the list is of examples. A date of release, a disease of tomatoes are precise facts |
| « À laisser : la publicité, les avis sans fait » | Wanted: promotions of games, reviews of films. The texts of « The eleven topics proposed » ask for facts, not for reviews |
| « Seuls les deux premiers de chaque sujet, une dizaine en tout suffit » | Exactly the new limit |
| « Si le text du sujet demande d'expliquer les termes » | Used by two new texts |
| « Entreprises et cours » | Written for all topics; what « Bourse et investissement » needs |
| « « tech » (veille tech) » | The one doubtful word: the model could hold a film for out of place. The topic is in the same message and says the contrary |

So nothing is sent that differs, but the topics themselves, which are data of the request. The key of a topic the user created is `theme-1`, `theme-2`… in the request: no identifier of the database leaves.

**The user's words are data**: JSON string values, 40 and 500 characters, white space collapsed. Words that ask for advice on shares change nothing to the checks of RG-119 and RG-120, which read the answer. They are the user's own: the risk is not an attack but something personal written there; the form says where it goes.

**In reserve, not in this change.** If the first mornings miss a topic that is not about computing although the articles were sent: in both prompts, the line of `section` becomes « - section : « general » (actualités) ou « tech » (les sujets que suit le lecteur, quels qu'ils soient). ». Versions 2 and 4, a trial on two mornings, about 0.07 $ of the 0.20 $ left in its envelope, Ghislain's agreement first. The same change would then also say « les actualités et les sujets qu'il suit » in the first sentence of `sort-prompt.md`, « # Section « tech » » in place of « # Veille tech » in `write-prompt.md`, and « les articles des sujets suivis » in the description of `sort-tech.schema.json`.

**The check of advice (RG-120) is corrected in this change**, not the rule: written for news of computing, it removed « disponible à l'achat » of a game and let pass « passe Octelis à l'achat ». With shares and games among the topics, both would be seen.

### D10. Cost

Prices of ADR-0043, 2.9 bytes a token; 480 bytes of request for an article announced each day, summary and second day included, as measured for 250 of them in `news-writing` (D13). 30.4 mornings.

| Topic added | Articles a day | Request | Input, a month |
| --- | --- | --- | --- |
| Développement web et mobile | 3 | 1 KB | 0.002 $ |
| Plantes et jardin | 9 | 4 KB | 0.005 $ |
| Linux · Sécurité | 15 · 16 | 7 · 8 KB | 0.008 $ each |
| Énergie et climat | 19 | 9 KB | 0.010 $ |
| Espace · Automobile · Apple | 31 each | 15 KB | 0.016 $ each |
| Cinéma · Bourse | 47 · 48 | 23 KB | 0.024 $ each |
| Jeux vidéo | 71 | 34 KB | 0.036 $ |

The thinking of the sorting grows too, by an amount that only the logs will give; counted as much again, a topic costs **1 to 7 cents a month**.

**Everything does not fit.** The five topics take 120 KB on a full day, the eleven others 154 KB: 274 KB for a request of 180. There is room for about 125 more articles a day, three or four talkative topics; beyond, D5 chooses, and `left_out` in the log counts. The input of that sorting can therefore never cost more than 0.19 $ a month, against 0.13 $ today.

| A month of full mornings | Today | Sixteen topics |
| --- | --- | --- |
| Measured on the fullest morning of the trial | 0.90 $ | 0.90 $ |
| Sorting: input up to its limit, thinking | | + 0.06 $, + 0.08 $ |
| Writing: 10 events more often than 8 | | + 0.06 $ |
| One answer in 18 asked again | | + 0.05 $ |
| **Total** | **0.90 $** | **about 1.15 $** |

A calculation, not a bill. One call is still 0.021 $ at most and a day 0.252 $ (RG-121): nothing in the ledger changes but `capUSD`, 1.50.

**At the cap**: the call does not leave, the edition gives titles and links until the 1st (RG-116), and the second section is then the latest news of every source without any sorting. The page shows the cost of the month and what happens at the cap. The captures keep 3.50 $ of the 5 at least; the other way round, captures that reach the budget stop the editions too (RG-81).

Other costs: about 10,000 articles more kept over 30 days, some 10 MB in the base and in each backup; a round of one to two minutes; a second `robots.txt` for each new site within the same 2 minutes. The first edition after following a talkative topic holds two days of it.

### D11. The app

`features/news`, online only. Nothing of the page is on the disk: one query, `['news']`, with the same settings as `useStats` (read at each opening, bounded at 10 seconds, the last answer kept in memory for the session), and once more: back from the background after more than an hour, unless a change waits or a sheet is open, for the choices shown can be changed and nothing tells their age. Without network the last answer of the session stays readable, dated, its gestures off; without any, one sentence and « Réessayer ». *Alternative*: a table in the copy, with its migration, its refresh and its emptying, to show offline settings that cannot be changed offline.

Writes follow « Écritures de gestion » of the conventions with their own key `['news']`: one at a time, never queued, `sendBounded`, the query read again after each. A switch shows its new place while it waits and returns if it is refused. What a change answered does to the choices is applied to those shown until they are read again: without it, a switch would go back between its answer and that read. The bound is 15 seconds, and 40 for what asks a site: the search, an address added or changed, a retry. An addition or a creation without answer may have been made: the alert says so, and the source is recognised by its address at the next read.

| Route | Screen |
| --- | --- |
| `(tabs)/(today)/news/index` | The two sides (`ChoiceSegment`) |
| `(tabs)/(today)/news/general` | Actualité générale: en français, en anglais, titres et liens seulement |
| `(tabs)/(today)/news/topic/[id]`, `news/feed/[id]` | A topic; a source, with its failure or its silence |
| `news-topic` (sheet; `key`, `id` or nothing) | One form: follow a proposal with its sources, change the words, create |
| `news-feed` (sheet; `topic`, `general`, `address` of a source, or nothing) | Add by address; under a topic, also tick one of the other sources |

- **Ways in**: « Régler ta veille » under the edition, in `EditionBlock` beside « Matins précédents »; a section « Ta veille » of Réglages, which uses `router.dismissTo`, as a failure does, so that the page is in the tab and not over a sheet.
- **`news-feed` opened from the side Sources** asks where the source goes, « Tes thèmes » or « Actualités »; one that refuses the AI goes to the Actualités without asking.
- **In a list, a source has two targets**: its name opens its page, its switch ties or cuts it. « EN » is not written under « En anglais ». On the page of a source, the row of « Lire cette source » says the same whatever its state: what is told of it changes below. The mockup shows the switch alone, and a way back from the page of a source to a topic: without the first target, nothing would lead there.
- **« Envoi au serveur… » is over the bottom of the screen**, after 0.3 second: at its top, as the sheets of the categories have it, it would move the list under the finger at each switch, and be out of view further down. The same place says for 4 seconds what was done when a sheet closes (« LWN.net ajoutée », « Jeux vidéo suivi »), the row being perhaps out of view, and that a gesture was lost because another change was being sent. « Ne plus suivre ce thème » is not greyed meanwhile, which would flicker at each switch: it says so instead of asking.
- **The name of a topic or of a source is in the page**, not in the large title of iOS, which cuts it at the end of its line.
- **Sources side**: « Ajouter une source » first, not last as in the mockup: up to 120 sources are below it. They are all drawn, without a virtualised list, as long as no slowness is measured. Then « À regarder » (failing), « Actualités » (one row), « Utilisées par tes thèmes », « Sans thème » (unused), « Coupées ».
- **A topic** lists its sources and those the catalogue proposes for it, off. A row unticked stays in its place until the screen is left, and keeps its height although it says less. That a topic has no source is said under its rows.
- **Cut for a topic or everywhere?** The switch under a topic undoes the link; « Lire cette source », on the page of the source, cuts it everywhere. When the last topic lets a source go, its row says « Plus lue : aucun thème ne l'utilise ».
- **Creating a topic** asks for a name and words, then opens its page, where sources are added. The mockup has sources in that sheet: a second sheet over a form not saved yet, for the same result.
- **Symbols and colours**: by catalogue key, from `CATEGORY_PALETTE`; a topic of the user has one symbol. An unknown key too.
- **A server without these routes** (`404`): « Cette page arrive avec la prochaine mise à jour du NAS. »

Texts that carry a rule, the others being those of the mockup:

| Where | Text |
| --- | --- |
| Page, both sides | « Un changement compte dès la prochaine édition. » |
| Thèmes | « 10 événements au plus par matin, 2 par thème. » |
| Cost | « 0,41 $ sur 1,50 $ », « Compté dans ton budget total. Au plafond, l'édition donne les titres seuls jusqu'au 1er du mois. » |
| Words of a topic | « Ces mots partent à l'IA chaque matin : n'y mets rien de personnel. » |
| A topic | « L'IA range chaque article dans le thème qui lui va le mieux, quelle que soit sa source. » |
| Stop a topic | « Ne plus suivre « X » ? Tes mots et ses liens seront oubliés. Tes sources restent, et les éditions déjà faites ne changent pas. » |
| Bourse et investissement | « Des faits et leurs sources, jamais un conseil. » |
| Without network | « Hors ligne. Ta veille se règle quand le NAS répond. » |

### D12. « Ta veille » is a name, `tech` stays the key

Two strings of `features/edition/texts.ts`, so that the past editions follow at once: « Ta veille » and « Rien d'utile à tes thèmes. ». The member `tech` of the contract, the `section` of the database, the steps of `edition_calls` and the prompts keep their word: renaming them would rewrite five tables and cut the installed app from its editions, for nothing that the user sees. The glossary says it once.

### D13. Guarantees on the paths touched

- **RG-90**: `user_id` in every query, and in every key between the tables. Ten entries in the isolation sweep, a topic and a source of its own for each user, with their markers; the choices join « the other user's state ».
- **RG-12, RG-81**: no path from these routes to the AI (depguard `news-knows-no-http`, which also bans `analysis`); the sweep proves that nothing is sent. The reservation of each call is untouched.
- **RG-112**: what a link-only source gives is still refused a summary by the database; the test of the link-only page announced by an aggregator gains the case of a source cut.
- **RG-27, RG-92**: `FeedFinder` dials through the same policy; a test server on `127.0.0.1` refused under the policy of production.
- **RG-124**: deleting an edition deletes its topic name. The words of a topic are not a trace of what was read.
- **Logs** (ADR-0027): the route pattern, counts, keys; the key of an added source says nothing of it. Never an address typed, a name of topic, a word of its text.
- `getNewsChoices` answers `no-store`, as the editions: what someone follows is personal.

## Adversarial pass (2026-12-17)

| Attack on the first version | Result |
| --- | --- |
| A quiet blog always answers `304` | never « silencieuse »: the validators are cleared once (D2) |
| Just after the update, no source has a last date | all 44 « silencieuses » for two hours: unknown is not silent (D8) |
| « Réessayer » at 5:01, while the edition is being made | its articles were in no edition, then no longer new: the handler never saves (D8) |
| A source cut at 23:00 | its articles of the day still entered at 5:00: candidates come from read sources only (D4) |
| Le Monde cut, then announced by an aggregator | its pages would have reached the AI: the link-only mark still looks at cut sources (D4) |
| Everything cut | an hour of waiting, then « Les sources n'ont pas pu être lues »: no edition instead (D4) |
| Eleven topics followed | the rare sources left out first: by turns (D5) |
| 105 sources that time out at 11:29 | the edition missed noon: `lastCall`, and 120 sources at most (D7) |
| A topic followed, its source already added by hand | the same feed twice, two media for one: held by address, media by domain (D7) |
| `robots.txt` in error on the day of the addition | link-only for ever: only a rule refuses for good (D7) |
| A topic stopped at each restart, all five | the starting topics came back: `news_started`, not « the user has no topic » (D1) |
| A topic renamed | the past mornings were renamed or lost their name: the name is copied (D2) |
| The site answers `502` through our API | « NAS injoignable » in the app: `409` (D6) |
| A key made from the name of a topic | the name in the path, the problems and the request: an integer, and `theme-1` (D6, D9) |

What remains, accepted: « Risks ».

## Rules to write in `docs/metier.md` (French)

- **RG-126 — Thèmes suivis.** Un thème a un nom et un texte libre, qui dit ce qui intéresse l'utilisateur et ce qu'il ne veut pas. Les deux partent à l'IA chaque matin (RG-121), et l'appli le dit là où ils s'écrivent. Hippo propose seize thèmes, chacun avec ses sources ; les cinq premiers sont suivis au départ. L'utilisateur suit un thème proposé après avoir vu ses mots et ses sources, en change les mots, en crée un, ou ne le suit plus : ses mots et ses liens sont alors oubliés, ses sources restent. Vingt thèmes au plus. Hippo ne change jamais les mots d'un thème suivi. Un thème et une source sont reliés ou détachés depuis l'un ou l'autre, et une source peut servir plusieurs thèmes. Le lien décide de ce qui est lu, pas du classement : l'IA range un article dans le thème qui lui va le mieux, quelle que soit sa source, et cherche un thème sans source dans toutes les autres. Une édition garde le nom que le thème avait ce matin-là. *(Ajoutée le 17 décembre 2026 avec Ghislain.)*
- **RG-127 — Choisir ses sources.** Toute source de veille, des Actualités comme d'un thème, peut être coupée, puis remise. Coupée, elle n'est plus lue nulle part et rien d'elle n'entre dans l'édition suivante. Une source qu'aucun thème suivi n'utilise n'est plus lue non plus, sauf en Actualités. Une source s'ajoute par l'adresse de son site : Hippo cherche son flux, montre son nom, sa langue, son rythme et trois titres, et dit si l'IA a le droit de la lire ; sinon, il dit pourquoi et quoi faire. Un site qui refuse l'IA peut entrer dans les Actualités, en lien seul (RG-112), mais ne s'ajoute pas à un thème : rien ne dirait si ses articles y sont pertinents. Les rares sources en lien seul que Hippo y a mises y restent ; elles comptent comme un média de plus, sans jamais faire entrer un événement à elles seules (RG-118). Une même adresse n'est suivie qu'une fois, et 120 sources au plus sont lues. Une source qui ne répond plus depuis plus de 24 heures est signalée, avec sa dernière réponse et son dernier essai : on peut réessayer, changer l'adresse ou la couper. Une source qui répond mais n'a rien publié depuis 30 jours est silencieuse : c'est une information, pas une panne. Chaque source dit combien de ses articles des 30 derniers jours sont entrés dans une édition (« retenus »). Thèmes et sources se règlent en ligne seulement et comptent dès l'édition suivante. Une mise à jour de Hippo ne défait aucun de ces choix ; elle corrige le nom, l'adresse ou le lien seul d'une source qu'il propose ; l'adresse et le lien seul, sauf si l'utilisateur a changé l'adresse. *(Ajoutée le 17 décembre 2026 avec Ghislain.)*

Completed, each dated « le 17 décembre 2026 avec Ghislain »:

| Rule | Change |
| --- | --- |
| RG-92 | After « rien sur l'utilisateur ne lui est envoyé » of the third exception: « Quand l'utilisateur ajoute une source, en change l'adresse ou réessaie, Hippo demande au site l'adresse donnée, les flux qu'il annonce ou leurs adresses habituelles, et son `robots.txt`, rien de plus. » In the fourth: « les sujets suivis » becomes « le nom et le texte des thèmes suivis » |
| RG-110 | « Actualités ou Ta veille » ; the last sentence: « Hippo arrive avec une liste de départ, dont toutes les sources sont actives ; l'utilisateur en fait ensuite ce qu'il veut (RG-127). » |
| RG-111 | « Les sources actives » becomes « Les sources à lire (RG-127) »; « jusqu'à ce qu'elle réponde de nouveau, ou que l'utilisateur réessaie. Une source ajoutée ou remise est lue sans attendre le relevé suivant. » |
| RG-114 | « la Veille tech » becomes « Ta veille » ; added: « Sans aucune source à lire, il n'y a pas d'édition. » |
| RG-116 | « La Veille tech » becomes « Ta veille » |
| RG-117 | « Les événements de Ta veille n'ont pas de niveau d'importance. » |
| RG-118 | « **Ta veille** (la Veille tech jusqu'au 17 décembre 2026). Un événement y entre quand il est pertinent pour un thème suivi (RG-126), 2 au plus par thème et 10 en tout. » ; the rest with « Ta veille » |
| RG-121 | « le nom et le texte des thèmes suivis » ; « 1,50 $ par mois au plus » ; « choisi pour Ta veille » |
| RG-122 | « Ta veille » ; « le nom de son thème » ; added: « Sous l'édition, une ligne ouvre la page Ta veille (RG-126). » |

In § 8: « Un thème suivi occupe 2 places au maximum ». RG-112 does not change here: `news-keep` rewrites it.

## The eleven topics proposed

Same style as the five of today: what interests, then what is not wanted. Read again by `prompt-engineer`, since they are sent as they are; no trial.

| `key` | Nom | Texte |
| --- | --- | --- |
| `finance` | Bourse et investissement | Résultats publiés et contrats signés d'entreprises cotées, décisions des banques centrales et des régulateurs, mouvements de marché marquants et leurs causes d'après les articles ; des faits sourcés, pas de conseil ni d'avis d'analyste sur une action, pas de prévision de cours, pas de compte rendu quotidien des marchés. |
| `security` | Sécurité informatique | Failles et versions qui les corrigent, fuites de données, attaques et leurs méthodes, mesures de protection, décisions de la CNIL ; pas de publicité pour un produit, pas de sondages d'éditeurs de logiciels. |
| `linux` | Linux et auto-hébergement | Distributions, noyau, logiciels libres à installer chez soi, sauvegarde et réseau domestique, ce que change une nouvelle version ; pas de bons plans. |
| `web` | Développement web et mobile | React, React Native, Expo et TypeScript avant tout, aussi CSS, accessibilité et performance, nouvelles versions et ruptures de compatibilité ; pas de tutoriels pour débutants. |
| `apple` | Produits Apple | Nouveaux appareils, versions d'iOS et de macOS et ce qu'elles changent à l'usage, règles de l'App Store ; pas de rumeurs, pas de promotions. |
| `space` | Espace et sciences | Missions spatiales, astronomie, découvertes en physique, en biologie et en santé, avec la méthode et les limites de l'étude si l'article les donne ; expliquer les termes ; pas de découverte annoncée sans étude. |
| `energy` | Énergie et climat | Production d'électricité, énergies renouvelables, nucléaire, réseaux électriques, températures et émissions mesurées, lois votées et projets lancés ; expliquer les termes ; pas de tribunes d'opinion. |
| `games` | Jeux vidéo | Jeux et dates de sortie annoncés, studios, consoles, mises à jour importantes ; pas de rumeurs, pas de bons plans, pas de solutions de jeu. |
| `movies` | Cinéma et séries | Sorties, projets confirmés, festivals, récompenses, fréquentation des salles ; pas de critiques, pas de vie privée des acteurs, pas de révélation de l'intrigue. |
| `cars` | Automobile et mobilité | Voitures électriques, nouveaux modèles, recharge, transports en commun, trains et vélo, règles et aides publiques ; pas d'essais sponsorisés, pas de sport automobile. |
| `garden` | Plantes et jardin | Travaux de saison et méthodes de culture, au jardin et pour les plantes d'intérieur, maladies et ravageurs, variétés, économies d'eau ; pas de promotions. |

## Vocabulary

| Term | Code | Change |
| --- | --- | --- |
| Thème suivi | `topic`, table `topics` | Replaces « sujet suivi », the word of the screens. Near « thème choisi » (`ThemeChoice`, the look of the app): the glossary says that they have nothing in common, and no code calls a topic `theme`, but for the key `theme-1` sent to the AI (D9) |
| Ta veille | section `tech`; page `NewsScreen` | Replaces « Veille tech ». Ghislain gave one name to two things, the second section and the page, which also holds the Actualités. « La veille » alone stays the whole |
| Catalogue | `news.Catalogue` | New: what Hippo proposes; the « liste de départ » is the part given at first |
| Source coupée, sans thème, en panne, silencieuse | `cut`, `unused`, `failing`, `silent` | New: the states of a source |
| Retenu | `retained` | New: an article that entered an edition. Not « gardé », which makes an item (`news-keep`) |

## ADR to write (next free number, just before the merge)

**Title**: Les choix de veille appartiennent à l'utilisateur, le catalogue les propose. **Amends** ADR-0044 for its cap. **Context**: the list in the code was the truth, rewritten at each start; the user now chooses. **Decision**: topics, links and cut sources live in the database; the catalogue gives once, proposes, and corrects only an address the user left alone; the editions cost 1.50 $ a month at most, still a constant. **Consequences**: a source added to the code reaches nobody by itself; a source the maintainers remove stays with its user; going back needs the backup. **Rejected**: those of D1.

## Beside `news-keep`

| File | `news-keep` | Here |
| --- | --- | --- |
| `edition/try.go` | `askSites` | One line for the topics, one for the turns |
| `edition/edition.go` | yes | The topics of a try, `lastCall`, no source no edition |
| `store/editions.go` | yes | The condition of D4 in two queries, `topic_name` when saving |
| `store/editions_read.go`, `edition/reader.go` | `edition_articles.link_only` | `topic_name` instead of `TopicName` |
| `httpapi/editions.go` | yes | Nothing |
| `api/openapi.yaml` and what it generates | `EditionArticle` | New paths and schemas, apart; the version |
| `features/edition/*` | « Garder », a badge | `texts.ts` (two strings), `EditionBlock` (one line). **Not `StoryRow.tsx`** |
| `docs/metier.md` | RG-92, RG-112, RG-122, RG-125 | RG-92 and RG-122: one sentence each, added on its text |
| Migration, `sweepEntries`, `implementedOperations` | yes | yes |

Everything else is in new files. `main` is merged into the branch before the first slice (00022 is there), then before the slice of the app, and again before the merge. The second to merge takes the next number; no deferred merge while another open pull request carries a migration.

## Where to cut

One pull request, three slices, each reviewed apart and leaving `make check` green:

1. **The choices decide** (groups 1 to 4): rules, contract, migration, catalogue, what is read, the edition. Seen by nobody, and the edition of the next morning is the same.
2. **The routes** (groups 5 and 6): reading, topics, links, cut; then the search of a feed, reviewed for its safety.
3. **The app** (groups 7 to 9).

## Risks / Trade-offs

- [The AI treats a topic outside computing less well] → no trial: the first mornings tell, the remedy is written (D9).
- [The longest sorting: its thinking could reach its limit of 24,000 tokens; the longest seen was 10,119 for 118 KB] → outcome `cut` in the log, that section made without the AI. To watch when several topics are added.
- [With many topics, the same three or four take the 10 places] → the order is the relevance the AI gives; decided by Ghislain.
- [« Bourse et investissement » brings more advice in its sources] → its words, the prompt and the checks of RG-120, all in force; no source of signals in the catalogue. Advice in other words can still pass, as today.
- [A site in the catalogue disappears or refuses] → seen as failing, or link-only each morning.
- [A source added by mistake stays in « Coupées »] → accepted: no deletion in this change.
- [A feed whose address holds a secret] → stored and shown to its user only, never logged; the backups hold it.

## Migration Plan

1. `main` merged, the number of the migration and the version of the contract taken, then the merge. The nightly backup precedes the update (RG-98, RG-99).
2. At the start: the migration, then the topics and links. The log says `news choices started`, with `topics` 5, `added` 0 (the 44 sources are held already), `links` 44 and `changed` 44 (their site and language); the next round reads 44 sources, all whole.
3. The edition of 5:00 has the same topics as the day before, and sends the same requests but for one word: the articles of BFM Entreprises bear the media « BFM » (D2).
4. The app is rebuilt by Ghislain; the one installed keeps working, and still says « Veille tech ».

Rollback: the previous image **with the backup made before the update** (runbook, section 8).

## Open question

One, not settled by the decisions, and not blocking: **does unticking a source under a topic also stop its articles from being filed there?** Example: InfoQ is tied to Java and IA; it publishes an article on PostgreSQL. With D3 it can appear under « Bases de données ». The other answer would drop it. D3 is built unless Ghislain says otherwise.
