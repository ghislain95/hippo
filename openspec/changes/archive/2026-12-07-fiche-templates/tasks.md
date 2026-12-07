# Tasks

## 1. Dependencies and framing commit

- [x] 1.1 Branch `feat/fiche-templates` from up-to-date `main`; commit `docs(fiche-templates): frame the remaining fiche templates and code colouring` with the change's artifacts; `openspec validate fiche-templates --strict` passes
- [x] 1.2 `cd app && npx expo install expo-keep-awake` and `npm install prismjs@1.30.0` and `npm install -D @types/prismjs@1.26.6`; `app/package.json` lists the three, `npm ci` and `npx tsc --noEmit` pass
- [x] 1.3 Mock `expo-keep-awake` at its module in `src/testing/renderApp.tsx` (`activateKeepAwakeAsync`, `deactivateKeepAwake` resolved `jest.fn`, cleared in the reset); existing suites pass; `docs/dev/testing.md` names the mock beside `expo-clipboard`

## 2. Code colouring

- [x] 2.1 Write failing tests for `highlight` (invariant on every example code and on generated strings, roles for go, java, yaml, bash, sql, json, typescript, properties, aliases, `text` and unknown plain) and the contrast test of `codeColours` (≥ 4.5:1 on the surface, light and dark)
- [x] 2.2 Add `code/prismLanguages.ts`, `code/highlight.ts`, `code/codeColours.ts` (design D7, D8); the tests of 2.1 pass
- [x] 2.3 Write failing screen tests « A Go block is coloured and unchanged », « A block in an unknown language is plain », « Copier copies the exact code of a coloured block », « The colours follow the theme »; then draw the pieces in `CodeBlock.tsx`; they pass with the existing code-block tests

## 3. Shared pieces and guards

- [x] 3.1 Move `FicheLink` out of `TechArticleTemplate` into `templates/FicheLink.tsx`, and the step number of `TutorialTemplate` into `templates/NumberedList.tsx` (`StepNumber`); existing template and fiche tests pass unchanged
- [x] 3.2 Add `NumberedList`, `WarningList`, `Facts` (rows and tiles) and the new labels in `texts.ts`
- [x] 3.3 Extend `templateFor` with the five guards (design D2) and its table test (each example accepted, a wrong member type refused per template); `FicheTemplate` draws each new kind by the fallback until its template lands in group 4, so the screen stays whole at every step

## 4. Templates

- [x] 4.1 Tip: tests « A tip fiche is shown whole », « A tip in one sentence has only its tip » fail, then `TipTemplate`; they pass
- [x] 4.2 Recipe: tests « A recipe fiche is shown whole », « Unknown times are left out », « Grouped ingredients are under their group », « A recipe without group has no sub-heading » and the `ingredientRuns` table fail, then `ingredientRuns.ts`, `Ingredients.tsx`, `RecipeTemplate`; they pass
- [x] 4.3 Ticks: tests « Pressing an ingredient ticks and unticks it » (no request recorded), « Ticks are forgotten when the fiche is left » fail, then the ticks (design D4); they pass
- [x] 4.4 Pas à pas: tests « Pas à pas walks through the ingredients then each step », « Ticks are shared between the fiche and Pas à pas », « Précédente goes back a page », « Opening Pas à pas keeps the screen awake until it closes », « The fiche of a recipe does not keep the screen awake » fail, then `CookingMode` (design D5); they pass
- [x] 4.5 Place: tests « A place fiche is shown whole », « A place with an address and a website shows both », « Ouvrir dans Plans opens the search of the place », « A failed opening is said » and the `mapsUrl` test fail, then `mapsUrl.ts`, `PlaceTemplate`; they pass
- [x] 4.6 Resource: tests « A resource fiche is shown whole », « A resource without link nor alternatives hides their labels », « The link of a resource opens outside the app » fail, then `ResourceTemplate`; they pass
- [x] 4.7 Note: tests « A note fiche is shown whole », « A note in one idea has only its idea » fail, then `NoteTemplate`; they pass
- [x] 4.8 Fallback: replace the recipe scenario by « A fiche of a template the app does not know is shown by the fallback » and « A recipe the app cannot read is shown by the fallback »; keep « A fiche the app cannot read is shown by the fallback »; they pass; `FallbackTemplate`'s comment updated
- [x] 4.9 Docs: `docs/spec-v1.md` (« Fiche »: templates, ticks, Pas à pas, Plans, colouring, fallback; « Librairies prévues »), `docs/dev/conventions-app.md` (« Fiches et templates »), `docs/glossary.md` (« Pas à pas »), `app/CLAUDE.md` if needed; `make check-docs` (or the doc link check of `make check`) passes

## 5. Simulator check

- [x] 5.1 On the iPhone 18 Pro simulator with a local fictitious API (one item per template, one recipe with groups, code in go, java, yaml, bash, text): each template matches its mockup (H1 to J2), light and dark; Pas à pas pages and swipe, screen kept awake while open; « Ouvrir dans Plans » opens Plans; prismjs loads under Hermes; findings recorded in `design.md` (« Simulator check »)

## 6. Integration checks

- [x] 6.1 `make check` green
- [x] 6.2 `code-reviewer` on the uncommitted diff, then `/web-design-guidelines` on the new template files; no 🛑 nor 🔴 left
- [x] 6.3 `/opsx:verify fiche-templates` passes
- [x] 6.4 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)
