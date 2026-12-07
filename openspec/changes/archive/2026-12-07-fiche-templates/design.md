# Design

## Context

See `proposal.md` (Why, Decisions Q1 to Q3). The fiche screen and its foundation are the change `item-fiche` (archive `2026-12-07-item-fiche`, design D9 and D10): `FicheScreen` draws `FicheTemplate`, which asks `templateFor` (pure) for `{ kind, fiche }` and falls back to `FallbackTemplate` when no structural guard accepts the fiche. Shared pieces already exist in `app/src/features/fiche/templates/`: `SectionTitle`, `TextList`, `FicheText` (inline `**bold**` and `` `code` ``), `FicheSection`, the private `FicheLink` of `TechArticleTemplate`; and `features/fiche/CodeBlock.tsx` (verbatim, sideways scroll, « Copier » by `expo-clipboard`). Conventions: [conventions-app, « Fiches et templates »](../../../../docs/dev/conventions-app.md#fiches-et-templates). The French labels come from the Markdown export's table (archive `2026-12-07-markdown-export`, design « Labels and rendering », recorded in `docs/spec-v1.md#export-markdown`). The mockups H1 to J2 (`fiche-templates-mockups.html`, session notes; artifact « Hippo · Fiche, templates suivants (E5-04) ») are built on Ghislain's answers of 7 December 2026 and were validated by him the same day, texts included.

## Goals / Non-Goals

**Goals:**
- One template per remaining type of ADR-0011, each tested on its example, the fallback kept for unknown templates and unreadable fiches.
- Coloured code with no change to what is shown, selected or copied.
- The recipe's ticks and « Pas à pas » with no persisted state and the screen kept awake only in that mode.

**Non-Goals:**
- No change of server, contract, migration, prompt, schema or export; no new route.
- No colouring of inline `` `code` `` in a text: only code blocks.
- No language detection: the block's `language` decides, as the schema says (`_common.schema.json`, `codeBlock.language`).

## Decisions

### D1. Files (`app/src/features/fiche/`)

| File | Role |
| --- | --- |
| `templates/templateFor.ts` | five more guards (D2) and kinds |
| `templates/FicheTemplate.tsx` | draws the five kinds |
| `templates/TipTemplate.tsx`, `RecipeTemplate.tsx`, `PlaceTemplate.tsx`, `ResourceTemplate.tsx`, `NoteTemplate.tsx` | the templates (D3) |
| `templates/NumberedList.tsx` | numbered list of texts (tip, recipe steps); the circled number of `TutorialTemplate` moves here as `StepNumber`, reused by the tutorial |
| `templates/WarningList.tsx` | « Précautions » of a tip: each text in a warning-tinted box (H1) |
| `templates/Facts.tsx` | label/value rows (`place`, `resource`: `kv` of the mockups) and tiles (`recipe`: Portions, Préparation, Cuisson) |
| `templates/FicheLink.tsx` | the link of a fiche, moved out of `TechArticleTemplate` unchanged; reused by `place` (« Site ») and `resource` (« Lien ») |
| `templates/Ingredients.tsx` | the checklist, grouped (D4) |
| `templates/ingredientRuns.ts` | pure: the runs of ingredients and their headings (D4) |
| `templates/CookingMode.tsx` | « Pas à pas » (D5) |
| `templates/mapsUrl.ts` | pure: the Plans URL (D6) |
| `code/highlight.ts` | pure: code + language → lines of coloured pieces (D7) |
| `code/prismLanguages.ts` | the only importer of `prismjs`: core then the language components, in dependency order (D7) |
| `code/codeColours.ts` | the six colour roles, light and dark (D8) |
| `CodeBlock.tsx` | draws the pieces (D7) |
| `texts.ts` | the new labels (« Texts ») |

As implemented (groups 3 and 4): one exported component per file (`conventions-app.md`), so `StepNumber` has its own `templates/StepNumber.tsx`, imported by `NumberedList` and `TutorialTemplate`. Four small shared pieces were added: `LeadBox.tsx` (the TL;DR box, now used by `tech_article`, « Astuce » and « L'idée »), `Part.tsx` (a heading and its content), `BulletRow.tsx` (the bullet row of `TextList`, reused by the alternatives of a resource) and `StepNumber.tsx`. `FicheText` takes the `heading` size too (the step text of Pas à pas). `FicheLink` moved unchanged except for one thing: a link whose label is its URL (the resource's « Lien ») writes the URL once, selectable, instead of twice.

### D2. Guards (`templateFor`)

Same principle as D10 of `item-fiche`: a fiche is drawn by its template only when every required member of schema version 1 has the right JSON type, lists of the right shape; anything else falls back (RG-41).

- `tip`: `tip` string; `steps`, `materials`, `warnings` lists of strings.
- `recipe`: `servings` string or null; `prep_minutes`, `cook_minutes` number or null; `ingredients` a list of objects with `name` string, `quantity` string or null, `group` and `note` absent, null or string; `steps`, `tips` lists of strings.
- `place`: `name`, `place_kind`, `what_to_do`, `maps_query` strings; `city`, `address`, `best_time` string or null; `practical_info` list of strings; `website` null or a link (`label`, `url` strings).
- `resource`: `name`, `what_it_is` strings; `when_to_use`, `url`, `pricing` string or null; `use_cases` list of strings; `alternatives` list of objects with `name` string and `note` absent, null or string.
- `note`: `idea` string; `key_points`, `leads` lists of strings.

The guards do not check `minLength`, `minItems`, `minimum` nor URL patterns: the server validated the fiche against its schema (ADR-0006); an empty value is drawn as such (an empty list hides its heading). Alternative considered: a JSON-schema validator in the app (rejected: a dependency, and the server already validates). Types come from `components['schemas']` (`FicheTip`, `FicheRecipe`, `FichePlace`, `FicheResource`, `FicheNote`, generated from `api/openapi.yaml`).

As implemented (review): each of the eight guards, and each closed object inside a fiche (code block, section, link, version, tutorial step, ingredient, alternative), also refuses any member outside its schema version 1 set, as the schemas say (`additionalProperties: false`). A later schema version that adds a member therefore goes to the fallback, which shows it, instead of a template that would hide it (RG-41). `templateFor.test.ts` refuses one extra member per template and per closed object; every example and fixture still passes.

### D3. The templates

Order and labels of the export table; a null value or empty list is left out with its label (RG-42). Members whose schema type is `text` (`_common.schema.json`) go through `FicheText` (inline marks); other strings (names, quantities, `servings`, `place_kind`, `city`, `address`, `best_time`, `when_to_use`, `pricing`, an alternative's `note`) are plain `ThemedText`, shown as written. Values a reader may copy (address, URL) are `selectable`.

- **Tip** (H1): box « Astuce » (the TL;DR box style of `tech_article`) with `tip`; « Étapes » (`NumberedList`); « Matériel » (`TextList`); « Précautions » (`WarningList`).
- **Recipe** (H2, H3): tiles « Portions » `servings`, « Préparation » `N min`, « Cuisson » `N min` (non-breaking space; a null value without its tile; none → no row); « Ingrédients » (D4); header row « Étapes » with the « Pas à pas » button (D5), then `NumberedList`; « Conseils » (`TextList`).
- **Place** (I1): rows « Lieu », « Type de lieu », « Ville », « Adresse » (null rows left out); button « Ouvrir dans Plans » (D6); « À faire » (paragraph); « Infos pratiques » (`TextList`); « Meilleur moment » (paragraph); « Site » (`FicheLink`).
- **Resource** (I2): rows « Nom », « Lien » (`FicheLink` whose label is the URL), « Prix ou licence »; « C'est quoi »; « Cas d'usage » (`TextList`); « Quand l'utiliser »; « Alternatives »: each `name` in bold, then « : » and its `note` when not null (as the export).
- **Note** (I3): box « L'idée »; « Points clés »; « Pistes ». The text of a note item stays under « Texte de la note » by `FicheScreen` (unchanged).

As implemented: `maps_query` is not written as a text on the place's fiche: the button carries it, as the export's link does and as mockup I1 shows. The render test « A place fiche is shown whole » therefore checks every text but `maps_query`, which « Ouvrir dans Plans opens the search of the place » proves through the URL. An alternative's note follows its name after a non-breaking space and « : » (`alternativeNote`), so the colon never starts a line. A plain fact (row or tile) is one VoiceOver element, label then value; a row holding a link is not grouped, so the link stays reachable. At accessibility text sizes a row stacks its label above its value (`useAccessibilityTextSize`). Warnings are tinted 10 % (`tint`, under `MAX_TINT`) with a decorative warning symbol. The « Pas à pas » button is a pill tinted with the accent inside a touch area of `theme.sizes.target`; it is absent when the recipe has no step.

### D4. Ingredients and their ticks — decided by Ghislain (Q2 A)

- `ingredientRuns(ingredients)` (pure) returns `{ heading: string | null, items: { index, ingredient }[] }[]`: consecutive ingredients of the same non-blank `group` form a run headed by the group; once any ingredient has a non-blank group, a run without group is headed « Autres ingrédients »; without any group, one run without heading. Same rule as the export (`markdown-export` « Labels and rendering », `recipe.ingredients`), tested on the same cases.
- A row: quantity (semibold), name, note in parentheses (muted); quantity and note left out when null. The whole row is a `Pressable` with `accessibilityRole="checkbox"` and `accessibilityState={{ checked }}`, at least `theme.sizes.target` high; ticked: filled check, text struck through and muted (H2).
- The ticks are a `Set` of ingredient indexes in `RecipeTemplate`'s state, passed to `Ingredients` and to `CookingMode`. They live while the template is mounted (the fiche open, the app in the background included) and are lost when the fiche is left. Nothing is written to the copy, the queue or the server (RG-44: not an edit of the fiche).
- A new fiche (reanalysis while open) may change the list: the state is keyed by the ingredients' JSON (`useMemo`), ticks of another list are dropped. Alternative considered: keep ticks by name (rejected: two ingredients can share a name).
- As implemented (review): when the list's JSON changes, the ticks are reset while drawing (`setTicks` during render, as React advises), so the ticks of a list A do not come back after A → B → A. Tested by « Ticks are dropped when a sync brings other ingredients, and do not come back ». A `quantity` or `note` that is empty or blank is left out like null (no leading space, no « () »), and so is an alternative's empty or blank `note` (no « : »), as the export does (`isShown` in `texts.ts`). The tick circle uses `theme.sizes.swatch`, the size of `StepNumber`'s circle; its 1.5 ring width is a literal, as `StepNumber`'s is, because the theme has no token for line widths.

### D5. « Pas à pas » (`CookingMode`) — decided by Ghislain (Q3 A)

- A React Native `Modal` (`presentationStyle="fullScreen"`, `animationType="slide"`), child of `RecipeTemplate`, so the ticks are shared without a route nor a store. Alternative considered: a route `cook/[id]` (rejected: the ticks would need a store shared by two screens, against Q2 A's « memory of the open fiche »).
- Pages: « Ingrédients » (the same `Ingredients`, same ticks), then one per step, the step's text in `heading` size (28, scaled by Dynamic Type) inside a vertical `ScrollView`. Header: « Fermer » (left), the title « Ingrédients » or « Étape N sur M » (`accessibilityRole="header"`), dots of the pages (hidden from VoiceOver). Footer: « Précédente » (absent on the first page) and « Suivante », « Terminé » on the last step, which closes.
- Paging: a horizontal `ScrollView` with `pagingEnabled`, page width from `useWindowDimensions`; a swipe updates the page on `onMomentumScrollEnd`, the buttons call `scrollTo` and set the page. Rotation is not supported by the app (portrait), so the width is stable.
- **Screen awake** (as revised at the review): `activateKeepAwakeAsync(TAG)` when `visible` becomes true, `deactivateKeepAwake(TAG)` when it becomes false and on unmount, `TAG = 'hippo-cooking'`: iOS's `Modal` keeps its content mounted until its dismissal, so the pair follows `visible`, not the content's mount. Closing, « Terminé », leaving the fiche or an unmounted screen all release it. Source: `app/node_modules/expo-keep-awake/build/index.d.ts` (58.0.4): « Prevents the screen from sleeping until `deactivateKeepAwake` is called with the same `tag` value ». `useKeepAwake` is not used: the explicit pair lets the test prove the release. A rejected promise is ignored (the mode still works, the screen may sleep); nothing is logged.
- The fiche's reading (`useReadingPosition`) is untouched: the fiche stays mounted under the modal, its position unchanged.
- As implemented (review): on iOS, React Native's `Modal` keeps its content mounted after `visible` turns false, until the native `onDismiss` (`Libraries/Modal/Modal.js`, `isRendered`), which may never come; the jest mock unmounts it at once. So the keep-awake pair follows `visible` in `CookingMode` (an effect on `[visible]`: activate when it becomes true, deactivate when it turns false and on unmount), not the content's mount. Each opening starts a new content (`key` counted per opening, set while drawing), so it opens on « Ingrédients »; the page shown is clamped to the current number of steps (a reanalysis while open may bring fewer). `CookingMode.test.tsx` proves this under a Modal mock that, like iOS, keeps the content mounted whatever `visible` says.
- As implemented: only the page shown is read by VoiceOver (the other pages carry `accessibilityElementsHidden` and `importantForAccessibility="no-hide-descendants"`), which also lets the tests see the current page only. A step page shows « Étape N » above its text, as mockup H4 does. The swipe is clamped to the pages. The modal has no `testID` of its own; its content is `cooking-mode`, its pager `cooking-pages`.

### D6. « Ouvrir dans Plans »

`mapsUrl(query) = 'https://maps.apple.com/?q=' + encodeURIComponent(query)`, opened by `Linking.openURL`; on iOS an `https://maps.apple.com` URL opens Plans (Apple « Map Links », unverified on this iOS version: checked on the simulator). A rejected opening shows `templateTexts.linkFailed` (« Impossible d'ouvrir le lien. ») under the button, as `FicheLink`. The export uses Go's `url.QueryEscape` (spaces as `+`); `%20` is equally valid in a query and is what `encodeURIComponent` gives.

### D7. Colouring (`code/highlight.ts`, `code/prismLanguages.ts`, `CodeBlock.tsx`) — decided by Ghislain (Q1 A)

- `prismjs` 1.30.0 (MIT), `@types/prismjs` 1.26.6 (dev). `prismLanguages.ts` imports `prismjs` (its `prism.js` brings markup, css, clike, javascript; it sets `global.Prism`, which the components read: `prism.js:1217`), then in dependency order (`components.json`): c, cpp, csharp, java, kotlin, go, rust, swift, python, ruby, markup-templating, php, bash, powershell, sql, yaml, json, toml, ini, properties, docker, nginx, makefile, diff, typescript, jsx, tsx, graphql, hcl. No other file imports `prismjs` (`git grep -n "from 'prismjs" app/src`).
- `grammarFor(language)`: lowercased, trimmed, then the app's aliases (`golang`→go, `sh`/`shell`/`zsh`/`console`→bash, `yml`→yaml, `ts`→typescript, `js`→javascript, `py`→python, `kt`→kotlin, `rb`→ruby, `rs`→rust, `cs`/`c#`→csharp, `c++`→cpp, `dockerfile`→docker, `jsonc`/`json5`→json, `tf`/`terraform`→hcl, `html`/`xml`/`svg`→markup); `text`, `plaintext`, `txt`, empty or unknown → no grammar. Only the loaded languages are known (`KNOWN_LANGUAGES`: the list above plus `markup`, `css` and `javascript` of the core), never a key of `Prism.languages` that is no language (`extend`, `insertBefore`, `DFS`, `clike`, `markup-templating`, the empty `text`/`plain`), nor Prism's own aliases outside the app's table. `prismLanguages.ts` also re-exports the `Grammar` and `Token` types and `tokenize`, so `highlight.ts` imports nothing from `prismjs`. The order of its imports survives the build: Expo's Metro keeps `import` statements eager and in order (`experimentalImportSupport`, `inlineRequires: false`), checked on an `expo export` bundle on 7 December 2026; jest's Babel transform is eager too.
- `highlight(code, language)` (pure) → `Piece[][]` (lines of `{ text, role }`, `role` one of `keyword`, `string`, `comment`, `number`, `type`, `function`, or null): `Prism.tokenize(code, grammar)` (`index.d.ts`: `tokenize(text: string, grammar: Grammar): Array<string | Token>`; `Token.content` is a nested stream, `Token.alias` a string or list), flattened, the innermost token that maps to a role winning (its type first, then its aliases: a YAML key, type `key` alias `atrule`, is a function role), then split on `\n`. **Invariant**, tested on every example and on random strings: the concatenation of the pieces, lines joined by `\n`, is the code byte for byte. Without grammar: one plain piece per line. Empty pieces are dropped (an empty line is an empty list) and neighbours of one role are joined. If `tokenize` throws, or should the pieces ever differ from the code, the block is drawn plain: the invariant holds by construction, and the test on the examples also checks they are coloured.
- Role table (Prism type or alias → role): `keyword`, `atrule`, `important`, `rule`, `directive`, `selector` → keyword; `string`, `char`, `regex`, `attr-value`, `url`, `template-string`, `inserted` → string; `comment`, `prolog`, `doctype`, `cdata` → comment; `number`, `boolean`, `constant`, `symbol`, `entity`, `deleted` → number; `class-name`, `builtin`, `namespace`, `annotation`, `tag`, `decorator` → type; `function`, `property`, `attr-name`, `key`, `variable`, `parameter` → function; anything else → null (text colour).
- `CodeBlock` keeps its layout (D10 of `item-fiche`): one `ThemedText mono selectable` holding nested `Text` spans per piece with `color` from `codeColours` (D8), lines joined with `\n` inside the same text, so selection and copy work on the whole block and Dynamic Type applies. « Copier » still copies the stored `code` (never the pieces). `useMemo([code, language])`.
- Alternatives (Q1): highlight.js (HTML output to re-parse), Shiki (heavy, asynchronous), an in-house lexer (approximate, to maintain).

### D8. Colours (`code/codeColours.ts`)

Six roles × two schemes, in the theme's spirit, readable on `theme.colors.surface` (the block's background): light keyword `#9B2393`, string `#C41A16`, comment `#5D6C79`, number `#1C00CF`, type `#0B4F79`, function `#326D74`; dark keyword `#FF7AB2`, string `#FF8170`, comment `#7F8C98`, number `#D9C97C`, type `#5DD8FF`, function `#67B7A4`. A unit test checks each has a contrast ratio of at least 4.5:1 against its surface (`contrast` of `ui/colour.ts`). Keywords are semibold. Not in `tokens.json`, which is shared with the share extension for its colours only (same choice as `theme.fonts.mono`, `item-fiche` D10).

### D9. Tests

- Render tests in `templates/templates.test.tsx` on the app's routes (`openFiche`): one per scenario of the delta, each template on its example (`ficheLines` checks every string and number is in the screen's text), the null and empty variants built from the example.
- Pure tables: `templateFor` (accept each example, refuse a member of the wrong type for each template), `ingredientRuns` (no group, groups, blank group, groups then none), `mapsUrl`, `highlight` (invariant on every code of the examples and on generated strings, a role per language family, aliases, unknown and `text` plain), contrast of `codeColours`.
- `expo-keep-awake` mocked at its module in `src/testing/renderApp.tsx` (a native boundary, like `expo-clipboard`): `activateKeepAwakeAsync` and `deactivateKeepAwake` as resolved `jest.fn`, cleared before each test.
- `Linking.openURL` spied as in `FicheScreen.test.tsx`.
- Colours read by `styleOf` on the piece's `Text`.

| Not provable in jest | Checked by |
| --- | --- |
| The screen staying awake on the device; the modal's slide and swipe paging | simulator iPhone 18 Pro, then QA |
| « Ouvrir dans Plans » opening Plans on the place | simulator |
| Colours in light and dark, largest text size in Pas à pas | simulator, QA |
| `prismjs` loading under Hermes (globals) | simulator (`make build-ios-sim` not needed: no native module added; a dev build reload suffices) |

## Texts

From the mockups H1 to J2 and the export's labels: « Astuce », « Étapes », « Matériel », « Précautions »; « Portions », « Préparation », « Cuisson », « N min », « Ingrédients », « Autres ingrédients », « Conseils », « Pas à pas »; « Fermer », « Étape N sur M », « Précédente », « Suivante », « Terminé », « L'écran reste allumé »; « Lieu », « Type de lieu », « Ville », « Adresse », « Ouvrir dans Plans », « À faire », « Infos pratiques », « Meilleur moment », « Site »; « Nom », « Lien », « Prix ou licence », « C'est quoi », « Cas d'usage », « Quand l'utiliser », « Alternatives »; « L'idée », « Points clés », « Pistes ». **Session texts** (to show at the grouped QA): the accessibility label of « Pas à pas » « Suivre la recette pas à pas », the page title « Ingrédients » in Pas à pas, the failure under « Ouvrir dans Plans » (« Impossible d'ouvrir le lien. », reused).

## Paths touched

- App: `app/src/features/fiche/` (D1), `app/src/testing/renderApp.tsx` (mock), `app/package.json` and `package-lock.json` (`prismjs`, `@types/prismjs`, `expo-keep-awake` declared with `npx expo install expo-keep-awake`).
- `api/openapi.yaml`, generated code, `backend/`: none.
- Migration: none (server, copy, queue).
- Prompt and fiche schemas: none; no eval set run. The templates read schema version 1.
- Docs: `docs/spec-v1.md` (« Fiche »: the five templates, ticks, Pas à pas, Plans, colouring; « Librairies prévues »: prismjs and expo-keep-awake accepted on 7 December 2026), `docs/dev/conventions-app.md` (« Fiches et templates »: eight templates and the fallback, `code/` and `prismLanguages.ts` sole importer, colours outside `tokens.json`, the keep-awake pair only in `CookingMode`), `docs/dev/testing.md` (`expo-keep-awake` mocked at its module), `docs/glossary.md` (« Pas à pas »), `docs/backlog.md` (E5-04 done, at the archive), `app/CLAUDE.md` if its template rule names three templates.

## Guarantees

- **RG-90, RG-12, RG-81**: unchanged; no request is added (ticks and Pas à pas are local; Plans and links leave the app by iOS).
- **RG-41**: every member of each schema is drawn (render tests over all strings and numbers of each example); colouring never changes the code (invariant test).
- **Logs**: no `console` added (`git grep -n console app/src/features/fiche` empty, outside tests).
- **ADR-0027**: no personal content in the repository; examples are the fictitious ones of `docs/prompt/schemas/examples/`.

## Risks / Trade-offs

- [`prismjs` v1 is in maintenance; its regex grammars can be slow on pathological input (catastrophic backtracking)] → the fiche's code is bounded by the fiche size (RG-36); `highlight` is memoised per block; a grammar that throws falls back to plain (caught). A future v2 would be a new decision.
- [Bundle grows by the languages (~70 KB unminified)] → a fixed list; no lazy loading needed at this size.
- [Ticks lost if iOS kills the app in the background during a long cooking] → accepted (Q2 A).
- [Keep-awake not released if the app crashes] → iOS resets the idle timer when the app ends.
- [Apple Plans URL behaviour] → simulator check; fallback message if it does not open.
- [Contrast of `comment` in dark (#7F8C98 on #1C1C1E)] → the contrast test; adjusted if under 4.5:1.

## Simulator check (2026-12-07)

iPhone 18 Pro, iOS 27, the development build of `item-fiche` (no native module added: `expo-keep-awake` was already linked by `expo`), Metro on this branch, a local backend on a temporary database seeded with the fictitious examples (one item per template, a recipe with groups, a tech_article with go, java, bash and text blocks), task 5.1:

- J1, J2: `prismjs` loads under Hermes; properties, Go, Java and Bash coloured, `text` plain, light and dark; the code scrolls sideways; « Copier » unchanged.
- H1: the tip, « Astuce » box, numbered steps, « Matériel », « Précautions » tinted (dark checked).
- H2, H3: the recipe tiles, groups « Pâte », « Garniture », « Autres ingrédients »; ticking « farine » struck it through.
- H4: « Pas à pas » opened on « Ingrédients » with the same tick, then « Étape 1 sur 3 » to « Étape 3 sur 3 » by « Suivante » and by a swipe, « Terminé » on the last closed the mode; « L'écran reste allumé » shown. A tap during the swipe's momentum is taken by the scroll view (iOS behaviour), the next tap works.
- I1: the place rows, « Ouvrir dans Plans » opened Apple Plans (its own first-launch screens).
- I2, I3: the resource rows with the link, the alternatives; the note's « L'idée », « Points clés », « Pistes », then « Texte de la note » (dark checked).
- Not checked here, left to the grouped QA: the screen actually staying awake for minutes on a device (the simulator has no idle sleep), the largest text size, VoiceOver.

## Migration Plan

No data change. Ships with the next app build; `prismjs` is JavaScript and `expo-keep-awake` is already linked by `expo`, so the existing dev build runs it after a JavaScript reload. Rollback: revert the commit.

## Adversarial pass

Not run: the change adds no contract, migration, prompt change, mechanism shared by other features nor transverse choice (workflow, « Validation »). Its two choices with alternatives (D5 modal vs route, D7 library) are Ghislain's or local.
