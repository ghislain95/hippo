# Design

## Context

See proposal.md, Why. Today:

- `app/src/features/classification/palette.ts` holds eight provisional swatches (`{ name, hex }`), read by `ColourSwatches` only (explore design D12).
- `app/src/ui/colour.ts` validates a category colour (`categoryColour(colour, fallback)`, `#RRGGBB` or the theme's accent) and tints a surface with it (`tint`, 12 % at most). Its callers: `ui/CategoryDot` (every dot: library card, item screen, filter sheet, Explorer tree, merge target sheet, review row), `features/library/ItemCard` (progress bar), `features/today/ResumeCard` (tinted card).
- The theme (`ui/theme/theme.ts`) carries `scheme: 'light' | 'dark'`; `useTheme()` follows iOS.
- Conventions: Interface (`docs/dev/conventions-app.md`) (colours only from the theme, the category colour excepted) and Couleurs de catégorie (`docs/dev/conventions-app.md`) (decorative, 12 % tint at most).

Touched: `app/src/ui/` and `app/src/features/{classification,library,today}/`. No Go package, no `api/openapi.yaml` operation or schema, no migration, no prompt or fiche schema. `user_id` filtering, the private-item guarantee and the AI budget are not on the paths touched (drawing only; the writes keep the body they send today).

## Goals / Non-Goals

**Goals:**

- One pure function decides the colour drawn for a category, for both themes, tested as a table.
- The swatches offer the nine light colours, drawn in the theme's shade, and send the light colour only.

**Non-Goals:**

- No new theme token: the palette is not shared with the share extension, which draws no category (ADR-0036 unchanged).
- No colour contrast for texts: a category colour stays decorative.

## Decisions

### D1. The palette lives in `ui/categoryPalette.ts`, not in `features/classification/`

`CategoryDot` and the other `ui/` callers need the pairs to draw a colour in the dark theme, and `ui/` imports no feature (only tests do). The palette therefore moves to `app/src/ui/categoryPalette.ts` (`CATEGORY_PALETTE`, nine `{ name, light, dark }` in the order of the starting roots of métier §6 (`docs/metier.md`)); `features/classification/palette.ts` is removed and `ColourSwatches` reads the `ui` module. The brief said « `palette.ts` devient ces 9 paires » ; moving it is the only change of place, for the layering.

Alternative: keep it in `features/classification/` and let `ui/colour.ts` import it — rejected, a `ui/` module would depend on a feature.

### D2. The French names of the swatches

VoiceOver reads a name per swatch (explore D12). The pairs are given by root, not by name, so the names follow the hue, reusing the provisional names where the hue is the same: Dev « Bleu », IA « Violet », Infra & DevOps « Bleu canard », Actu tech « Ardoise », Maison & quotidien « Ocre », Cuisine « Orange », Plantes « Vert », Jeux vidéo « Orchidée », Voyages & sorties « Corail ». The root's name is not used: a swatch is a colour the user may give to any category.

### D3. One function: `categoryColour(colour, scheme, fallback)`

`ui/colour.ts` keeps its single entry point and gains the scheme:

1. Not `#RRGGBB` → `fallback` (the theme's accent, already in the shade of the theme).
2. `light` → the colour unchanged (as today, the server's value).
3. `dark` and the colour, upper-cased, is a light colour of the palette → its dark pair.
4. `dark` otherwise → the colour lightened (D4).

The scheme is passed explicitly rather than the whole `Theme`, so the table test needs no theme object. The three callers pass `theme.scheme` and `theme.colors.accent`. `tint` is unchanged: `ResumeCard` tints the dark surface with the dark shade, and the existing test already proves that any colour tinted at 12 % keeps `textMuted`, `accent` and `text` at 4.5:1 or more.

Alternative: a hook `useCategoryColour` — rejected, a pure function is enough and the callers already hold the theme.

### D4. Lightening a colour outside the palette

In the dark theme a colour outside the palette (the server's default `#3A5BC7`, a provisional swatch stored since 7 December 2026, a colour from another client) is mixed with white by the smallest step of 5 % (0 %, 5 %, … 100 %) that reaches a WCAG contrast of 4.5:1 or more on the dark `surface` token (`#1C1C1E`); a colour already there is kept (0 %). Each channel is `c + (255 − c) × t`, rounded; the result is written `#RRGGBB` in upper case. White reaches 17.0:1, so the loop always ends. Computed on 7 December 2026: `#3A5BC7` → `#6B84D5` (25 %, 4.77:1), `#000000` → `#8C8C8C` (55 %).

The surface, not the background (`#000000`), is the reference: a dot drawn on the background gets more contrast than on the surface, never less. The threshold is 4.5:1 as the brief asks; the palette's dark colours sit near 7:1 by design, so an off-palette colour stays a little darker than a palette one, which is acceptable for a decorative mark.

Alternative: a fixed mix (say 30 %) — rejected, it over-lightens bright colours and under-lightens dark ones.

### D5. Swatches are drawn in the theme's shade

`ColourSwatches` draws each swatch with `categoryColour(swatch.light, scheme, …)` — the colour the category will show — and still sends `swatch.light`. The selection compares upper-cased values, so a colour stored in lower case by another client selects its swatch (the server stores upper case, the copy may hold either). The sheet also opens with the stored colour upper-cased (`fieldsOf`), so touching the swatch already selected changes nothing and « Enregistrer » stays disabled (found in review).

### D6. The default colour of the server

The backend change `category-palette` (track C) plans `#3F71D3` (Dev's blue) as the new default, to be confirmed in its design, merge date not fixed. Nothing here depends on it: before, `#3A5BC7` is drawn as today in light and lightened in dark; after, `#3F71D3` takes its pair. `docs/spec-v1.md` records the planned value in its open point, marked as planned by that change.

## Risks / Trade-offs

- [The server's default stays `#3A5BC7` until track C merges] → drawn lightened in the dark theme (D4); readable, slightly different from the Dev blue.
- [A colour chosen among the provisional swatches today keeps its old hue, and is not selected in the sheet] → acceptable (explore merged the same day, single user); the user picks a new swatch.
- [The names of the swatches are the agent's choice (D2)] → listed for Ghislain's grouped QA.

## Migration Plan

None: the app reads and writes the same values. Rollback is a revert of the app change.
