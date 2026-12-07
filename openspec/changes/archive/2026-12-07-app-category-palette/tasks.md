# Tasks

No contract, migration, prompt or fiche schema change. Every scenario of the deltas has one jest test with its exact title. Before coding: `graphify check-update .`, read RG-59, ADR-0036, `docs/dev/conventions-app.md` « Interface » and « Couleurs de catégorie ».

## 1. Palette and colour function

- [x] 1.1 Tests first, see them fail: `ui/colour.test.ts` table of `categoryColour(colour, scheme, fallback)` (invalid → fallback in both schemes; light → unchanged; dark → each of the nine pairs, lower case included; dark outside the palette → `#3A5BC7` gives `#6B84D5`, `#000000` gives `#8C8C8C`; « A colour already readable in the dark theme is kept »); `ui/categoryPalette.test.ts` « Every pair is readable in its theme » plus nine unique names and colours as `#RRGGBB` upper case
- [x] 1.2 `ui/categoryPalette.ts` (`CATEGORY_PALETTE`, design D1, D2) and `categoryColour` with the scheme and the lightening (design D3, D4); remove `features/classification/palette.ts` and its test in `categoryChanges.test.ts`; verify the 1.1 tests pass

## 2. Callers

- [x] 2.1 Tests first, see them fail: app-shell « A palette colour keeps its light shade in the light theme », « A palette colour takes its dark pair in the dark theme », « A colour outside the palette is lightened in the dark theme » (library card dot, `ui/theme/appearance.test.tsx`)
- [x] 2.2 `ui/CategoryDot`, `features/library/ItemCard` (progress bar) and `features/today/ResumeCard` (tint) pass `theme.scheme`; verify the 2.1 tests and the existing library, today, explore and review tests pass
- [x] 2.3 Tests first, see them fail: classification-actions « Nine swatches, and the root's colour for a subcategory », « A swatch is sent as its light colour in the dark theme », « A colour stored in lower case selects its swatch », and « A root is created with its swatch » with `#32851B`; update `SWATCHES` and the swatch tests in `categoryForm.test.tsx`
- [x] 2.4 `ColourSwatches` reads `CATEGORY_PALETTE`, draws each swatch in the theme's shade, sends the light colour and compares upper-cased values (design D5); verify the 2.3 tests pass
- [x] 2.5 Docs: `docs/dev/conventions-app.md` (« Interface » exception and « Couleurs de catégorie »: the palette, its pairs, the dark rule), `docs/spec-v1.md` (open point « Couleur par défaut d'une catégorie », the provisional swatches sentence, « Thème » line), `docs/backlog.md` (E5-03 and E5-07 notes); verify `make check-docs`

## 3. Integration checks

- [x] 3.1 `make check` green
- [x] 3.2 Simulator (iPhone 18 Pro), light and dark: Explorer dots, a « Nouvelle catégorie » sheet with its nine swatches
- [x] 3.3 `code-reviewer` on the uncommitted diff, then `/web-design-guidelines` on the UI files touched; no 🛑 nor 🔴 open
- [x] 3.4 `/opsx:verify`
- [x] 3.5 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)
