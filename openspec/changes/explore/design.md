# Design

See proposal.md for the decisions taken with Ghislain (2026-12-03 and 2026-12-07) and the validated mockups (C1, C2 in `library-mockups.html`; E1 to H5 in `explore-mockups.html`); the specs give the observable behaviour. The objections of the adversarial pass of 2026-12-07 are folded into the decisions and listed at the end.

## Context

- Every management route exists since contract 0.6 (`api/openapi.yaml` 0.7.0): `createCategory`, `updateCategory`, `deleteCategory`, `mergeCategory`, `updateContentType`, `mergeContentType`, `updateTag`, `mergeTag`. Their `detail` is French and shown as is (`api/openapi.yaml`, « Problem types »). A merge sent again answers the final target with `200` and writes nothing; a category already deleted answers `204`; a `PATCH` that changes nothing writes nothing; `{}` is refused (`400`). A tag's name is normalised by the server, which answers the kept name.
- The copy already gives the tree (roots by name, subcategories by name, an orphan subcategory among the roots), the types and the tags by name, each with counts computed from the copy, private items included (`features/offline/queries.ts`, `listCategories`, `listContentTypes`, `listTags`). No copy schema change is needed.
- The sync engine runs one sync at a time; a request during a run gives exactly one more run after it (offline-cache, « Only one sync runs at a time… »). `useRequestSync()` returns that request's promise.
- The app has never written to the server except through the share extension: no mutation, no `Alert`, no context menu yet. `apiClient` is replaced in route tests by a getter (`src/testing/renderApp.tsx`), today answering `/healthz` only.
- Library versions read in `app/node_modules` (`app/package.json`): expo-router 58.0.34, react-native 0.88.1, @tanstack/react-query 5.108.4 (query-core of the same), openapi-fetch 0.17.0, @testing-library/react-native 14.1.0, jest-expo 58.0.16.
- **`Link.Menu` renders nothing in jest** (tried on 2026-12-07): a `Link` holding a `Link.Menu` goes through `LinkWithPreview` on iOS (`expo-router/build/link/ExpoLink.js:85`), whose native view exists only when `global.RN$Bridgeless === true` (`build/link/preview/native.js:69`), false in jest; the whole row, trigger included, disappears. Setting the flag breaks React Native's jest setup (`RN$registerCallableModule`).
- The Fiche session (track A) adds `CategorySheet.tsx`, `ContentTypeSheet.tsx`, `TagsSheet.tsx` and `index.ts` in `features/classification/` (item correction sheets, behind its offline queue). These four names are theirs; this change uses none of them and adds no copy migration (coordination of 2026-12-07).

## Goals / Non-Goals

Goals: the specs; a small `features/classification/` interface the review (E5-06) reuses as is. Non-goals: the proposal's; no optimistic display (the copy stays the only source of what is shown); no write of the copy by the app.

## Decisions

### D1. Files

| Where | What |
| --- | --- |
| `src/app/(tabs)/_layout.tsx` | third `NativeTabs.Trigger` `(explore)`, label « Explorer », SF Symbols `square.grid.2x2` / `square.grid.2x2.fill` |
| `src/app/(tabs)/(explore)/_layout.tsx`, `(explore)/explore.tsx` | the tab's `TabStack` (title « Explorer », large title, « Réglages »), thin route to `ExploreScreen`. No `item/[id]` in this tab: a row opens the library. |
| `src/app/_layout.tsx` | three more `formSheet` routes, with the `sheet` options of `settings` and `filter/[kind]` |
| `src/app/category/new.tsx` | creation sheet; optional `parent` search parameter (« Nouvelle sous-catégorie ») |
| `src/app/category/[id].tsx` | edition sheet |
| `src/app/merge/[kind]/[id].tsx` | target sheet; `kind` is `category`, `type` or `tag`, `id` a category id, a type key or a tag id; anything else redirects to `/explore` |
| `src/features/explore/` | `ExploreScreen`, `CategoryTree`, `TypeList`, `TagCloud`, `useExplore` (one copy query), `cloudSize.ts` (pure) |
| `src/features/classification/` | `useClassificationWrites.ts` (mutations, D6), `problems.ts` (outcomes and texts, D7), `useClassificationActions.ts` (gestures with their UI, D9), `menus.ts` (pure, D5), `mergeTargets.ts` (pure, D11), `categoryChanges.ts` (pure, D10), `palette.ts` (D12), `confirmations.ts` (D9), `renamePrompt.ts` (D13), `CategoryForm.tsx`, `PlacePicker.tsx`, `ColourSwatches.tsx`, `MergeTargetSheet.tsx`, `WritePending.tsx` |
| `src/ui/ContextMenu.tsx` | the only use of `Link.Menu` (D4) |
| `src/ui/` | `CategoryDot`, `Badge`, `ChoiceRow` move here from `features/library/` (D14) |
| `src/testing/` | `fakeWrites.ts`, `renderApp.tsx` extended (D15) |

The routes stay thin (conventions-app, « Organisation »). The three sheet routes are at the root, above the tabs, so that the review (tab Aujourd'hui) opens them as Explorer does.

### D2. Explorer screen

- Same shape as Aujourd'hui (library D6): `Screen` (its `ScrollView` first and alone at the root), `SyncLine`, then `CopyGate` when the gate is not `content`, else `ResyncNotice`, `WritePending` (D6), the sections and the help line. Tree, types and tags are short lists: no `FlatList`.
- One copy read, `useExplore` = `useCopyQuery(['explore'], …)` over `listCategories`, `listContentTypes`, `listTags`, read together; invalidated by every visible change of the copy (library D4). The sheets read the copy with their own keys under `['offline', …]`.
- Sections « Catégories » (always, with « Nouvelle catégorie » last), « Types » (absent when the copy has none), « Tags » (absent when no tag is carried, explore spec), then the help line in `textMuted`, caption size.
- A row: category dot (subcategories indented), name, badge « Proposée » / « Proposé » (the library's pending `Badge`), count in `textMuted`. Accessibility label: « Kubernetes, dans Infra & DevOps, proposée, 3 éléments » (« dans … » for a subcategory under its root, « 1 élément » singular); role `button`.
- Orders are those of the copy's queries (by name, `localeCompare` of the copy); types by name as in E1, not by count as in C2 (E1 is the later mockup).

Alternatives: a `SectionList` (needless for a few dozen rows, and its header would have to hold the sync line); reading the server (`GET /api/categories`) for fresher counts (ADR-0035 says the copy computes counts; it would also break offline).

### D3. Tag cloud and row touch

- `cloudSize(count, max)`: `large` when `3 × count ≥ 2 × max`, `medium` when `3 × count ≥ max`, else `small`; drawn as `subheading` semibold, `body` semibold, `callout` regular (theme sizes, Dynamic Type kept). Tags wrap in a row (`flexWrap`), each a 44-point target with its label « kubernetes, 6 éléments ».
- A touch calls `useOpenLibrary()` (the only way to a filtered library, library D2): `{ category: { id, name } }`, `{ type: { id: key, name } }`, `{ tags: [{ id, name }] }`. A category filter includes its subcategories (offline-cache).

### D4. Context menu and VoiceOver actions

- `ui/ContextMenu` (`{ actions, title?, href, onPress, children }`) wraps its single child in `Link` (`href` `/library`, `asChild`), `Link.Trigger` and `Link.Menu` with one `Link.MenuAction` per action (`children` = title, `icon` SF Symbol, `destructive`, `disabled`, `onPress`). The row's `onPress` calls `event.preventDefault()` then `openLibrary`: the link's own navigation then does nothing (`useLinkToPathProps.js:74` checks `defaultPrevented`; `preventDefault` sets it, `react-native/Libraries/Renderer/implementations/ReactFabric-dev.js:17442`; `BaseExpoRouterLink.js:116` calls the given `onPress` first). Props read in `expo-router/build/link/elements.d.ts` (`LinkMenuActionProps`: `destructive`, `disabled`, `icon`, `onPress`, `subtitle`; `LinkMenuProps`: `title`, `subtitle`) and `elements.js:116` (`onSelected` calls `onPress`). Doc of the version: https://docs.expo.dev/versions/v58.0.0/sdk/router/.
- The menu's `title` is the AI's reason on a proposal (« Proposée par l'IA : « … » », E2 and H1), absent otherwise. Whether iOS shows a root menu's title over the lifted row is **unverified**: checked on the simulator (QA).
- **One list, two outputs**: the row's actions (D5) give the menu and the row's `accessibilityActions` (`name` = action key, `label` = title) with one `onAccessibilityAction`. VoiceOver users reach every gesture without the long press (decided 2026-12-07).
- **In jest**, `renderApp` replaces `@/ui/ContextMenu` by its child alone (the menu cannot render, Context). The gestures are driven through the row's accessibility actions, the real VoiceOver path; the menu itself is a simulator and QA check. `ui/ContextMenu` holds no decision, as `expoCacheDb.ts`.
- `ui/ContextMenu` is the only file that uses `Link.Menu`; the review checks it (`git grep -n "Link.Menu" app/src`).

Alternatives: `ActionSheetIOS` on `onLongPress` (testable, but a bottom sheet, not the context menu Ghislain chose); a dependency (`react-native-ios-context-menu`, `zeego`): a new dependency, refused; mocking expo-router internals in jest (couples the tests to a private module).

### D5. Which gestures a row offers (`menus.ts`, pure)

`categoryActions(category, tree)`, `typeActions(type, types)`, `tagActions(tag, tags)` give ordered `{ key, title, icon, destructive? }` lists, exactly as the spec's first requirement: Accepter (`checkmark`), Modifier… (`pencil`), Nouvelle sous-catégorie (`plus`), Fusionner dans… (`arrow.triangle.merge`), Supprimer (`trash`, destructive), Renommer… (`pencil`). « Supprimer » when the copy sees the category empty: own count 0 and no subcategory in the tree; the server decides in the end (`409`). « Nouvelle sous-catégorie » when `parent_id === null` and the row is a real root (an orphan subcategory listed among the roots keeps its `parent_id`, so it gets no such action). « Fusionner dans… » only when `mergeTargets` (D11) is not empty. While a write waits (D6), every action is `disabled` in the menu and ignored by the accessibility handler.

### D6. Writes (`useClassificationWrites.ts`)

- One TanStack `useMutation` per route, all under the mutation key `['classification']`, through `apiClient` (conventions-app, « Données »): `createCategory`, `updateCategory`, `deleteCategory`, `mergeCategory`, `updateContentType`, `mergeContentType`, `renameTag`, `mergeTag`. Each returns `Promise<WriteOutcome<T>>` (D7) and never throws.
- `networkMode: 'always'` and `retry: 0`: with the default `online` mode a mutation is **paused** while TanStack's `onlineManager` says offline, which would be a queue (`@tanstack/query-core/src/retryer.ts:96-100`, `src/mutation.ts:330-337`). No `scope`: a scope serialises mutations, another queue.
- **One write at a time**, for the whole app: `pending = useIsMutating({ mutationKey: ['classification'] }) > 0`; a call while pending answers `{ kind: 'busy' }` without sending. `WritePending` shows « Envoi au serveur… » (with an activity indicator, live region) on the screen that hosts the gestures; sheets disable their confirming button and show the indicator in its place.
- **Bounded**: each request has its own `AbortController` aborted after `WRITE_TIMEOUT_MS = 15_000` (Réglages waits 10 s for `/healthz`, the sync 30 s for a page; a management write is one SQLite transaction on the NAS).
- **Sync after every attempt**: once the request ends, whatever its outcome (`busy` aside), `useRequestSync()()` is called and not awaited. A success needs it to show the change; a refusal or a lost answer means the copy differs from the server; when offline, the failed sync makes the line say « Hors ligne ». A sync running during the write is followed by one more (offline-cache), so a running full sync, whose bound may predate the write, never hides it.
- The app never writes the copy, nor keeps the answer as a display state: what Explorer shows comes from the copy only. The tag name the server kept arrives by the sync, so the typed name is never shown (backlog, inherited from E4-08).
- **No log**: no `console` in `features/classification/` (checked as `features/offline/`: `git grep -n console app/src/features/classification` must be empty); an outcome keeps a status, a problem type and the server's `detail`, never the request.

Alternatives: plain `fetch` calls in components (no shared pending state, no single place for the outcome); TanStack's `onlineManager` fed by the sync state (stale: no timer, ADR-0018); an offline queue (Ghislain: refused).

### D7. Outcomes and what is shown (`problems.ts`, pure)

`classify(response | error, aborted)` gives a `WriteOutcome`:

| Answer | Outcome | Shown |
| --- | --- | --- |
| `2xx` (`204` without body, openapi-fetch `dist/index.mjs:180`) | `done` with the body | nothing; a sheet closes |
| `409 name-taken` | `nameTaken` | category: under the name field, « « {nom} » existe déjà sous {racine}. Pour réunir les deux, fusionne-les. », or « … existe déjà à la racine. … »; tag: alert « Ce tag existe déjà. Pour réunir les deux, fusionne-les. »; type: alert « Un autre type porte déjà ce nom. » |
| `404` | `gone` | alert « Cette catégorie n'existe plus. », « Ce type n'existe plus. », « Ce tag n'existe plus. »; a sheet closes |
| `401` | `tokenRefused` | alert « Accès refusé », « Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli. » (texts of app-shell) |
| `502`, `503`, `504`; the request rejects (not an abort by the app); the 15 s bound | `noAnswer` | merge: H5 (D8); else H4 « Pas de réseau », « Ce changement se fait sur le serveur. Réessaie une fois connecté. », « OK » |
| any other status, or a body that is not JSON | `refused` with `status`, `type`, `detail` | alert « Hippo a refusé » with `detail` as is; without it « Le serveur a refusé ce changement (HTTP {code}). » (as the share extension, spec-v1) |

The `{nom}` of a taken category name is the name sent, trimmed; `{racine}` the parent's name in the copy. openapi-fetch rethrows a rejected `fetch` and parses an error body as JSON when it can (`dist/index.mjs:121-123`, `196-201`): a non-JSON error body is `refused` with its status. The business types are recognised by their `urn:hippo:problem:<slug>` (conventions-app, « Données »).

### D8. Offline, and a lost merge

- **No pre-check**: a gesture is always tried; « offline » is what its own request shows (D7 `noAnswer`). The sync state is not used: without a timer it can say « Hors ligne » long after the network came back, or « À jour » after it dropped (ADR-0018). No dependency (netinfo excluded). With Tailscale off, the request fails at once (name resolution); the 15 s bound covers a silent network.
- Nothing is kept to be sent later: a `noAnswer` ends the gesture (spec).
- **Merges** (`mergeCategory`, `mergeContentType`, `mergeTag`): `noAnswer` shows H5 « Serveur injoignable », « La fusion a peut-être eu lieu. Réessayer la renvoie sans risque. », « Annuler », « Réessayer ». « Réessayer » sends the very same method, path and body (kept by the gesture, not rebuilt from the copy, which may have changed). The server answers the final target with `200` and writes nothing when the first merge went through (contract, « Sent again »); a `404` then (the source merged elsewhere since) is shown as `gone`.
- Other gestures without answer show H4. A `PATCH` and a `DELETE` are safe to repeat; a creation whose answer was lost may exist: the sync after it shows it, and creating it again answers `name-taken` (accepted, Risks).

### D9. Gestures with their UI (`useClassificationActions.ts`, `confirmations.ts`)

The interface the review reuses:

```ts
type RowAction = { key: ActionKey; title: string; icon: string; destructive?: boolean; run: () => void };
function useClassificationActions(): {
  pending: boolean;
  categoryActions(category: Category, tree: CategoryNode[]): RowAction[];
  typeActions(type: ContentType, types: ContentType[]): RowAction[];
  tagActions(tag: Tag, tags: Tag[]): RowAction[];
  newCategory(parentId?: number): void;
};
```

- `run` of « Accepter » sends at once (no confirmation, E2: the gesture is reversible); « Modifier… » and « Nouvelle sous-catégorie » navigate to `/category/[id]` and `/category/new?parent=…`; « Fusionner dans… » to `/merge/[kind]/[id]`; « Supprimer » confirms (H3) then sends; « Renommer… » prompts (D13).
- Confirmations are native `Alert.alert` with « Annuler » (`cancel`) and the destructive verb (`destructive`); texts in « Texts ». Counts come from the copy (private items included, as the server moves them, RG-74, RG-72).
- Outcomes are shown by `Alert.alert` (D7), except the inline taken category name of the form.

The lower layer, `useClassificationWrites`, stays usable alone (the review's own sheets may need it).

### D10. The category form (`CategoryForm.tsx`, `categoryChanges.ts`)

- One component for both routes. Edition starts from a **snapshot** of the category read from the copy when the sheet opens; a sync during the edit does not reset the fields. A category absent from the copy shows « Cette catégorie n'existe plus. » (state of the sheet).
- Native header (as `FilterSheet`): « Annuler » left, « Nouvelle catégorie » or « Modifier » as title, « Créer » or « Enregistrer » right (`HeaderButton`, bold), replaced by an activity indicator while pending.
- Fields: « Nom » (single line, `autoCapitalize: 'sentences'`), « Description (facultative) » (multi-line, placeholder « Ce qui va dans cette catégorie »), the RG-52 footnote, « Emplacement », « Couleur ». A proposal shows the banner of F2 first.
- **Line breaks of an AI name**: the name field starts from the stored name with each run of line breaks shown as one space; untouched, it is not sent (below). Sent only once edited, as shown.
- `changedMembers(snapshot, fields)`: `name` when its trim differs from the shown initial's trim; `description` when its trim differs (blank → `null`; an initial `null` and a blank field are equal); `parent_id` when the place changed; `color` when the choice changed (`null` = root's colour). A creation sends `name`, then `parent_id`, `description`, `color` only when set. `{}` never leaves the app: « Enregistrer » is disabled.
- Checks before sending, in characters (code points): name 1 to 50 once trimmed, else « 50 caractères au plus. » or the disabled button; description 200 at most, else « 200 caractères au plus. ». The server stays the judge (its `400` is `refused`, D7).
- **Emplacement** (`PlacePicker.tsx`, F3): a second view inside the same sheet, not a pushed route (a stack inside a `formSheet` is not needed for one level); its header shows « ‹ Modifier » (or « ‹ Nouvelle catégorie ») to come back. Lists « Catégorie racine » and the copy's roots, proposals included, the category itself excluded (`placeChoices`, pure). A category with subcategories in the copy shows « Catégorie racine », not pressable, and the footnote.

### D11. Merge targets (`mergeTargets.ts`, pure; `MergeTargetSheet.tsx`)

- Category: the tree without the source, without the source's subcategories, and without any subcategory when the source has some (RG-51; contract `category-too-deep`); proposals included (a proposed target is allowed). Type: every other type, active or proposed (contract). Tag: every other tag of the copy, those carried by no item included (a valid target, and the only way to reach one), by name.
- Sheet G1: header « Annuler », title « Fusionner « {nom} » »; for a category, the line « Ses {n} éléments y passent. La cible garde son nom, sa couleur et sa description. »; section « Dans »; rows as `ChoiceRow` with counts. Tag: native search bar (`Stack.SearchBar`), filtering by name with the copy's folding (case and accents ignored, from the start of a word). Touching a target opens the confirmation (G2 to G4); « Fusionner » sends; success closes the sheet.

### D12. Palette (`palette.ts`)

One constant, the only place of the provisional colours, to be replaced by the category palette of the backend change of track C (proposal):

`[{ name: 'Bleu', hex: '#3A5BC7' }, { name: 'Violet', hex: '#7A4FD0' }, { name: 'Bleu canard', hex: '#0F7C8C' }, { name: 'Orange', hex: '#C2571A' }, { name: 'Vert', hex: '#2F7D4A' }, { name: 'Ocre', hex: '#8C6A1F' }, { name: 'Framboise', hex: '#B3366B' }, { name: 'Ardoise', hex: '#5C6B7A' }]`

Colours of the mockups; names are session texts. `ColourSwatches` draws each as a 44-point target with a hairline border (decorative colour, conventions-app « Couleurs de catégorie »), label the name, state `selected`; a check mark, not the colour, tells the choice. A stored colour outside the palette (written earlier, or by the server's default) selects no swatch and is not sent unless a swatch is chosen. A root offers no « no colour » choice (F1, F2).

### D13. Renaming a type or a tag (`renamePrompt.ts`)

`Alert.prompt(title, message, buttons, 'plain-text', defaultValue)` (iOS only; `react-native/Libraries/Alert/Alert.js:179-183`, `type` defaults to `plain-text`). Title « Renommer le tag » or « Renommer le type »; message H2 for a tag, « Proposé par l'IA. Renommer l'accepte. » for a proposed type, none for an active one; default value the current name (line breaks as spaces, D10); buttons « Annuler », « Renommer ». A blank or unchanged (trimmed) name sends nothing; a type name over 40 characters shows « Le nom d'un type a 40 caractères au plus. » and sends nothing. The tag is sent as typed: the server normalises it (RG-58).

### D14. Shared components to `src/ui/`

`CategoryDot`, `Badge` and `ChoiceRow` serve the library, Explorer, the sheets and soon the review: they move to `src/ui/` (conventions-app: what serves several features goes to `ui/`). `graphify affected` (2026-12-07): `CategoryDot` is used by `FilterSheet`, `ItemCard`, `ItemScreen`; `Badge` by `ItemCard`; `ChoiceRow` by `FilterSheet`, all in `features/library/`. A move with its imports, in one task, `make check-app` green.

### D15. Tests

- Every scenario is one jest test named after it, on the real routes (`renderApp`), the copy a real `node:sqlite` file filled by fake sync pages (testing.md, « Copie locale », « Écrans et navigation »). Pure modules (`cloudSize`, `menus`, `mergeTargets`, `categoryChanges`, `problems`) get table tests too.
- **Writes**: `src/testing/fakeWrites.ts`, a fake server behind the generated client like `FakeSyncServer`: scripted answers (`status` with a body or a problem, `noAnswer`, `never`, `held`), each request recorded with its method, path, parsed body and `Authorization`. `renderApp`'s `apiClient` becomes one client whose `fetch` sends `/healthz` to `FakeHealth` and `/api/…` to `FakeWrites` (`app.writes`). Syncs stay on `FakeSyncServer`: a scenario scripts the server's answer, then the sync page that carries the change.
- **Menus**: `renderApp` mocks `@/ui/ContextMenu` by its child (D4); a helper reads a row's `accessibilityActions` and fires `accessibilityAction` events.
- **Alerts**: `jest.spyOn(Alert, 'alert')` and `jest.spyOn(Alert, 'prompt')` (React Native's own functions, not mocked by jest-expo, checked 2026-12-07); a helper presses a button by its text. Native dialogs are not drawn in jest.
- The 15 s bound with jest's fake timers (`renderRouter` turns them on). « Managing logs nothing » with `captureConsole`.
- `TabName` of `renderApp` gains `explore`.

| Not provable in jest | Checked by |
| --- | --- |
| the native context menu (long press, lifted row, title, icons, destructive red, disabled while pending), its tap that opens the library | simulator iPhone 18 Pro, then QA |
| `Alert.prompt` and `Alert.alert` drawn | simulator, QA |
| VoiceOver actions on the device, tag cloud at the largest text size | simulator or QA |

## Texts

From the mockups, as is: everything quoted in the specs except the session texts below. **Session texts** (not in a mockup, to validate at the grouped QA): « « {nom} » existe déjà à la racine. Pour réunir les deux, fusionne-les. »; « Un autre type porte déjà ce nom. »; « Cette catégorie n'existe plus. », « Ce type n'existe plus. », « Ce tag n'existe plus. »; « Hippo a refusé » and « Le serveur a refusé ce changement (HTTP {code}). »; « Envoi au serveur… »; « 50 caractères au plus. », « 200 caractères au plus. », « Le nom d'un type a 40 caractères au plus. »; « Renommer le type » and « Proposé par l'IA. Renommer l'accepte. »; the swatch names (D12); the accessibility labels (D2, D3); the counts in confirmations: 1 → « Son élément y passe et « X » disparaît. », « Son élément y passe. … » (type), « Son élément porte désormais « Y ». » (tag); 0 → « « X » est vide et disparaît. », « Il n'a aucun élément. » (type), « Aucun élément ne le porte. » (tag), each followed by « Une fusion ne s'annule pas. ». G3 does not say that a type merge holds for every user (V1 has one; the validated mockup wins over the backlog's wording).

## Paths touched

- App: `src/app/` (tabs layout, `(explore)/`, root layout, `category/`, `merge/`), `src/features/explore/`, `src/features/classification/`, `src/ui/` (`ContextMenu`, moved components), `src/features/library/` (imports), `src/testing/`.
- Backend, `api/openapi.yaml`, generated code: none. No operation or schema added or changed.
- Migration: none, server or copy.
- Prompt and fiche schemas: none; the eval set is not run.
- Docs (doc-keeper, in the groups that call for them): `docs/glossary.md` (« Explorer », « Nuage de tags »), `docs/spec-v1.md` (« Application mobile »: Explorer row, three tabs, management written online then synced), `docs/dev/conventions-app.md` (routes table; « Données »: first mutations, D6; `ui/ContextMenu`), `docs/dev/testing.md` (`FakeWrites`, the menu mock, alerts, the table above).

## Guarantees

- **RG-90**: the app sends no user id; every management route filters by the token's user on the server (category-management, tag-management, `TestCategoryWritesIsolateUsers`). Content types are shared (ADR-0022): a type rename, accept or merge holds for every user, a limit of V1 the contract states.
- **RG-12**: no path of this change reaches the AI; the routes queue nothing (contract; backend tests « Managing categories sends nothing to the AI »).
- **RG-81**: no AI call, no budget check needed.
- **Logs**: D6, tested by « Managing logs no name ».

## Risks / Trade-offs

- [The copy shows the old state until the sync after a write ends, and a second gesture on the merged source is possible meanwhile] → « Synchronisation… » shows on the line; a merge sent again answers the target or `404` (« … n'existe plus »); a gesture is blocked while a write waits (D6).
- [A creation whose answer was lost, created again, answers « existe déjà »] → the sync after the first attempt shows it in the tree; accepted.
- [The context menu is not tested in jest] → one list drives the menu and the accessibility actions; `ui/ContextMenu` has no logic; simulator and QA check it.
- [`Link` wraps the row: `href` `/library` is never followed, but a change of expo-router's press handling would navigate twice] → the scenario « A category opens the library on it… » would catch a second library; checked on the simulator.
- [`Alert.prompt` is iOS only] → the app is iOS only (ADR-0012).
- [Provisional palette] → one constant (D12); the swatch names may change with it.
- [The Fiche session also edits `src/app/_layout.tsx` and `features/classification/`] → distinct file names; the root layout is a one-line merge per route.
- [Counts of the confirmations come from the copy and may be stale] → they describe the copy the user sees; the server moves every live item.

Simulator check (iPhone 18 Pro, iOS 27, local backend with fictitious data, 2026-12-07): iOS shows the root menu's title (the AI's reason) above the actions of a proposed category and a proposed type; the rows keep their layout once the menu child gets a flat style (see « Changes after the review and the simulator »); a type merge (sheet, G3 confirmation, write, sync) and the edit sheet of a proposal (F2) and the creation sheet in dark (F1) match the mockups; with the server stopped, a gesture ends on « Pas de réseau » (H4); the row is not left greyed after the menu closes. Not checked on the simulator: the largest text sizes and the taken-name refusal (the simulator refuses typed text there); both are covered by jest and left to the grouped QA.

## Migration Plan

None: no data, no contract. Rollback is a revert of the app; nothing was written on the phone.

## Adversarial pass (2026-12-07)

| Objection | Class | Resolution |
| --- | --- | --- |
| `Link.Menu` renders nothing in jest: every scenario on a row would be untestable | blocking | D4: adapter mocked in route tests, gestures through accessibility actions, menu on the simulator |
| TanStack pauses a mutation when it thinks it is offline: a hidden queue | blocking | D6: `networkMode: 'always'`, no `scope` |
| A merge during a full sync: the sync's bound predates the merge, it does not bring it | to clarify | D6: the request after the write runs one more sync after the running one |
| Offline from the sync state is stale (no timer) | to clarify | D8: the request itself tells; the sync state is not read |
| Merge answer lost, then « Réessayer » rebuilt from a changed copy | to clarify | D8: the very same request is kept and sent |
| Category removed elsewhere, type accepted meanwhile, target merged meanwhile | to clarify | D7: `404` gone, `type-not-proposed` and `unknown-*` shown with `detail`, then a sync |
| AI name with a line break sent back, refused | to clarify | D10: shown as spaces, sent only when edited; only changed members leave |
| A sync during the edit resets what the user typed | to clarify | D10: snapshot at opening |
| Double press on « Fusionner » or « Créer » | minor | the native alert closes on the first press; D6: one write at a time, confirming buttons disabled |
| Menu opened on a row while a sync changes it | minor | the action keeps the row's id; a stale id answers `404` or a refusal, then a sync; checked on the simulator |
| Explorer before any copy | minor | `CopyGate` like the other tabs (app-shell deltas) |
| A tag carried by no item can still be a name taken | minor | it stays a merge target (D11) |
| `{}` refused by `PATCH` | minor | D10: « Enregistrer » disabled while nothing changed |

## Deviations found while implementing (groups 1 to 5, 2026-12-07)

| Where | Design said | Done | Why |
| --- | --- | --- | --- |
| D4, `ui/ContextMenu` | props `{ actions, title?, href, onPress, children }`; the row's `onPress` calls `preventDefault` then `openLibrary` | props `{ actions, title?, children }`; the row keeps its own `onPress` (`openLibrary`), the link's `onPress` only calls `event.preventDefault()`; without action, the child alone | `asChild` goes through Radix's `Slot` (`expo-router/build/ui/Slot.js`), which composes handlers: the child's first, then the link's (`@radix-ui/react-slot`, `mergeProps`); the link's own navigation then sees `defaultPrevented`. The row needs no knowledge of the menu, and the jest mock (the child alone) keeps the row's touch |
| D4, rows | `accessibilityRole` `button` | `role="button"` on the rows and tags | the link passes `role: 'link'` to its child (`useLinkToPathProps.js`), and React Native's `role` wins over `accessibilityRole`; a prop of the child wins over the slot's |
| D4 | the row maps its actions to `accessibilityActions` | `ui/menuAccessibility.ts` (pure) gives `accessibilityActions` and `onAccessibilityAction` from the same list | shared by Explorer's rows and tags; outside `ui/ContextMenu`, which route tests replace |
| D1, `features/explore/` | `ExploreScreen`, `CategoryTree`, `TypeList`, `TagCloud`, `useExplore`, `cloudSize.ts` | also `ExploreRow.tsx` (a row with its menu), `ExploreSection.tsx` (heading and grouped rows), `labels.ts` (counts, accessibility labels, menu title of a proposal) | one row component for categories and types; texts in one place |
| D5, D9 | `menus.ts` gives `{ key, title, icon, destructive? }`; `RowAction` adds `run` | `MenuEntry` always carries `destructive` and `disabled`; `categoryActions`, `typeActions`, `tagActions` take `pending` (all disabled while a write waits); `RowAction = MenuEntry & { run }`; Explorer maps `run` to the menu's `onPress` | the pending state is tested with the menus (task 5.1) |
| D7, `problems.ts` | `classify(response \| error, aborted)` | `outcomeOf(answer)` for an answer, `failureOutcome(error)` for a rejection (always `noAnswer`), `alertOf(outcome, subject)` for the texts; a taken tag or type name is the alert's title alone | the app aborts a write only by its 15 s bound; a `2xx` whose body is not JSON also rejects (openapi-fetch parses it): the write may have happened, the sync after it tells, so it is `noAnswer` too |
| D6, `WritePending` | « live region » | `AccessibilityInfo.announceForAccessibility` when the write starts; `pending` given by the screen | `accessibilityLiveRegion` is Android only |
| D11, `mergeTargets.ts` | written with the merge (group 8) | written in group 5, its table tests stay in 8.1 | `menus.ts` offers « Fusionner dans… » only when a target exists |
| D15, `FakeWrites` | answers `status` with a body or a problem | `json` (`ok`, `created`, `noContent`), `problem`, `text` (a body that is not JSON), `noAnswer`, `never`, `held`; an unscripted request answers `599` | the three body forms of design D7 |

## Deviations found while implementing (groups 6 to 9, 2026-12-07)

| Where | Design said | Done | Why |
| --- | --- | --- | --- |
| D1, `features/classification/` | the files of D1 | also `dialogs.ts` (React Native's alerts and prompt as promises: `tell`, `confirm`, `askName`, `askRetryMerge`), `names.ts` (`oneLine`, `lengthOf`), `routeParams.ts` (ids and type keys of the sheet routes), `OptionRow.tsx` and `FormSection.tsx` (rows and groups of the sheets); `reportOutcome` exported by `useClassificationActions.ts` for the sheets | the texts stay pure in `confirmations.ts`, `problems.ts`, `renamePrompt.ts`; the Alert calls are in one place |
| D10, `ui/HeaderButton` | « Créer » or « Enregistrer » disabled; « ‹ Modifier » back | `HeaderButton` gains `disabled` (muted, `accessibilityState`) and `back` (a fixed `chevron.left` before the label, named by the label alone) | VoiceOver reads « Modifier », not the chevron |
| D10, line breaks | the name field shows a stored name on one line | Explorer's rows, their accessibility labels, the confirmations and the merge sheet show category and type names on one line too (`oneLine`) | a row or an alert drawn over several lines; the stored name is never changed |
| D10, checks | name 1 to 50, description 200 at most | in edition, a member is checked only when it is sent: an untouched description of 250 characters written by the AI does not disable « Enregistrer » | scenario « A name with a line break is shown on one line and not sent untouched » |
| D10, Emplacement | one row « Catégorie racine » or « Sous … » (F2) | two rows, as F1: « Catégorie racine » (chosen at once) and « Sous une autre catégorie… », or « Sous {racine} » once chosen, which opens the picker; the picker says the RG-51 footnote at its top (F3); a category with subcategories shows « Catégorie racine » alone, disabled | « Nouvelle catégorie opens the creation sheet » asks for « Catégorie racine » selected |
| D12, swatches | a check mark tells the choice | a check mark on a small `surface` disc inside the swatch | the check keeps its contrast on every swatch, in both themes, without a colour outside the theme |
| D8, H5 | « Annuler », « Réessayer » | « Annuler » leaves the merge sheet open; a success or `gone` closes it; another refusal is said and the sheet stays | the user can choose another target |
| Texts | singular and empty counts of « Texts » | type, one item: « Son élément y passe. Sa fiche reste générique jusqu'à une réanalyse. »; G1 line: « Son élément y passe. », « Elle n'a aucun élément. », each followed by « La cible garde son nom, sa couleur et sa description. » | session texts, to validate at the grouped QA |
| D13 | the tag sent as typed | a tag or a type name is sent trimmed | the server trims both (contract); an unchanged name is compared trimmed |
| D15, `renderApp` | — | `typeSearch(text, 'sheet')` types in the search bar of the sheet above the tabs | the library's search bar is drawn too |
| D15, redirects | — | a merge or category link that is not valid is proven to land on `/explore` by its path only | as `/filter/unknown`: in jest, the native tab bar keeps Aujourd'hui after a redirect from a cold start (checked on the simulator, task 10) |

## Changes after the review and the simulator (2026-12-07)

| Where | Before | Now | Why |
| --- | --- | --- | --- |
| D4, children of `ui/ContextMenu` | the row's `style` as an array, its pressed look as a style function | one plain object (`StyleSheet.flatten`); the pressed look kept in a state set by `onPressIn` and `onPressOut`; the tag cloud draws each tag with its own `TagChip` | seen on the iPhone 18 Pro simulator: the link passes the row's props through a Radix `Slot`, which drops an array or a function, and the rows lost their layout. `renderApp` keeps the props of each child of the mocked menu; `menuChildStyles()` proves every row and tag of Explorer gives a plain object. `ExploreRow` and `TagChip` are the only children of `ContextMenu` |
| D10, snapshot of the sheet | taken at the first answer of the copy | taken at the first fresh read (`settled`) | a cached answer (kept 5 minutes) may predate the last sync: a category synced after a sheet was closed was said gone |
| D10, D11, closing a sheet | `router.back()` after the write | `useCloseSheet`: only while the sheet is still mounted and focused | closed meanwhile (« Annuler », swiped down), going back left the tab |
| D10, taken name | said under the field | also announced by `AccessibilityInfo.announceForAccessibility` | a live region is Android only |
| D11, merge sheet | targets from the first answer of the copy; any type key as source | targets once the copy was read fresh, then every answer followed, the list kept drawn while the copy is read again; a type that is not proposed is no source (said gone) | a stale list; a list taken down at each read (a flash, the search, the VoiceOver focus); RG-72 (only a proposed type is merged) |
| D11, `categoryMergeTargets` | a subcategory listed among the roots is a target of a root with subcategories | it is still a subcategory: left out, as in `placeChoices` | contract `category-too-deep` |
| D2, counts | « 0 éléments » | « 0 élément »: `ui/itemCount`, used by Explorer's labels and `ui/ChoiceRow` (filter sheets of the library, merge sheet) | French singular below two |
| D3, tags | 44 points high | 44 points high and wide, centred | accessibility target |
| Texts, French quotes | « … » with plain spaces, as the specs quote them | a non-breaking space (U+00A0) inside « … » in every text of this change (confirmations, taken name, menu title, « Placer « … » », merge sheet title); the tests compare with it | Web Interface Guidelines review: a quote never alone at the end or the start of a line |
| D10, errors under a field | shown under it | also announced by `AccessibilityInfo.announceForAccessibility` when they appear (a name too long, a description too long, a taken name), and given as the field's `accessibilityHint` | VoiceOver reads the error with its field |
| D10, sending | the header's indicator | « Envoi au serveur… » (`WritePending`) in the sheet too, and the header's indicator labelled so | as the merge sheet |
| D10, a category that stays a root | « Catégorie racine », disabled | disabled and chosen (check mark, read as selected) | it is the place it has |
| D11, merge sheet without target | an empty « Dans » group | « Aucun tag » (a search without result), « Aucune catégorie », « Aucun type » | the texts of the library's filter sheets |
| D2, help line | always below the content | only with at least one row (each row has gestures) | a copy without category, type nor carried tag has nothing to long-press |
| D3, D12, sizes | a tag's name as stored; swatch sizes written in `ColourSwatches` | a tag's name on one line too; `sizes.swatch` (30) and `sizes.swatchCheck` (20) in `tokens.json` | sizes from the theme |

## QA checklist (grouped QA, later)

On the iPhone, light and dark, after `make build-ios-sim` on the iPhone 18 Pro simulator first:

1. Three tabs, Explorer last; its large title, « Réglages ».
2. Tree, counts, « Proposée », « Proposé », empty category, tag cloud in three sizes; largest text size.
3. Touching a category, a type, a tag opens the library filtered, also with an item opened in the library tab.
4. Long press on each kind of row: lifted row, the AI's reason as the menu title, icons, « Supprimer » in red; no navigation after the menu closes; the row not left greyed after the menu closes.
5. VoiceOver: the actions rotor offers the same gestures; « Envoi au serveur… » is announced.
6. Create a root with a swatch, a subcategory with the root's colour; edit a proposal (banner), move it, recolour it; taken name under the field.
7. Merge a category (with subcategories), a proposed type, a tag (search); cancel one; delete an empty category.
8. Rename a tag with capitals and spaces: the cloud shows the name the server kept.
9. Tailscale off: « Pas de réseau »; a merge: « Serveur injoignable » then « Réessayer » once Tailscale is back.
10. The session texts of « Texts ».

## Open Questions

None blocking. The final palette comes with the backend change of track C (proposal); the swatch names follow it.

- To show Ghislain at the grouped QA (not in a mockup, not built): ask « Abandonner les modifications ? » when the category sheet is cancelled or swiped down with changes typed. Today the sheet closes and what was typed is lost.
