# Design

See proposal.md and mockups.md for the decisions taken with Ghislain on 2026-12-02 and 2026-12-03; the specs give the observable behaviour. The points of the adversarial pass of 2026-12-03 are folded in.

## Context

- The copy and its queries exist (`app/src/features/offline/`, change `offline-cache`); no screen reads them. `SyncState` counts rows of every table (`apply.ts`, `rowsOf`), not items.
- `expo-router` 58.0.33, read in the installed package: `expo-router/native-tabs` is a public export (`package.json` `exports`), drawn by `react-native-screens` with SF Symbols (`sf`, `build/native-tabs/types.d.ts`); `Stack.SearchBar`, `headerLargeTitleEnabled`, `formSheet` with `sheetAllowedDetents` (`build/react-navigation/native-stack/types.d.ts`). Tried in jest with `renderRouter`: both tabs mount at launch; `router.navigate('/library')` stacks a second library over an opened item, `dismissTo` does nothing from another tab, `dangerouslySingular` goes back to the item; `POP_TO_TOP` on the library's stack, then `navigate`, gives `[library]`.
- `react-native-screens` follows only the first subview of a screen for large titles and insets (`ios/RNSScrollViewFinder.mm:20-42`); a search bar's text written by a ref does not notify (`ios/RNSSearchBar.mm:304-318`; UIKit part unverified).
- `new QueryClient()` retries three times; `invalidateQueries` cancels and restarts a read in flight (`query-core/src/queryClient.ts:546`).
- `content_ok` is written with the fiche and cleared only by a deletion (`backend/internal/store/results.go:497`, `delete.go:63`): non-null in a summary = has a fiche. `read_progress_at` is only in JSON, absent from summaries written before `cbcab5d`.
- Colour contrasts were computed in the pass: `#3A5BC7` (every category today) is 2.84:1 on the dark card; a tint up to 12 % over `surface` keeps `textMuted` and `accent` at 4.54:1 at least for any colour; badges on their own 15 % tint fall under 4.5:1 in light.

## Goals / Non-Goals

Goals: the specs. Non-goals: the proposal's.

## Decisions

### D1. Files

| Where | What |
| --- | --- |
| `src/app/_layout.tsx` | providers, root Stack (`unstable_settings.anchor = '(tabs)'`): `(tabs)`, `settings`, `filter/[kind]` (both `formSheet`) |
| `src/app/(tabs)/_layout.tsx` | `NativeTabs` (`tintColor` from the theme): `(today)`, `(library)` |
| `src/app/(tabs)/(today,library)/_layout.tsx` | the Stack of each tab (`segment` prop, `anchor` of each), large titles, the « Réglages » `headerRight` |
| `src/app/(tabs)/(today)/index.tsx`, `(library)/library.tsx`, `(today,library)/item/[id].tsx` | thin routes |
| `src/features/today/` | `TodayScreen`, `ResumeCard`, `ReadingBlock`, `useToday` |
| `src/features/library/` | `LibraryScreen`, `ItemCard`, `FilterChips`, `FilterSheet`, `LibraryFilters` (context), `openLibrary`, `highlight`, `ItemScreen`, `useLibrary` |
| `src/features/settings/SettingsScreen.tsx` | Réglages; `features/health/` kept (10-second bound added) |
| `src/features/offline/` | queries (D3), `itemsReceived` and fewer notifications (D4), `SyncLine`, `CopyGate` (D5), `useCopyQuery` (D4) |
| `src/ui/` | `Icon` (the only import of `expo-symbols`), `dates.ts`, `colour.ts`, `useNow` |

`features/home/` is removed with its route; its tests' coverage moves (app-shell deltas). The route structure follows conventions-app (« Organisation »); `useSegments()` is not used in a screen (it is global).

Implementation (2026-12-03): `src/app/+native-intent.ts` added. A link to an item matches both tabs, and at a cold start the router takes the first group in alphabetical order, `(library)`; it rewrites the first link to `/(tabs)/(today)/item/…`, as the spec asks. The Stack of a tab and its « Réglages » button are `features/navigation/TabStack`. The engine's overridable module (D12) is `features/offline/appEngine.ts`, taken by `SyncProvider`. `ui/` also holds `Button`, `HeaderButton`, `Notice`, `StateMessage`.

### D2. Filters, « Tout voir »

- `LibraryFilters` is a context above the tabs (root layout): `{ q, pinned, unsorted, readStatus, type, category, tags }`, each choice kept with its **name** (a chip stays readable and removable when its target disappears). Route parameters cannot hold it: the sheet is another route, and an identical « Tout voir » would change nothing.
- `openLibrary(filters)` is the only way to the library with filters (also for `explore`): replaces the whole state, empties the native search bar by its ref and sets `q` itself, sends `POP_TO_TOP` to the library's stack when it exists, then `navigate('/library')`. Tested from both states of the pass.

Implementation (2026-12-03): the bar is emptied by `cancelSearch` of its ref, not `clearText`: it also closes the search, which would otherwise stay active over the new list (`RNSSearchBar.mm`). « Retirer les filtres » does the same.

Implementation (2026-12-03, after the review): `replace` always gives a new state, `change` gives the same one when no value changes. Limits: a link opened while the app runs resolves against the tab shown, and one opened over a sheet is not handled (no such link is sent by anything today); an unknown link shows « Page introuvable. » with « Aller à Aujourd'hui » (`+not-found`), but expo-router's own `/_sitemap` stays, in English, reachable by a typed link only.
- « Retirer les filtres » resets everything, `q` included.

### D3. Queries of the copy (no schema change)

- One WHERE builder shared by `listItems` and `countItems` (joins and early empty answers included: À trier with a category, a query whose words keep nothing). A `q` of white space only is no search; a query without any letter nor digit still finds nothing (offline-cache).
- `hasFiche`: `json_extract(items.summary, '$.content_ok') IS NOT NULL`.
- `itemToResume`: the rows `read_status = 'in_progress'`, date from `json_extract(item, '$.read_progress_at')`, compared by `Date.parse` in JavaScript (RFC 3339 without trailing zeros does not sort as text); unreadable or null last, then `created_ms`, `id`. In-progress items are few: no index.
- `getEntry(id)`: the `Item` with the names `entriesOf` gives.
- `entriesOf` reads several tables out of a transaction: a replacement in between shows one mixed read, followed at once by the invalidation; accepted.

### D4. Reading the copy from a screen

- `useCopyQuery(key, read)`: key under `['offline', …]`, `retry: false`, `networkMode: 'always'`, `placeholderData: keepPreviousData`, `subscribed` only while its tab is focused; a `null` database is the « unavailable » answer, told apart from `[]`; a read that throws is shown like it.
- The list is **one** query with a growing limit (50, 100, …), not pages by offset: a moving copy can then neither repeat nor skip a card.
- The engine notifies only when the visible copy changed: after an incremental page, and at the replacement of a full sync, not after each page of a next copy. The provider groups the invalidations of 300 ms. No screen depends on the suppressed ones (conventions-app « Copie locale » aligned).
- `SyncState` gains `itemsReceived`; `rowsReceived` stays.
- `q` goes through `useDeferredValue`; « Aucun résultat » needs a settled, non-placeholder answer.

Implementation (2026-12-03): the first change is read at once and the changes of the next 300 ms together: a trailing group alone would leave an « upToDate » state over the list read before the first sync (a flash of « Bibliothèque vide »). An empty incremental page does not notify. `staleTime: Infinity`, the copy changing only with a notification; a settled answer is also not stale (an answer invalidated while its tab is hidden is not settled). `subscribed` follows the tab (`TabFocusContext`, from the state of the tabs), not `useIsFocused`, which is false below a sheet.

### D5. States

`CopyGate` shows, on both tabs, the full-screen states; H = `lastSuccessMs` not null.

| State | H | no H |
| --- | --- | --- |
| `never` | — | blank (before the copy is opened) |
| `syncing` | content | first sync |
| `resyncing` | content, explanation | — |
| `offline`, `tokenRefused`, `failed` | content | full screen with « Réessayer » |
| `upToDate` | content or empty state | — |
| `unavailable`, read error | full screen, no « Réessayer » (the engine keeps `null`; only a relaunch retries) | same |

« Bibliothèque vide » and « Rien à lire » need H. The resync explanation is also shown after a `400` or a resumed resync, where its reason is not exact: accepted. A copy opened three days old publishes `upToDate` then `syncing`: the line may flash « À jour »; `SyncLine` waits for the first sync of the launch to start before showing anything.

### D6. Library list

- `FlatList` is the first and only root child of the screen: sync line, banner, chips (horizontal `ScrollView`), count are its `ListHeaderComponent` (an element, not an inline component), full-screen states its `ListEmptyComponent`; `contentInsetAdjustmentBehavior="automatic"`. Same shape for Aujourd'hui (`ScrollView` first).
- `SyncLine` subscribes alone to the sync state; `ItemCard` is memoised.
- `Stack.SearchBar`: `placement: 'stacked'`, `autoCapitalize: 'none'`, `hideWhenScrolling: false`.
- Pull to refresh: the indicator is released at the end of the sync or after one second, whichever comes first.
- Sheets: `formSheet`, « Effacer » and « OK »; they re-read after a sync; « Aucune catégorie », « Aucun type », « Aucun tag » when empty.

Implementation (2026-12-03, after the review): the list goes back to its top when the identity of the filters changes (`BackToTop`), the row of chips when the active filters do. `scrollTo:` of RCTScrollViewComponentView.mm bounds by `contentInset` (zero with adjusted insets), not `adjustedContentInset`, and with `scrollToOverflowEnabled` nothing bounds the offset, UIKit included: the offset sent is exactly minus the native header's height (`useHeaderHeight`), and nothing is sent to a list already at its top. The large title may stay folded until the list is pulled.

### D7. Card, colours, text

- Badge truth table (spec « A card tells where the item stands »): pending = `queued`, `extracted` or `submitted` and not private; À trier = `summary.category_id === null` and (private, failed, or analysed); no row for a non-null `category_id` = neither. `LibraryEntry.category === null` alone decides nothing.
- Category colour: validated (`#RRGGBB`), else `accent`; dot with a hairline border, decorative (the path is written); progress in text (« 45 % ») beside a bar with a visible track; tinted card at 12 % at most; badges on `surface` with a border; a read card uses `textMuted`, never `opacity`.
- Title: three lines, no limit when `fontScale` reaches the accessibility sizes; exception written in conventions-app; whole title in the label. Meta and badges wrap.
- `highlight(title, words)`: tokens cut like `unicode61` (letters, numbers, marks), compared from their start after folding (NFD without `\p{M}`, lower case) **token by token**; the original text is cut at grapheme boundaries of the token (`Intl.Segmenter` when present, else code points with their marks), never at indices of the folded text. No ligature folding (as FTS5). `c++` marks the token start `c`, as FTS5 finds it.
- Remaining time: `max(1, ceil(reading_minutes × (1 − read_progress)))`; `reading_minutes` is the original's (RG-25): an estimate, hence « ~ ».
- Implementation (2026-12-03): a type named as the kind is not written twice (a note of the type Note reads « Note »); « Reprendre » of an item without type shows its site, else its kind; the kind, drawn as an icon, is in the card's label. In a native header, which does not grow with the text size, the icon keeps its size and our texts (« Effacer », « OK ») keep font scaling, shrunk to fit the bar (`adjustsFontSizeToFit`). The marks of a token are the 25 that unicode61 keeps in a word (U+0300–0304, 0306–030C, 030F, 0311, 031B, 0323–0328, 032D–032E, 0330–0331, measured on SQLite 3.50); a mark after them completes the marked part.

### D8. Dates

`dates.ts`, pure, with an injected now: French `Intl` forms by **local calendar day**; `useNow` re-reads at midnight (each minute in Réglages, for « il y a 2 min ») and on the return to the foreground (the « no timer » rule is the sync's, ADR-0018). Implementation (2026-12-03): « 1er décembre », which `Intl` writes « 1 décembre »; formatters are built per date, a kept one keeping its time zone. Tests fix `TZ=Europe/Paris` in the jest configuration and cover midnight and both clock changes.

### D9. Item screen

Reads `getEntry`; `null` → « Cet élément n'est plus dans ta bibliothèque. »; a note's `user_note` is its content (a virtualised text is not needed: cut at 20 000 characters with « Texte coupé, la fiche l'affichera en entier. »); `Linking.openURL` only for `/^https?:\/\//i`, a rejection says so and is not logged. Nothing is written (RG-75 counts opening a fiche, not this screen).

### D10. Réglages

`GET /healthz` bounded at 10 seconds and asked at each opening; it ignores the token, so « Serveur joignable » and « Accès refusé » can show together, which the sync line tells. Version from `expo-constants`.

### D11. Dependency and imports

`expo-symbols` by `npx expo install`, imported by `ui/Icon` only. `no-restricted-imports` also forbids `expo-glass-effect`, `react-native-reanimated`, `react-native-gesture-handler` and `react-native-worklets`, which are in `node_modules` only through `expo-router`.

### D12. Tests

- jest: `renderRouter` with the real routes, an injected engine (`RootLayout` takes it from an overridable module) on `node:sqlite` and the fake server; tab titles and search through native props; `headerRight` (not `unstable_headerRightItems`, which jest does not render). `renderRouter` turns fake timers on: the engine's bound must be advanced by hand.
- Implementation (2026-12-03): `src/testing/renderApp.tsx` is the helper; the text of the native search bar is not drawn by jest, so the command sent to it is asserted.
- Not in jest (simulator list, task 9, and the grouped QA): insets, large title collapse, search placement, sheet detents, glass, SF Symbols, VoiceOver, maximum Dynamic Type.

## Paths touched

- App only; no Go package, no `api/openapi.yaml` operation or schema, no migration (server or local), no prompt or fiche schema, no eval run.
- Docs: `docs/glossary.md` (Aujourd'hui, bloc « À lire », « Reprendre la lecture »; Accueil removed; Bibliothèque corrected; À trier), `docs/spec-v1.md` (screens, navigation, « Accueil provisoire » removed), `docs/metier.md` (RG-100 and RG-101, the two blocks; RG-35 made precise with Ghislain on 2026-12-03: a failed item is in À trier only without category), `docs/dev/conventions-app.md`, `docs/dev/testing.md`, `docs/backlog.md`, `app/CLAUDE.md`.

## Guarantees

- **user_id (RG-90)**: the screens read the copy only, filled by `GET /api/sync`.
- **Private items (RG-12, RG-92)**: shown with a lock; nothing is sent; nothing is logged (spec « The screens log nothing »).
- **Budget (RG-81)**: not applicable.

## Risks / Trade-offs

- **« Reprendre » stays absent and « À lire » does not shrink until E5-04** (proposal, Known limits). A failed item shows neither its reason nor « Relancer » (RG-35) and « partiel », « tronqué » (RG-24, RG-37) are not shown: they come with the fiche.
- **Native tabs, search and sheets are only partly testable in jest**: the simulator run carries them.
- **`json_extract` on every row to read**: the volume test of `offline-cache` (10 000 items) gains the `hasFiche` list and the count.
- **`Intl.Segmenter` in Hermes is unverified**: hence the fallback, tested both ways.

- **Checked on the iPhone 18 Pro simulator on 2026-12-03** (iOS 27.0, `make build-ios-sim`, a local fictitious API with 132 items, task 9.1): tabs, large titles, native search, SF Symbols, sheets, Réglages; a search with accents through the real `expo-sqlite` (`cre` finds and marks « Crème »); « Tout voir » from a scrolled library, then with a search and an opened item (list at its top, search emptied, 90 items as announced); a search typed in a scrolled list starts at its top; a choice in a sheet shows its chip; offline (« Hors ligne · copie de 14:17 ») and dark; full resync over a kept copy; maximum text size (nothing cut; the header buttons' text is reduced to the bar, whose title hides when there is no room). Two defects were found and fixed (chips scrolled away, header icon too large). Changing the text size while a screen is shown leaves its first line partly under the search until it is scrolled. Not checked there: VoiceOver, a cold item link (the development launcher takes it), the first sync on screen; the last two are covered in jest, all three go to the grouped QA.

## Migration Plan

None; an older build reads the same copy.

## Open Questions

None. Decided by Ghislain on 2026-12-03 after the pass: « À lire » keeps an item queued again for analysis as long as it has a fiche; À trier stays « without category » (contract and copy), pending items included in the filter, and the glossary's definition is aligned on it. The texts marked *(session)* in mockups.md are to be confirmed at the grouped QA.
