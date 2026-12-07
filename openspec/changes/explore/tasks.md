# Tasks

No contract, migration (server or copy), prompt or fiche schema change: the work starts with the shared pieces and the test harness. Every scenario of the deltas has one jest test with its exact title, on the real routes (`renderApp`), the copy a real `node:sqlite` file filled by fake sync pages, the server a fake behind the generated client (design D15). Before coding: `graphify check-update .`, read RG-50 to RG-59, RG-72 to RG-74, RG-97, RG-98, ADR-0009, ADR-0018, ADR-0022, ADR-0035. Never use the names `CategorySheet.tsx`, `ContentTypeSheet.tsx`, `TagsSheet.tsx`, `index.ts` in `features/classification/` (reserved for the Fiche session).

## 1. Shared components

- [ ] 1.1 Move `CategoryDot`, `Badge`, `ChoiceRow` from `features/library/` to `src/ui/` and update their imports (design D14); verify `make check-app` green with the library tests unchanged

## 2. Test harness

- [ ] 2.1 `src/testing/fakeWrites.ts`: scripted answers (`status` with a body or a problem, `noAnswer`, `never`, `held`), every request recorded with method, path, parsed body and `Authorization` (design D15); verify with a test of the fake itself (a recorded `PATCH`, a `noAnswer` that rejects, an aborted `never`)
- [ ] 2.2 `renderApp`: one `apiClient` routing `/healthz` to `FakeHealth` and `/api/…` to `FakeWrites` (`app.writes`), `@/ui/ContextMenu` mocked by its child, `TabName` with `explore`, helpers to read and fire a row's accessibility actions and to press a button of a spied `Alert.alert` or `Alert.prompt`; verify the existing app tests stay green
- [ ] 2.3 `docs/dev/testing.md` (« Écrans et navigation »): `FakeWrites`, the menu mock and why (design Context), alerts, the « Not provable in jest » rows of design D15; verify `make check-docs`

## 3. Third tab

- [ ] 3.1 Tests first, see them fail: app-shell « The app opens on Aujourd'hui », « A tab keeps its place », « An item link opened from a cold start can go back », « Réglages opens from a tab », « The first sync is explained », « Nothing copied and no server », « Nothing copied and a refused token or a failed sync », « An unavailable copy offers no retry », « An error with a copy keeps the content », « A full resync keeps the content and says why »
- [ ] 3.2 `(tabs)/_layout.tsx` third trigger, `(tabs)/(explore)/_layout.tsx` and `explore.tsx`, `ExploreScreen` with `Screen`, `SyncLine`, `CopyGate`, `ResyncNotice` (design D1, D2); verify the 3.1 tests pass
- [ ] 3.3 `docs/spec-v1.md` « Navigation » (three tabs) and `docs/dev/conventions-app.md` « Routes et navigation » (routes table with `(explore)`; the three tabs mount at launch); verify `make check-docs`

## 4. Explorer content

- [ ] 4.1 Tests first: `cloudSize` table test (bounds of one and two thirds, a single tag, every count equal)
- [ ] 4.2 Tests first, see them fail: explore « The tree lists roots and subcategories by name with their counts », « A proposal carries its badge », « Private items are counted », « A subcategory whose root is not in the copy is listed among the roots », « Types are listed by name with their counts and badge », « A tag carried by no item is not shown », « The size of a tag follows its count », « Without any carried tag there is no Tags section », « A sync updates Explorer », « Explorer offline shows the copy », « The help line is shown below the content »
- [ ] 4.3 `useExplore`, `CategoryTree`, `TypeList`, `TagCloud`, `cloudSize`, help line, accessibility labels (design D2, D3); verify the 4.1 and 4.2 tests pass
- [ ] 4.4 Tests first, then the row touch through `useOpenLibrary` (design D3): « A category opens the library on it and its subcategories », « A type opens the library on it », « A tag opens the library on it, leaving an opened item »
- [ ] 4.5 Test first, then app-shell « Texts of the home screen scale » with Explorer and its cloud (the sheet « Nouvelle catégorie » joins it in 7.4)
- [ ] 4.6 `docs/glossary.md`: « Explorer » (`ExploreScreen`, route `explore` of the tab `(explore)`) and « Nuage de tags » (`TagCloud`); `docs/spec-v1.md` Explorer row; verify `make check-docs`

## 5. Menus and the first write

- [ ] 5.1 Tests first: `menus.ts` table tests (every row state of design D5, orphan subcategory, pending), `problems.ts` table tests (every row of design D7, a non-JSON body, an abort by the 15 s bound, `204`)
- [ ] 5.2 `menus.ts`, `problems.ts`, `ui/ContextMenu.tsx` (the only `Link.Menu`, design D4), the rows of Explorer wrapped with their actions as menu and `accessibilityActions`; verify 5.1 and the explore tests pass
- [ ] 5.3 Tests first, see them fail: classification-actions « A proposed subcategory with items offers accept, edit and merge », « An empty active root offers every category gesture », « A root with an empty subcategory offers no deletion », « A lone category offers no merge », « An active type offers renaming only », « A proposed type offers accept, rename and merge », « A tag offers rename and merge »
- [ ] 5.4 Tests first, see them fail: « Accepting a proposed category writes its status, then syncs », « Accepting a proposed type writes its status, then syncs », « The copy is unchanged until the sync applies the change »
- [ ] 5.5 `useClassificationWrites` (mutation key, `networkMode: 'always'`, no scope, one write at a time, 15 s bound, sync after every attempt, no log; design D6), `useClassificationActions` with « Accepter », `WritePending` in Explorer; verify 5.3 and 5.4 pass and `git grep -n console app/src/features/classification` is empty
- [ ] 5.6 `docs/dev/conventions-app.md` « Données » (first mutations: online only, `networkMode: 'always'`, no queue, one write at a time, bound, sync after every attempt, outcomes, no log; `ui/ContextMenu` the only `Link.Menu`) and `docs/spec-v1.md` « Application mobile » (management written online, then synced); verify `make check-docs`

## 6. Refusals, offline, one at a time

- [ ] 6.1 Tests first, see them fail: « Without network a gesture is refused », « A gateway error is no network », « A server that does not answer within 15 seconds is no network », « A refused token is said », « A refusal without detail gives its status », « A second gesture while a write waits sends nothing »
- [ ] 6.2 The alerts of design D7 and D8 (H4, `tokenRefused`, `refused`) and the pending state; verify 6.1 passes

## 7. Create and edit a category

- [ ] 7.1 Tests first: `categoryChanges.ts` table tests (each member alone, blank description to `null`, initial `null`, line breaks shown as spaces, name changed and changed back, lengths in code points), `placeChoices` and `palette` (eight unique `#RRGGBB`)
- [ ] 7.2 Tests first, see them fail: « Créer is disabled while the name is blank », « A root is created with its swatch », « A subcategory is created under its root with the root's colour », « A taken name is said under the field with the way to merge », « A name too long is refused before sending », « Nouvelle catégorie opens the creation sheet », « Eight swatches, and the root's colour for a subcategory »
- [ ] 7.3 Tests first, see them fail: « Only the changed member is sent », « Nothing changed keeps Enregistrer disabled », « A name with a line break is shown on one line and not sent untouched », « A cleared description is sent as null », « The sheet of a proposal says what accepts it », « A taken name under the parent is said under the field », « A subcategory takes its root's colour again », « A description too long is refused before sending », « The emplacement offers the roots only », « A move sends the new parent », « A category with subcategories cannot be moved », « A category removed meanwhile is said gone »
- [ ] 7.4 Routes `category/new` and `category/[id]` in the root Stack, `CategoryForm` (snapshot, header buttons, inline taken name), `PlacePicker`, `ColourSwatches`, `palette.ts`, `categoryChanges.ts`, « Modifier… » and « Nouvelle sous-catégorie » (design D10, D12); add the sheet to « Texts of the home screen scale »; verify 7.1 to 7.3 pass
- [ ] 7.5 `docs/dev/conventions-app.md` routes table (`category/new`, `category/[id]` as `formSheet`; the palette as the second exception to theme colours, until track C); verify `make check-docs`

## 8. Merge

- [ ] 8.1 Tests first: `mergeTargets.ts` table tests (itself, own subcategories, subcategories when the source has some, proposals, types, tags carried by no item, tag search folding)
- [ ] 8.2 Tests first, see them fail: « The category targets leave out what is impossible », « A category without subcategory can go into another's subcategory », « A cancelled merge sends nothing », « A confirmed category merge sends its target, then syncs », « The confirmation of a root with subcategories says where they go », « A type merge says the fiches stay generic », « A tag target is searched by name and confirmed », « A type accepted meanwhile is not merged », « A merge sent again after a lost answer succeeds »
- [ ] 8.3 Route `merge/[kind]/[id]`, `MergeTargetSheet`, `confirmations.ts` (G2 to G4, singular and empty counts of design « Texts »), H5 with the kept request (design D8, D11); verify 8.1 and 8.2 pass
- [ ] 8.4 `docs/dev/conventions-app.md` routes table (`merge/[kind]/[id]`); verify `make check-docs`

## 9. Delete, rename, logs

- [ ] 9.1 Tests first, see them fail: « A confirmed deletion is sent, then syncs », « A category the server finds not empty is not deleted », « A refused write also asks for a sync », « A tag is renamed and shown as the server kept it », « A taken tag name points to merging », « An unchanged or blank name sends nothing », « A type is renamed with the name typed », « A type name too long is refused before sending », « Managing logs no name »
- [ ] 9.2 « Supprimer » with H3, `renamePrompt.ts` (design D13); verify 9.1 passes and the whole `classification-actions` and `explore` suites pass

## 10. Device check

- [ ] 10.1 `make build-ios-sim`, then the iPhone 18 Pro simulator with a local backend and fictitious categories, types and tags: items 1 to 9 of the design's QA checklist, light and dark, largest text size; record what the simulator shows of the menu title (design D4, unverified) in the design's Risks; light and dark screenshots for the grouped QA

## 11. Checks

- [ ] 11.1 `make check` green
- [ ] 11.2 `code-reviewer` on the uncommitted diff, plus `/web-design-guidelines` on the app UI files; findings fixed or answered
- [ ] 11.3 `/opsx:verify` passes
- [ ] 11.4 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)
