# Proposal

Backlog story: **E8-01 — Relevé des sources de veille** (new epic **E8 — Veille (V2)**, framed with Ghislain on 2026-12-15). First of six changes: `news-collect`, `news-edition`, `news-today` (first usable version), `news-keep`, `news-sources`, `news-follow`.

Rules: RG-05, RG-12, RG-23, RG-27, RG-79, RG-90, **RG-92 (third exception)**, RG-98, **RG-110 to RG-113 (new, below)** · ADRs: ADR-0004, ADR-0005, ADR-0019, ADR-0022, ADR-0027, ADR-0032, ADR-0033, ADR-0038, **ADR-0041 (new: the watch articles are kept apart from the items)**.

## Why

Ghislain wants a morning edition of the news (general news and tech watch). It needs the articles published since the day before, and they cannot be fetched once a night: measured on 2026-12-15, the feed of Le Monde covers 6 hours, Numerama 7.6 hours, Libération 9 hours. The backend must therefore read the feeds during the day and keep what they announced, before any AI is involved.

## What Changes

- **Decisions taken with Ghislain (2026-12-15)**:
  1. A watch article is **not an item**. It becomes one only when Ghislain keeps it (`news-keep`). The V2 decision « les articles de veille passent par le même pipeline que les captures » is narrowed to the kept ones.
  2. An article not kept is **deleted after 30 days** (already decided for V2).
  3. A publisher whose `robots.txt` refuses Anthropic's on-demand agent (`Claude-User`) is a **link-only source**: the NAS reads its titles and links, nothing of it ever goes to the AI.
- **New rules in `docs/metier.md`, section « Veille »** (they write down those decisions and the behaviour shown to him in the framing, nothing more):
  - **RG-110 — Source de veille.** A source belongs to a section, general news or tech watch, and is either read in full or link-only. Hippo comes with a starting list, all active.
  - **RG-111 — Relevé.** The active sources are read every 2 hours, at the odd hours of Paris, without AI. A source that has failed for more than 24 hours is asked once a day, until it answers again. A local or private address is never read (RG-27).
  - **RG-112 — Source en lien seul.** Only the title, the link and the dates of its articles are kept; the watch sends nothing of it to the AI. What happens when Ghislain keeps such an article is settled with `news-keep`.
  - **RG-113 — Article de veille.** It is not an item: absent from the library, the search, the synchronisation and the export. An article published more than 7 days before the reading is not kept (confirmed by Ghislain on 2026-12-15). It is deleted 30 days after it was collected; it stays in the backups until they are erased (RG-98).
- **RG-92, third exception**: the reading of a feed asks its own site for that feed; nothing about the user is sent. Same nature as the extraction of a link.
- **The starting list**: 37 sources, tested on 2026-12-15 with the user agent of Hippo, each with a dated feed under 2 MB and a `robots.txt` that was read; 6 of them are link-only. The exact list is in the design. The GitHub release feeds are left out: the `robots.txt` of github.com refuses them.
- **Background reading of the feeds** in the backend, at fixed times so that a reading always ends before the morning edition: conditional requests, bounded size and time, RSS 2.0, RSS 1.0 and Atom, the existing address policy and HTTP client of the extraction.
- **Storage** of the sources, the facts about their last readings and their articles, per user.
- **A switch** (`NEWS_ENABLED`), off by default in the binary, so that no test nor `make dev` reaches the network, and set by the compose files themselves: a new line required in the `.env` of the NAS would stop its nightly update (RG-99).

## Non-goals

- Any AI call, sorting, grouping or edition (`news-edition`), any screen (`news-today`), keeping an article (`news-keep`), choosing, adding or turning off a source, or seeing a failure, in the app (`news-sources`, which also settles when a source counts as down), following a story (`news-follow`).
- Any API route: nothing reads the articles before `news-edition`. The result is visible in the logs only.
- The full text of an article, images, podcasts. Only what the feed announces is kept.
- Reading `robots.txt` at run time: the starting list is checked by hand. `news-edition` settles how a publisher that changes its mind is noticed before anything is sent to the AI.
- The light trace of a watch article after 30 days (`docs/metier.md` § 8): it records what the user opened or ignored, so it belongs to `news-today`; nothing here removes that decision.

## Capabilities

### New Capabilities

- `news-collection`: the sources of the watch, their periodic reading, what is kept of an article, its deletion, and the state of a source that fails.

### Modified Capabilities

None. The address policy and the HTTP rules of `item-extraction` are reused, unchanged.

## Impact

- **AI cost**: none.
- **Private items**: none are read nor sent. No item is involved.
- **Persisted data**: one migration, new tables only; nothing existing is rewritten. About 1,000 articles a day, title and summary only, for 30 days: about 32 MB in the database with 300-character summaries, 68 MB at the 1,000-character cap, copied by each of the 14 nightly backups (RG-98).
- **Data leaving the NAS**: feed requests to public sites (RG-92, third exception). The user agent stays the one of the extraction.
- **API contract, prompt, fiche schemas**: none.
- **Dependencies**: none; the standard library reads XML, `golang.org/x/net` is already there for character sets.
- **NAS**: about 2.5 MB transferred for a full reading of the 37 sources (7 MB once decompressed), less with conditional requests; one source at a time, within the memory limit of ADR-0038.
- **Docs**: `metier.md`, `glossary.md`, `spec-v1.md`, `backlog.md`, `infra/.env.example`, runbook, ADR-0041.
- **Parallel work**: the Reels session changes `fetch.go` neighbours, `metier.md` and takes a migration number. Two migrations with the same number, or one that arrives late, stop the service from starting: before merging, `main` is merged into the branch, the migration renumbered if needed and the CI run again; no deferred merge while another open pull request carries a migration.

User QA: no (nothing visible in the app).
