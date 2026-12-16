# Proposal

Backlog story: **E8-02 — Composer l'édition du matin** (epic E8 — Veille, framed with Ghislain on 2026-12-15 and 2026-12-16), **first half: the edition without AI**. Second of seven changes: `news-collect` (done), `news-edition`, `news-writing` (the AI half), `news-today` (shows the edition in the app), `news-keep`, `news-sources`, `news-follow`.

Rules: RG-12, RG-90, RG-98, RG-99, RG-110 to RG-113, **RG-114 to RG-116 (new, below)** · ADRs: ADR-0004, ADR-0022, ADR-0027, ADR-0032, ADR-0033, ADR-0041. No new ADR: nothing here is hard to undo.

## Why

The articles of 37 sources are collected since `news-collect`, about 1,000 a day: nobody reads that. Ghislain wants, at breakfast, what happened and what matters for his interests, in a few minutes. This change makes one edition each morning with what the NAS can do alone: gather the articles about the same event, keep the events several media tell, and store their titles and links. It costs nothing, it gives `news-writing` real groups to measure before anything is paid, and it stays as the fallback on the days the AI does not answer.

## What Changes

- **Decisions taken with Ghislain**:
  - 2026-12-15: general news first, the tech watch below, then an end; no filling.
  - 2026-12-16: an event enters the general news when **at least 2 media** announced it; a fifth topic, companies and their innovations, with its sources.
- **New rules in `docs/metier.md`, section « Veille »**:
  - **RG-114 — Édition du matin.** One edition a day, made after the 5:00 reading, from the articles of the last 48 hours that no edition gave yet; an event enters only if it has something new since the previous edition. If the NAS sleeps at 5:00, it is made when the NAS wakes up, until noon; after noon there is none that day, and its articles go to the next one. A day with nothing worth telling gives an edition that says so; when the sources could not be read, the edition says that instead. An edition keeps its own copy of the titles and links, and is deleted after 30 days.
  - **RG-115 — Actualités.** 10 events at most, no minimum. An event enters when at least 2 media announced it, link-only sources included. Two sources of one media count for one. (The entry of an event by its importance comes with `news-writing`.)
  - **RG-116 — Édition sans IA.** The edition gives the titles of the articles grouped by event, with their media and links, and no written text. The events told by the most media come first, then the latest. In the tech watch, 10 events at most, and an article alone may enter.
- **Seven more starting sources**, for the fifth topic, in the tech watch, tested on 2026-12-16 (dated feeds, `robots.txt` read): BFM Entreprises, BBC Business, The Quantum Insider, Maddyness, MIT Technology Review, TechCrunch read in full; La Tribune link-only. Each source now names its **media**: BBC World and BBC Business are one.
- **The making of the edition**, in the loop that reads the sources: the articles of the window, a grouping by the words of their titles, the order, the storage. The grouping was measured on 904 real articles (design).
- **Vocabulary**: « édition » (`edition`) replaces « digest », and « L'essentiel du jour » disappears: one word for the morning selection.

## Non-goals

- Any AI call: topics, relevance, importance, written sentences and their checks, reading of `robots.txt`, full text of the tech articles, costs, paid trial. All of it is `news-writing`.
- Any screen and any API route (`news-today`); the light trace of § 8. Until then the edition is visible in the database and the logs only.
- Gathering the same event told in French and in English: words cannot do it, `news-writing` will.
- Choosing sources or topics (`news-sources`).

## Capabilities

### New Capabilities

- `news-edition`: when the morning edition is made, from which articles, how they are grouped, what enters and in which order, what is kept and for how long.

### Modified Capabilities

- `news-collection`: the starting list has 44 sources, each with its media.

## Impact

- **AI cost**: none.
- **Private items**: none are read nor sent. No item is involved.
- **Persisted data**: one migration (`00017`): a column on the sources, three new tables; no row of an item is touched. An edition is at most 20 events, a few kilobytes a day, in each nightly backup (RG-98).
- **Data leaving the NAS**: seven more public feeds (RG-92, third exception, unchanged).
- **API contract, prompt, fiche schemas**: none.
- **Dependencies**: none. **Configuration**: no new variable, so the nightly update of the NAS needs nothing in its `.env` (RG-99). `NEWS_ENABLED` turns the edition on with the reading.
- **Docs**: `metier.md` (RG-114 to RG-116, § 1, § 3, § 8), `glossary.md`, `spec-v1.md`, `backlog.md`, conventions, runbook.
- **Parallel work**: `feat/haiku-5-5` and the Reels changes may take the migration number. `main` is merged into the branch just before merging, the migration renumbered if needed, the CI run again; no deferred merge while another open pull request carries a migration.

User QA: no (nothing visible in the app).
