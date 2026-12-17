# Proposal

Backlog story: **E8-03 — Lire l'édition du matin dans Aujourd'hui** (epic E8 — Veille, framed with Ghislain on 2026-12-15 and 2026-12-16). Fourth of seven changes, after `news-collect`, `news-edition` and `news-writing`. It is the first version of the watch that Ghislain can use.

Rules: RG-02, RG-70, RG-73, RG-90, RG-92, RG-97, RG-98, RG-100, RG-101, RG-110 to RG-121, **RG-100, RG-102, RG-113 and RG-114 (completed)**, **RG-122 to RG-124 (new)** · ADRs: ADR-0017, ADR-0018, ADR-0022, ADR-0027, ADR-0032, ADR-0033, ADR-0035, ADR-0041, ADR-0044. No new ADR (design, « No ADR »).

## Why

Every morning the NAS makes an edition, and nobody can read it: no route answers it and no screen shows it. Ghislain wants to know in a few minutes what happened and what matters for his topics, on a page that ends, then go back to his readings.

## What Changes

- **Decisions taken with Ghislain**:
  - 2026-12-15: direction A of the mockups. The edition is in Aujourd'hui: general news, then tech watch, then a real end. The review of the night holds on one line above. Everything is scanned by titles, each event unfolds in place, a surplus folds under « Voir les autres ».
  - 2026-12-16: an edition is read when he presses « J'ai terminé » at its end, never by scrolling. It then folds into one line, on both iPhones, and the readings move up.
  - 2026-12-16: the last 7 mornings stay readable, offline too, from a discreet line after the end.
  - 2026-12-16: no trace of the articles nor of the editions after 30 days. The « trace légère » announced in `docs/metier.md` (§ 8), `docs/spec-v1.md` and `docs/backlog.md` is dropped.
- **API**: three operations, apart from `GET /api/sync`: list the editions of the last 7 days, read one whole, mark one read.
- **App**: the edition block of Aujourd'hui, the screens of the previous mornings, the copy of the last 7 days, « J'ai terminé » in the queue of offline writes.
- **The review block** becomes one line.
- **Rules in `docs/metier.md`**, French wording in design.md, « Rules to write »:
  - **RG-122 — Lire l'édition** (new): what Aujourd'hui shows of it, how an event reads, what is folded, what an empty section says, what is shown between midnight and the new edition.
  - **RG-123 — Édition lue** (new): « J'ai terminé », both iPhones, offline, an edition deleted meanwhile.
  - **RG-124 — Matins précédents** (new): 7 days, the copy on the iPhone, nothing left after the deletion.
  - **RG-100, RG-102, RG-113, RG-114** completed; § 8 loses the sentence of the light trace.

## Non-goals

- Keeping an article (`news-keep`), choosing topics and sources, seeing a source that fails (`news-sources`), following an event (`news-follow`). Nothing on screen announces them.
- Any notification, any loading in the background (ADR-0018).
- Searching in the editions, exporting them, marking an edition « not read » again.
- Counting what was opened or ignored: no reading statistics.
- Any change to how an edition is made, to its prompts or to its cost.

## Capabilities

### New Capabilities

- `edition-reading`: what the API answers of the editions of a user, and how one is marked read.
- `edition-screen`: the edition as the app shows it, in Aujourd'hui and for the previous mornings.

### Modified Capabilities

- `today`: the review on one line, the place of the edition, when « Rien à lire » is said.
- `offline-cache`: the copy also holds the editions of the last 7 days.
- `offline-writes`: « J'ai terminé » is queued.
- `news-edition`: an edition stays absent from the synchronisation of the items, the search, the library and the export; its own routes answer it.

## Impact

- **AI cost**: none. Nothing here reaches the AI.
- **Private items**: none read, none sent (RG-12). An edition holds public articles only.
- **Persisted data**: one migration, a nullable `read_at` on `editions`, deleted with its edition. On the iPhone, a third version of the copy and of the queue; both keep what they hold.
- **API contract**: three operations and seven schemas added in `api/openapi.yaml`; nothing existing changes.
- **Prompt, fiche schemas**: none. **Dependencies, environment variables**: none.
- **Data leaving the NAS**: the editions go to the user's own iPhone, outside its backups (RG-92). Opening an article is the user's gesture, in the browser.
- **Network**: one small request after each sync, and about 30 KB for each new edition (measured on the shape of the contract; 90 KB for 20 events of 13 articles).
- **Parallel work**: pull request #95 (`news-writing`) merged first. Pull request #96 (`free-sections`) regenerates the same contract files, without a migration: regenerate after merging `main`.

## Questions for Ghislain

None left. On 2026-12-16 Ghislain chose that a folded event is its title alone, without the first sentence that the mockup shows under it: in real editions that sentence often repeats the title. He was told, without objecting so far, that the 7 mornings count the one of the day, that the edition of the day before stays until 5:00, and that only Important and Majeur are written on an event.

User QA: no checklist. Ghislain judges by using the app each morning and sends what he notices; the merge needs a clean CI and a clean review.
