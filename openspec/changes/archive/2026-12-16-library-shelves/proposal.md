# Proposal

Backlog story: **E9-03 — One library tab, opening on its shelves**. Third change of epic E9, after `category-levels` and `category-icons` (on which this branch starts).

Rules: RG-06, RG-11, RG-13, RG-35, RG-45, RG-50, RG-51, RG-53, RG-56, RG-57, RG-58, RG-73, RG-74, RG-75, **RG-77 (made precise)**, RG-95, RG-96, RG-97, RG-100, RG-101, RG-130, **RG-131 (new: how the library is laid out)** · ADRs: ADR-0012, ADR-0018, ADR-0035.

## Why

After a week of daily use, Ghislain finds the library messy: every subject mixed in one list of cards under eight chips, while the order he expects of a library is in another tab, Explorer, where every category and subcategory is shown at once. Both tabs answer the same question, « where did I file this? ».

## What Changes

Decisions taken with Ghislain on mock-ups (2026-12-15 and 2026-12-16, direction A):

1. **One tab.** Explorer disappears; its tree becomes the library. The tab bar holds Aujourd'hui and Bibliothèque.
2. **The library opens on its shelves**, in this order: the sync line and the search; the captures to send when there are some; four entries with their number, « À lire », « En cours », « Épinglés », « À trier »; « Tous les éléments » with its number; the categories; the types and the tags, folded.
3. **Categories are folded by default.** Touching one that has subcategories unfolds it in place, and the touched row does not move; an arrow says so. Its first row, « Tout Dev », opens the whole category. Touching one without subcategories opens it. Several can be open; « Tout replier » folds them all. They are all folded again at each launch of the app, and keep their state while it runs.
4. **A category has its page**, in the same tab: its icon, its name, the path above it, its number of items, and a row of its direct subcategories, with their numbers, that narrows the list to one of them.
5. **Lists are ordered**: compact rows with the icon of the category on the left, grouped: « Épinglés » first, then « Cette semaine », « Plus tôt en décembre », then month by month. A search keeps its order by relevance, without groups (RG-95), and « À trier » does not put the pinned first (RG-77).
6. **The filters stay complete** (RG-96): from any list, one button gives type, category, tags, reading status, pinned and to file, which combine with each other and with the search. What is active is written above the list and removed from there.
7. **Nothing is lost on the way**: every gesture of Explorer (long press on a category, a type, a tag; « Nouvelle catégorie ») is kept on the shelves; « Tout voir » of Aujourd'hui opens the list « À lire ».

The mock-ups also show « Organiser », « Déplacer vers… » and an order chosen by the user: they come with `category-order`. Until then the categories stay in alphabetical order.

## Non-goals

- The order of the categories, « Organiser », « Déplacer vers… » (`category-order`).
- Aujourd'hui, the fiche, the capture, the review and Réglages: unchanged, the cards of Aujourd'hui included.
- Sorting a list otherwise, saved filters, a grid, covers.
- Any change to the server, the contract, the database or the copy's schema. If the design finds one is needed, it says so and why.

## Capabilities

### New Capabilities

- `library-shelves`: the first screen of the library (entries, categories that unfold, types, tags, gestures). It takes over the requirements of `explore` that survive.

### Modified Capabilities

- `library`: becomes the lists (page of a category, of an entry, of a type or a tag, search, filters, groups, compact rows).
- `explore`: removed.
- `app-shell`: two tabs.
- `today`: « Tout voir »; it takes over the requirements on the card, which only Aujourd'hui still shows.
- `offline-cache`: the pinned items first in the lists that ask for it; the dates of a whole list.
- `classification-actions`, `item-fiche`, `capture-screen`, `review-screen`: where they name Explorer or the list of the library.

## Settled by the adversarial pass (2026-12-16)

None changes a decision above; the reasons are in `design.md`.

- **The pinned items would have moved in Aujourd'hui too**: both read the same list of the copy. A list now asks for them first; « À lire » of Aujourd'hui does not (RG-100).
- **A list says what it was opened on once.** Its title is not an active filter, and its button does not offer again what the title fixes (no other reading status on « À lire »). Every combination of RG-96 is reached from « Tous les éléments » and from a search.
- **A number and its list** are one request: « À lire » counts pending items too, as « Tout voir (n) ».
- **The number of a band is that of the whole band**, not of the rows read so far.
- **Proposals would have been hidden** under folded roots (RG-55 puts them there), while Explorer showed them all: a folded row says « 1 proposée ». Not on the mock-ups: to be seen by Ghislain.
- **Titles of bands do not stick** to the top as on the mock-ups: they would stick behind iOS's translucent bar.
- **« Cette semaine » starts on Monday**, by the phone's calendar, as every date of the app.
- **The size of a tag** gives way to its number, as on the mock-ups.

## Impact

- **AI cost**, **private items**, **prompt**: none. Private items are counted and listed as today (RG-11, RG-13).
- **Persisted data, contract, server**: none, confirmed by the design. `GET /api/items` keeps its own order; the app does not list through it.
- **Dependencies**: none.
- **Offline**: everything reads the copy, as today.
- **Accessibility**: an unfolding row says whether it is open; targets of 44 points; the largest text sizes; reduced motion.
- **Rollout**: the app alone. The spec `explore` is retired at the archive (`retire_capabilities`).
- **Docs**: `metier.md`, `glossary.md`, `spec-v1.md` (« Application mobile »), `backlog.md`, `conventions-app.md`, the `CLAUDE.md` files that name Explorer.

User QA: no checklist (daily use, agreed on 2026-12-08); the simulator check on iPhone 18 Pro is done by the agent.
