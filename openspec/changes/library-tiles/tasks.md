# Tasks

No contract, no migration, no schema, no prompt. Groups 1 to 4 stand on the art direction only. Group 5 waits for `today-scene` to be merged.

## 1. Bricks that depend on nothing

- [x] 1.1 Failing tests: « A category has the same pattern on its tile and on its page » (its part on `patternOf`), « The curves take nothing from the texts », « The pattern of a category fills its frame »; the patterns of items unchanged.
- [x] 1.2 `patternOf(id, frame?)`, `InkPattern` with its frame and its glide style, `curves` in `categoryFill` (D3).
- [x] 1.3 Failing unit tests, then `columnsFor` and `tileLines` (D1, D2): « The number of columns follows the width and the text size », « Forty roots keep the order of the user », « Two tiles of a line unfold one after the other ».
- [x] 1.4 `docs/dev/conventions-app.md` (« Couleurs de catégorie »: the curves of a category).

## 2. The tile

- [x] 2.1 Failing tests: « A root is a tile in its colour », « A long name is written whole », « VoiceOver reads a tile as one button », « What is written on a tile is readable over its curves ».
- [x] 2.2 `CategoryTile`, tokens `sizes.categoryTile` and `sizes.categoryTileWide`, the icon in a given colour (D1).
- [x] 2.3 `docs/glossary.md` (« Tuile »).

## 3. The shelves in tiles

- [x] 3.1 Failing tests: « The size of a tile does not tell its number », « A tile alone on its line takes the whole width », « At the accessibility sizes the roots are rows », « A deep subcategory takes one touch by level », and the scenarios whose text changes (« The unfolded tree follows the order of the user », « At an accessibility text size the rows are set in by a smaller step », « At the accessibility sizes a name has the whole line », « The shelves show the icon of each category », « Every list of categories shows the same icons », « Titles and texts have each their font »). The others of `ShelvesScreen.test.tsx` stay green without a change of what they assert.
- [x] 3.2 The row of a category and « Tout <nom> » taken out of `ShelvesContent`, without any change on the screen.
- [x] 3.3 The lines of tiles and their panels in `ShelvesContent` (D2).
- [x] 3.4 `docs/metier.md` (RG-131, dated precision), `docs/dev/conventions-app.md` (« Interface », « Icône d'une catégorie »).
- [x] 3.5 Review of groups 1 to 3: the delta `category-arrangement`; « Every list follows the order of the user », « Touching a shelf opens its list », the search, the sync, « Déplacer vers… » and the captures to send played in tiles and in rows; the reason of the AI, the press, the dark theme and a root merged or deleted while unfolded tested on a tile.

## 4. The glide

- [x] 4.1 Failing tests: « The curves glide by a small share of the scroll », « The curves cover the tile all along », « The curves are still with reduced motion ».
- [x] 4.2 `ItemList` as an `Animated.FlatList` giving its `distance`; the tests of `BackToTop` and of the lists stay green (D5).
- [x] 4.3 `useGlide` in `ui/motion/scroll.ts`, one style by line of tiles (D3).
- [x] 4.4 `docs/dev/conventions-app.md` (« Mouvement »).
- [x] 4.5 Failing tests, then `shortcutColumns`: « The shortcuts stand two by two when a name has no room »; `docs/dev/conventions-app.md` (« Interface ») and `docs/spec-v1.md`.

## 5. The page of a category (after `today-scene`)

- [x] 5.1 The branch brought up to date with `feat/today-scene`. The choice of the bar written in `design.md` (D4): a strip under it, which turns by a threshold. Its look on the simulator is checked with 6.3.
- [x] 5.2 Failing tests: « The header has the colour of the category », « The header has its colour before the page is read », « The header follows the colour of its category », « The buttons of the bar are readable on the header and past it », « The bar is readable wherever the page rests », « The subcategories are readable on the header », « At the accessibility sizes the subcategories are under the header », « A category has the same pattern on its tile and on its page » (whole). The present scenarios of the page stay green.
- [x] 5.3 `colour` in the `ListScope` of a category; `Chip` and `PageSummary` in given colours.
- [x] 5.4 `CategoryHeader`, the bar of the page and the colour of the pull wheel; `useSeen` and `useCrossed` shared (D4).
- [x] 5.5 `docs/metier.md` (RG-131: « la page d'une catégorie s'ouvre sur un en-tête dans sa couleur »), `docs/spec-v1.md`, `docs/dev/conventions-app.md` (« Interface »: a native large title over a fill), `docs/backlog.md` (E10-06).

## 6. Integration checks

- [x] 6.1 `make check` is green.
- [x] 6.2 `code-reviewer` on the uncommitted diff and `/web-design-guidelines`, findings settled.
- [x] 6.3 The grouped check of `design.md` (« To check on a device »), once.
- [x] 6.4 `/opsx:verify`: every scenario of the deltas named by a test.
- [ ] 6.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)
