# Proposal

Backlog story: **E8-04 — Garder un article de veille** (epic E8 — Veille). Fifth change of the watch, after `news-today`. Framed with Ghislain on 2026-12-17, with mockups.

Rules: RG-01, RG-04, RG-05, RG-08, RG-12, RG-13, RG-20 to RG-22, RG-30, RG-81, RG-90, RG-102, RG-110 to RG-124; **RG-06, RG-14, RG-23, RG-26, RG-33, RG-79, RG-92, RG-112, RG-113, RG-122 and RG-124 (completed)**; **RG-125 (new)** · ADRs: ADR-0017, ADR-0018, ADR-0022, ADR-0027, ADR-0032, ADR-0035, ADR-0041, ADR-0044. No new ADR: ADR-0041 already says that keeping an article is a copy with its own rules, written by this change.

## Why

The morning edition is read in six minutes and deleted after 30 days. When a news item is worth keeping, Ghislain has to open the article, share it from Safari and come back. RG-112 also leaves open what happens when he keeps an article of a medium that refuses the AI.

## What Changes

- **Decisions taken with Ghislain on 2026-12-17**:
  - Q1: an article whose medium refuses the AI is kept as a link, without a fiche. It waits in À trier. Hippo does not load its page, sends nothing to the AI and offers no analysis.
  - Q2: a page that he shares or captures himself is analysed as today, whatever its medium says: the refusal holds for the watch only. The difference is written in the rules.
  - Q3: when several media tell the event, Hippo proposes the one its text cites most among those that accept the AI. Its name is written before the gesture, and « Autre média » changes it.
  - Q4: « Garder » is at the bottom of an unfolded event; a folded one only says that it is kept.
  - A mark beside each medium that accepts the AI, and, for an unfolded event, whether its text was written by the AI. Two facts, because the first does not give the second: an edition made without the AI has titles only, whatever the media accept.
- **Told to Ghislain in the mockups and not contested**: a page already in the library makes no second item; « Annuler » without confirmation while the item has neither a fiche nor anything of his; keeping works without network, undoing too until the item was sent; only the item, its fiche and its link outlive the edition; the analysis at once is asked from the item.
- **Found while framing**: the fiche screen does not offer the immediate analysis to an item still waiting for its first one, although RG-33 and the API allow it and the mockup shows it. The button is added, for every waiting item.

## Non-goals

- Keeping the text of the edition, or the links of the other media, in the item.
- Any change for a page shared or captured by hand.
- Choosing sources and topics (`news-sources`), following an event (`news-follow`).
- Keeping a news item from the list of titles, by a swipe or a long press.
- Reading `robots.txt` again for an item already extracted.
- Marking which items of the library come from an edition.

## Capabilities

### New Capabilities

- `news-keeping`: what the API does with an article of the watch that the user keeps, and the guarantee that one whose medium refuses the AI never reaches it.

### Modified Capabilities

- `item-capture`: the source `rss` is accepted for a link.
- `edition-reading`: each article tells whether the AI was refused.
- `news-writing`: a morning without network marks no medium as refusing.
- `edition-screen`: « Garder », its states, « Autre média », « Annuler », the mark and who wrote the text.
- `item-analysis`: the immediate analysis refuses a link-only item.
- `item-fiche`: an item kept without a fiche says why; an item waiting for the night can be analysed now.
- `library`, `today`: where an item kept without a fiche stands.
- `capture-screen`: a kept news item that waits is told by its event, not by « À envoyer ».
- `offline-cache`: the editions held by an older copy are asked again, for their new field.

## Impact

- **AI cost**: one ordinary analysis per item kept, in the batch of the night, inside the 5 $ budget and outside the 1 $ of the editions (RG-81, RG-121). For 3 a day, 0.13 to 0.19 $ a month, computed from the expected cost of the captures (ADR-0043). Nothing for a link-only item. No paid test.
- **Private items**: unchanged (RG-12). A kept item can be made private like any other.
- **Persisted data**: one migration, two columns: `edition_articles.link_only`, filled for the editions already kept, and `items.link_only`. On the iPhone, version 4 of the copy asks its editions again at the next sync.
- **API contract**: `rss` in `CaptureSource`; `link_only` on `Item`, `ItemSummary` and `EditionArticle`; the problem type `link-only-item`; next minor version.
- **Prompt, fiche schemas**: none. **Dependencies, environment variables, `infra/`**: none.
- **Data leaving the NAS**: the `robots.txt` then the page of a kept article are asked of its own site (RG-92, completed); nothing about the user is sent.
- **Parallel work**: `news-sources` changes the topics and sources of the edition; told of the shared files on 2026-12-17.

## Questions for Ghislain

None left.

User QA: no checklist. Ghislain judges by using the app each morning; the merge needs a clean CI and a clean review.
