# Tasks

Tests first: each scenario is one test, written, seen failing, then made to pass, and bears its name. D1 to D14 are the decisions of `design.md`. Every title, site and category in a test is fictional (ADR-0027). Each group ends with its module's checks green. The numbers (migration 00029, contract 0.20.0, copy 8) are those of `main` on 19 December 2026 and are settled again in 7.4.

## 1. Vocabulary, contract and migration

- [x] 1.1 `docs/glossary.md`: « Gestes de « À lire » » and the retouch of « Gestes de l'édition » (design « Vocabulary »). RG-137 and E9-07 are already in `docs/metier.md` and `docs/backlog.md`. Verify `make check-docs`.
- [x] 1.2 `api/openapi.yaml` (D1, D3): path `/api/item-gestures`, `getItemGestures`, `setItemGestures` (tag `items`, `no-store`, `400 about:blank`, `401`), schemas `ItemGestures`, `ItemGestureAction`; version 0.20.0. `make generate`, `make lint-api`, `make check-generated`; `httpapi/stubs.go` answers both `501` until group 2. If oapi-codegen renames constants of another enum, follow it in the code that uses them and write it in `design.md` (D3).
- [x] 1.3 `backend/internal/store/migrations/00029_reading_gestures.sql` (D2) and `latestVersion`. Test on the pinned driver: the `CHECK` refuses an unknown action (`keep`) on each side.

## 2. Backend: the setting of « À lire »

- [x] 2.1 Write the failing tests in `httpapi/item_gestures_test.go`: the scenario of « The swipe setting of « À lire » is read from the server », the two of « … is changed whole », the one of « … is apart from the setting of the edition », the one of « … of another user is out of reach »; `getItemGestures` and `setItemGestures` in `operations_test.go` and in the isolation sweep (D13).
- [x] 2.2 `store/item_gestures.go` (`ItemGestures`, `SetItemGestures`, `DefaultItemGestures`), interface `ItemGestureSettings` and option in `httpapi/server.go`, the two handlers in `httpapi/gestures.go`, the store wired in `cmd/hippo/main.go` and in the test server; stubs removed. Tests of 2.1 green.
- [x] 2.3 `docs/spec-v1.md` (« Modèle de données »: `item_gestures`; « API REST »: the line of `/api/item-gestures` and its detail). `make check-backend`, `code-reviewer` on the slice, then the commit.

## 3. App: one setting stack for both kinds

- [x] 3.1 Copy version 8 (D4): `gesture_settings`, the row of `gesture_setting` moved, `openCopy` empties it. `gestures.ts` takes the kind (`heldGestures`, `storeGestures`, `refreshGestures`, `DEFAULT_GESTURES`, `KINDS`); the existing edition tests pass the kind and stay green. Scenarios: « A copy of the former version keeps its setting of the edition », « Another token loses the setting of « À lire » ».
- [x] 3.2 `sync.ts`: `keepGestures(kind, gestures)`, counters per kind, `refreshEditions` asks both settings, each caught (D4). Scenarios: « The setting of « À lire » chosen on the other iPhone arrives », « Without network the last setting of « À lire » is kept », « A failure of the setting of the edition does not keep the other from arriving », « A server without the setting of « À lire » leaves the defaults », « A read older than a change of « À lire » does not overwrite it ».
- [x] 3.3 `useGestures(kind)`, `useKeepGestures`; Réglages (D5): `useShownGestures(kind)`, `useGestureWrite(kind)`, `GesturesSection({ kind })`, `GestureSideSheet({ kind, side })`, `texts.ts` per kind, route `gesture-side?kind=&side=`, `SettingsScreen` with both sections. Callers of `useGestures` in `features/edition` pass `'edition'`. Scenarios: the two of « Réglages shows its sections in order », the three of « Réglages sets the swipes of « À lire » », the two of « A swipe setting of « À lire » is changed online only », the one of « An unreadable copy does not change the swipe setting of « À lire » »; every test of `settings/gestures.test.tsx` for the edition still green.
- [x] 3.4 `docs/dev/conventions-app.md` (« Copie locale »: « Le réglage des gestes » and « Ajouter une table qu'une complète ne remplace pas » for `gesture_settings` and the kinds), `docs/spec-v1.md` (Réglages: « Gestes de « À lire » »). `make check-app`, `code-reviewer` on the slice, then the commit.

## 4. App: the swipe shared in `ui/`

- [x] 4.1 `git fetch`; if `ui-touch-ups` is merged, rebase this branch on `main` first. `git mv` `features/edition/useSwipe.ts` → `ui/useSwipe.ts` without changing its signature nor its options (D6); `SwipeRow` → `ui/SwipeRow.tsx`, generic (`SwipeAction`, `shape`); `StoryAction.leaves`; `features/edition/useLineFocus.ts` → `ui/useLineFocus.ts` (`dismissedAt` → `leftAt`, `lineKey` stays); swipe test helpers → `src/testing/swipe.ts`. Every test of `features/edition` and `features/follow` still green, among them the scenarios of `edition-gestures` (« A previous morning is swiped too », « An older server offers no mark » now under « The setting of the edition swipes the lines of an edition only »).
- [x] 4.2 Unit tests of `SwipeRow` shape `card`: radius on the outer and the moving view, no hairline, no own background (D6).
- [x] 4.3 `docs/dev/conventions-app.md` (« Glisser une ligne »: the module in `ui/`, the shapes, `useLineFocus`; « Organisation » if it names the edition's swipe). `make check-app`, `code-reviewer` on the slice, then the commit.

## 5. App: the cards of « À lire »

- [x] 5.1 `features/today/itemActions.ts` (pure, D7, D9): unit tests of each action of a to-read, read, pinned and not pinned item (titles and order from `ficheActions`, words, icons, colours, `leaves`), of `actionFor` with `none`, and of `itemDoneTexts` (« Non lu. » included).
- [x] 5.2 `useItemActions(entry)` (D7, D8, D10): read and pin through `useItemWrites`, annotate and correct through `annotationsHref` / `correctionHref`, the toast with « Annuler », the `round` counter, the alert when the queue cannot be written.
- [x] 5.3 `ItemCard` (D6, D8): `SwipeRow` shape `card`, `ContextMenu`, `menuAccessibility`, plain style and pressed look by hand; `ReadingBlock` reads `useGestures('item')` and `useReducedMotion()`, keys the cards by id, gives the focus by `useLineFocus`. Scenarios of `item-gestures`: the five of « A swipe beyond a third of a card does the action of its side », the four of « Each action of a card does what its name says », the five of « Read and pin say what they did, with « Annuler » », the two of « The action is the one the card shows at the release », the three of « A long press on a card gives every action », the three of « VoiceOver reaches every action of a card without a swipe », the two of « A card swipes at any text size and with reduced motion », the one of « Swipes are offered on the cards of « À lire » only », the one of « A private item is dealt with like the others ».
- [x] 5.4 Scenarios of the other deltas: `today` « A card of À lire keeps its label with its actions », and « A card is read as one button », « A title is never cut at accessibility sizes » still green; `edition-gestures` « À lire does not use the setting of the edition » (replacing the test of « À lire has no swipe »).
- [x] 5.5 `docs/spec-v1.md` (« Application mobile »: Aujourd'hui, « À lire »), `docs/dev/conventions-app.md` (« Écritures d'un élément »: the card writes through `useItemWrites`; « Glisser une ligne »: the actions of an item). `make check-app`, `code-reviewer`, `/web-design-guidelines` and `/review-animations` on the slice, then the commit.

## 6. On the simulator

- [x] 6.1 iPhone 18 Pro simulator, local backend with fictional items: each of the five choices on each side set from Réglages and swiped; a short swipe; the vertical scroll of Aujourd'hui intact with the edition's lines and the cards; « Annuler » of « Lu » and of « Épingler »; the long press on a card and « Ouvrir »; annotate and correct sheets; offline then online; light, dark, the largest text size, reduced motion. Write the outcome in `design.md`.

## 7. Integration checks

- [ ] 7.1 `make check` is green; no log in the folders touched (`git grep -n "console\." app/src/features/today app/src/features/offline app/src/features/settings app/src/ui` empty but for tests); `git diff` of `infra/`, `app/package.json` and `backend/go.mod` is empty.
- [ ] 7.2 `code-reviewer` and `/web-design-guidelines` on the whole diff, findings settled.
- [ ] 7.3 `/opsx:verify`: every scenario of the deltas named by a test.
- [x] 7.4 Just before merging: `main` merged into the branch, the numbers of the migration, the contract and the copy settled against `main` and the open pull requests (D14), the CI green again.
- [ ] 7.5 `/opsx:archive` and the post-archive steps of `docs/dev/workflow.md` (E9-07 done in `docs/backlog.md`, doc impact through `doc-keeper`, Purpose of `item-gestures`, `graphify update .`), committed as `chore(reading-gestures)`.
- [ ] 7.6 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)
