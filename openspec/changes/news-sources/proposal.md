# Proposal

Backlog story: **E8-05 — Choisir ses sujets et ses sources dans l'appli** (epic E8 — Veille). Sixth of seven changes, framed with Ghislain on 2026-12-16 and 2026-12-17. `news-keep` (E8-04) is made in parallel and probably merges first.

Rules: RG-12, RG-27, RG-81, RG-90, RG-98, RG-102, RG-112, RG-113, RG-115, RG-119, RG-120, RG-124; **RG-126 and RG-127 (new)**; **RG-92, RG-110, RG-111, RG-114, RG-116, RG-117, RG-118, RG-121, RG-122 (completed)** · ADRs: ADR-0017, ADR-0018, ADR-0022, ADR-0027, ADR-0032, ADR-0033, ADR-0035, ADR-0041, ADR-0044. **One new ADR**: what the user chooses in the watch is the user's, and the editions cost 1.50 $ a month at most (amends ADR-0044).

## Why

The topics and the sources of the morning edition are written in the code. Ghislain cannot ask for a subject, remove a source that brings him nothing, nor see that one no longer answers. He wants an edition that follows what interests him, beyond computing, and to change it from the iPhone.

## What Changes

- **Decisions taken with Ghislain on 2026-12-17**:
  - One page, « Ta veille », with two sides, Thèmes and Sources, opened from the edition and from Réglages. A link between a topic and a source is made and undone from both sides; a source may serve several topics.
  - A topic is a name and free words. Following a proposed one, changing its words, stopping it, creating one. The five topics of today stay followed; eleven are proposed, off.
  - Any source, of the general news too, can be cut, which stops it everywhere, and added by the address of its site. A source that no followed topic uses is no longer read.
  - A failing source and a silent one are two states. Each source tells how many of its articles entered an edition in 30 days.
  - The second section of the edition is called « Ta veille »: 10 events at most, 2 for each topic.
  - The editions cost 1.50 $ a month at most, inside the 5 $.
  - Changes are made online only and count from the next edition.
- **Server**: topics and links in the database, a catalogue in the code that proposes and no longer imposes, the search of a feed from the address of a site, ten operations.
- **App**: the page, its screens and sheets, two ways in, the new name of the section.
- **Rules in `docs/metier.md`**: French wording in design.md, « Rules to write ». RG-126 and RG-127 are enough, with nine existing rules completed.

## Non-goals

- Any change to the prompts, to their schemas or to the model (design D9).
- Sorting by topic inside the edition, an order of topics, more places for one of them, a topic in the general news.
- Deleting a source or renaming one: it is cut, its articles stay until their 30 days.
- Offline changes, a copy of the page on the iPhone, a notification when a source fails.
- Importing or exporting lists of feeds (OPML), reading a site that publishes no feed, feeds behind an account.
- Making something of an article from the edition (`news-keep`), following an event (`news-follow`), keeping the edition of the day before until the new one arrives (added to the backlog only).

## Capabilities

### New Capabilities

- `news-choices`: what the API answers of the topics and sources of a user, and how they change; finding the feed of a site.
- `news-choices-screen`: the page « Ta veille » of the app.

### Modified Capabilities

- `news-collection`: the starting list is given once, its corrections reach only what the user left alone; which sources are read.
- `news-edition`: only the sources read feed an edition.
- `news-writing`: the followed topics come from the user; 10 events at most in the second section; what is left out when a request is full; the cap of 1.50 $.
- `edition-reading`: an event keeps the name its topic had that morning.
- `edition-screen`: « Ta veille »; the way to the page.
- `settings-screen`: the way to the page.

## Impact

- **AI cost**: no call is added. A longer sorting each morning: 1 to 7 cents a month for each topic added, about 1.15 $ a month with the sixteen topics when every morning is full, against 0.90 $ today; 1.50 $ at most by the cap, then editions of titles until the 1st (design D10).
- **Private items**: none read, none sent (RG-12). New in what the AI receives: the name and the words the user writes for a topic. The screen says so where they are written.
- **Persisted data**: one migration, additive: two tables, four columns on `feeds`, one on `edition_stories`. No article nor edition is lost. No change to the copy of the iPhone.
- **API contract**: ten operations, eight problem types. Nothing existing changes but the description of two members.
- **Prompt or fiche schemas**: none.
- **Data leaving the NAS**: when the user adds, corrects or retries a source, Hippo asks that site for the address given and its feed, then the sites of its three latest articles for their `robots.txt`; nothing about the user (RG-92 completed).
- **Dependencies, environment variables, `infra/`**: none.
- **Parallel work**: `news-keep` touches some of the same files (design, « Beside news-keep »). `main` already holds migration 00022 and contract 0.13.0.

## Questions for Ghislain

One, in design.md, « Open question »: what a link means for the sorting. The design takes the answer that loses nothing and works without any other.

User QA: no checklist. Ghislain judges by using the app each morning and sends what he notices; the merge needs a clean CI and a clean review.
