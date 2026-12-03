# Proposal

Backlog story: **E5-03 — Library**, with the app's navigation and the « Aujourd'hui » screen decided on 2026-12-03. Next change: `explore` (E5-07), then the fiche (E5-04).

Rules: RG-01, RG-02, RG-03, RG-11, RG-12, RG-13, RG-25, RG-35 (made precise on 2026-12-03), RG-36, RG-45, RG-51, RG-57, RG-58, RG-59, RG-73, RG-75, RG-76, RG-77, RG-92, RG-95, RG-96, RG-97, RG-98, RG-100, RG-101 (both new, decided on 2026-12-03) · ADRs: ADR-0012, ADR-0016, ADR-0017, ADR-0018, ADR-0027, ADR-0031, ADR-0033, ADR-0035.

## Why

Items are captured, analysed at night and copied to the iPhone (`offline-cache`), but the app shows none of them: its only screen is a temporary home. With the library, Ghislain finds an item in a second, offline included (RG-97); with « Aujourd'hui », the app opens on what there is to read.

## What Changes

- **Navigation** (decided by Ghislain on 2026-12-03): a native bottom tab bar whose final form has three tabs, Aujourd'hui, Bibliothèque, Explorer; the app opens on Aujourd'hui. This change shows **two** tabs: Explorer appears with its content (`explore`). At the top of each tab, a Réglages (⚙) button; the Capture (＋) button appears with E5-05. No empty tab, no dead button. The temporary home screen is removed.
- **Aujourd'hui**: today's date, the sync line, then blocks, each absent when it has nothing to show: « Reprendre la lecture » (the item « En cours » whose `read_progress_at` is the latest) and « À lire » (the items still « À lire » that have a fiche, kept while a new analysis is queued, newest capture first, five at most, then « Tout voir (n) », which opens the library filtered on « À lire », n being that list's count, pending items included). The « Revue de la nuit » block comes with E4-06 and E5-06; the V2 watch will come above, without any placeholder. Blocks are independent of each other, so that a later grouping of what there is to read (idea noted in the backlog on 2026-12-03, no rule) is an addition.
- **Bibliothèque**: the items as cards, newest first, read from the copy; native search; combinable filters (Épinglés, À lire, En cours, Lu, À trier, type, category with its subcategories, tags) as chips and sheets with counts; pull to refresh syncs. A card shows its category dot and path (or « À trier »), badges « En attente » and « Échec », pin, lock of a private item, « Lu », title (the searched words marked), kind, site, type name, reading time, and a thin progress bar when in progress.
- **States**, on both tabs: first sync, server unreachable with nothing copied, empty, no result, offline, full resync, token refused, failed sync, copy unavailable.
- **An item, until the fiche** (E5-04): title, category, site, type, capture note, « Ouvrir l'original » (`http`/`https` only, RG-02). It writes nothing: opening it is not opening the fiche (RG-75).
- **Réglages, minimal** (the rest is E5-08): server state, last sync, number of items on the iPhone, version, « Synchroniser maintenant ».
- **Local queries**: a processing-status filter, a count, and the item to resume, added to the copy's queries; no change of the local schema.
- **New dependency `expo-symbols`** (~58.0.5, the SDK's version): the icons inside the cards (SF Symbols); accepted by Ghislain on 2026-12-03. The tab bar, header buttons, search and sheets come from `expo-router` and `react-native-screens`, already there.

Mockups: `mockups.md`, validated by Ghislain on 2026-12-03 (the texts are part of the validation; texts marked « session » are not).

## Known limits

- Until the fiche (E5-04) records the reading, no item becomes « En cours » or « Lu » from the app: « Reprendre » stays absent and « À lire » does not shrink, unless the API is used otherwise. Said to Ghislain on 2026-12-03.
- Every category without a colour shows the server's default colour until the palette change.

## Capabilities

### New Capabilities
- `library`: the library screen: cards, order, search, filters, states, and the item screen that opens from a card.
- `today`: the screen the app opens on and its blocks.

### Modified Capabilities
- `app-shell`: the home screen is removed; tabs, header buttons, sync line and Réglages are added; the theme, text size and token requirements no longer refer to the home screen.
- `offline-cache`: the local queries gain the processing-status filter, the count and the item to resume.

## Non-goals

- Explorer (`explore`), Capture in the app (E5-05), the Review (E4-06, E5-06), the fiche and any write: reading position, pin, annotations (E5-04), the rest of Réglages (E5-08).
- Image thumbnails and the image itself (on demand with the fiche, ADR-0018).
- The V2 watch; whether its articles show in the library is an open point without any rule.
- The category palette (backend change); animations and haptics (E5-10).
- Any change to the backend or to `api/openapi.yaml`.

## Impact

- **AI cost**: none. **API contract**: none. **Prompt and fiche schemas**: none.
- **Private items**: shown with their lock, like every item of the user (RG-11); read from the copy, never logged, sent nowhere (RG-12, RG-92).
- **Persisted data**: none; the copy's schema is unchanged.
- **Dependencies**: `expo-symbols`, a native module: `make build-ios-sim` and a run on the iPhone 18 Pro simulator before the pull request.
- **Code**: `app/src/app/` (routes), `app/src/features/{today,library,settings,offline}/`, `app/src/ui/`; `features/home/` removed. **Docs**: glossary, `spec-v1.md`, `metier.md`, `conventions-app.md`, backlog.

User QA: yes in content, deferred to the grouped QA session decided by Ghislain (it does not hold the merge).
