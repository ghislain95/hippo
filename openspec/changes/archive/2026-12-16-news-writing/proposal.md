# Proposal

Backlog story: **E8-02 — Composer l'édition du matin**, second half (epic E8 — Veille, framed with Ghislain on 2026-12-15 and 2026-12-16). Third of seven changes, after `news-collect` and `news-edition`; `news-today` then shows the edition in the app.

Rules: RG-12, RG-27, RG-80, **RG-81 (completed)**, RG-90, **RG-92 (completed)**, RG-99, RG-110 to RG-113, **RG-114 to RG-116 (completed)**, **RG-117 to RG-121 (new, below)** · ADRs: ADR-0005, ADR-0006, ADR-0008, ADR-0021, ADR-0022, ADR-0027, ADR-0033, ADR-0041, ADR-0043 (on `feat/haiku-5-5`), **a new ADR: the edition is written by direct calls in the morning, under its own cap**.

## Why

Since `news-edition`, the NAS makes an edition of titles each morning. Read on real days, it misses about 20 events in 48, cuts the most covered one into several groups, cannot join French and English titles, and fills the tech watch with whatever came last. And titles alone do not tell what happened. Ghislain wants to understand the morning in a few minutes, each statement linked to its sources.

## What Changes

- **Decisions taken with Ghislain**:
  - 2026-12-15: Claude Haiku 5.5 in direct calls in the morning; 1 $ a month at most, inside the 5 $ budget; nothing of a publisher that refuses on-demand reading goes to the AI.
  - 2026-12-16: an event enters the general news when at least 2 media announced it **or** when it is judged Important or above; the starting topics below; a paid trial, **0.50 $ at most**.
  - 2026-12-16: an event told only by link-only sources is shown with its titles and links, without text.
  - 2026-12-16: a price forecast quoted by the press may be told under conditions (RG-120); real research on demand is another, later change.
- **Rules in `docs/metier.md`, section « Veille »**:
  - **RG-114, completed — Édition du matin.** An event already told by an edition of the two days before comes back only with a new fact, not with a new page that repeats it. The edition reads in 6 minutes at most: an event of the general news in 1 to 3 sentences, one of the tech watch in 2 to 5.
  - **RG-115, completed — Actualités.** Also enters an event judged Important or Majeur, whatever the number of media. Order: importance, then number of media, then date. An event told only by link-only sources has no judged importance: it ranks with the Notable ones, by its media, with its titles and links and no text.
  - **RG-116, completed — Édition sans IA.** Also the edition of the days when the AI does not answer by 6:00, or when the cap or the budget is reached. It holds for one section alone when the AI answered for the other one.
  - **RG-117 — Importance.** Info, Notable, Important, Majeur; for the general news only. Majeur stays rare, without drama; no alert.
  - **RG-118 — Veille tech.** An event enters when it is relevant to a followed topic, 2 at most per topic. The most relevant one leads (« à la une »). No quota, no filling. An event of both sections is told once, in the general news. An event told only by link-only sources does not enter: nothing tells whether it is relevant.
  - **RG-119 — Fidélité de l'édition.** Every sentence names its sources, which belong to its event. A sentence without a valid source, with a figure that its sources do not hold, or with a link, is removed. So is a title with a link or a figure that no source of its event holds. An event without any sentence left keeps its titles and links. The edition reports facts: no opinion, no advice.
  - **RG-120 — Entreprises et cours.** The edition never advises to buy, keep or sell, and predicts nothing itself. A price forecast is told only when its author is named, at least 2 media quote it, and as « selon X, le… » ; never in a title, and never as the only reason for an event to enter.
  - **RG-121 — Ce qui part à l'IA, et ce que cela coûte.** The titles and summaries of the articles read in full, the text of the topics, what the last editions told, and the text of a chosen tech article. The `robots.txt` of the site of each page is read again before each edition: a refusal, or a file that cannot be read, makes the article link-only for that edition. Nothing of an item, nothing of a link-only source. The editions cost 1 $ a month at most, counted in the monthly budget (RG-81): the highest possible cost of a call is checked and recorded before it leaves, and a request that may have been billed leaves 3 times a day at most.
  - **RG-81, completed.** The month's cost adds the batches, the immediate analyses and the calls of the editions. Once the budget is reached, the edition is made without the AI (RG-116).
  - **RG-92, completed.** The public articles and the topics go to the AI; the `robots.txt` and the page of an article are asked of its own site, which receives nothing about the user.
- **The starting topics**, in natural language, in the code:
  - Java et JVM: news of Java and Spring, performance, testing practices; no beginner tutorials.
  - IA pour le dev: coding agents, new models, tools and field reports; no fundraising.
  - Infra et DevOps, niveau débutant: containers, Kubernetes, GitHub Actions, self-hosting on a NAS; explain the terms.
  - Bases de données: PostgreSQL above all, also Kafka and Redis, modelling and optimisation.
  - Entreprises et innovations: industrial groups and technology companies, contracts, research made into products, quantum computing, energy, chips, space; no stock tips, no daily market report.
- **Two AI passes for each section**: one sorts (joins articles, judges importance or relevance, chooses), one writes (a title, a few sentences with their sources). Checks in code after each.
- **A trial command** on the Mac: saved real articles, kept outside the repository, a readable report, a hard cap of 0.50 $ over all its runs together.

## Non-goals

- Any screen and any API route (`news-today`); the light trace of § 8.
- Choosing, writing or proposing topics in the app (`news-sources`).
- Following an event from one morning to the next, what changed since yesterday, what the sources disagree on (`news-follow`). This change only avoids telling the same thing twice.
- « Creuser » : searching the web about one news (backlog, later).
- The model, the prompt and the checks of the captures (`feat/haiku-5-5`); its fact checker is reused, with one function added, never forked.

## Capabilities

### New Capabilities

- `news-writing`: what is sent to the AI about the morning's articles, how its answers are checked, what an edition tells with them, and what it may cost.

### Modified Capabilities

- `news-edition`: the edition without AI becomes the fallback; an edition may hold a written text; when it is made while the AI does not answer.
- `statistics` and `item-analysis`: the month's spend counts the calls of the editions (RG-80, RG-81).

## Impact

- **AI cost**: 0.02 to 0.03 $ a day, about 0.90 $ a month if every morning is full, measured by the trial (design D13); 1 $ a month at most, by the cap (RG-121). Trial: 0.25 $ expected, 0.50 $ at most, agreed on 2026-12-16. Every prompt stays under 100,000 tokens, where the price is multiplied by 5.
- **Private items**: none are read (RG-12); a test proves that no item reaches these requests.
- **Persisted data**: two migrations: the calls of the editions and their cost; what the edition tells and its sources.
- **Data leaving the NAS**: public articles and the topics, to Anthropic; `robots.txt` and the page of a chosen article, asked of their own site (RG-92).
- **API contract, fiche schemas**: none. **Prompt**: two new prompts with their own version and schemas under `docs/prompt/edition/`. Ghislain sees them before the paid trial.
- **Dependencies, environment variables**: none (RG-99). The model and its prices are constants, apart from `ANALYSIS_MODEL`, which the NAS still sets to the former model.
- **Parallel work**: the checks of the text need `feat/haiku-5-5` merged (its fact checker, ADR-0043). The first tasks do not (design, « Where to cut »).

User QA: no (nothing visible in the app); Ghislain reads the editions of the trial.
