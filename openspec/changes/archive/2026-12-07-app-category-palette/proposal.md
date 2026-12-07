# Proposal

## Why

The `explore` change shipped eight provisional swatches while the category palette was an open point. Ghislain chose the palette on 7 December 2026 (option A): the server keeps one light colour per category (`display_color`), and the app holds the light→dark pairs, so that a category's colour reads well in both themes. The app must now offer that palette and draw each category colour in the right shade for the theme.

## What Changes

- The eight provisional swatches become the nine swatches of the category palette, one per starting root, each a light→dark pair: Dev `#3F71D3`→`#7BA7F8`, IA `#895FC9`→`#B797EF`, Infra & DevOps `#088187`→`#0DB9C0`, Actu tech `#667789`→`#9AA8B8`, Maison & quotidien `#946F04`→`#CCA13A`, Cuisine `#BC5805`→`#EA915D`, Plantes `#32851B`→`#76B668`, Jeux vidéo `#AD52A7`→`#D98DD2`, Voyages & sorties `#C64955`→`#F1888D`. Only the light colour is ever sent to the server.
- Every category colour the app draws (dot, progress bar, tinted card) goes through one pure function: in the light theme, the colour as the server sends it; in the dark theme, the dark colour of its pair, or, for a colour outside the palette, the colour lightened until it reaches 4.5:1 on the dark surface.
- The palette is no longer provisional in the docs (`docs/dev/conventions-app.md`, `docs/spec-v1.md` open point « Couleur par défaut d'une catégorie », backlog E5-03 / E5-07 notes).

## Non-goals

- No backend or contract change: seeding the starting roots with these colours and replacing the default `#3A5BC7` belong to the backend change `category-palette` (track C). The app does not depend on it: a colour outside the palette, the current default included, is still drawn.
- No migration of colours already stored (the provisional swatches chosen since 7 December 2026 stay as they are, drawn as colours outside the palette).
- No colour used for a text: a category colour stays decorative, its path or name always written beside it.
- No forced theme (E5-08).

## Story, rules and ADRs

- Story: E5-03 (« Couleur d'accent par catégorie »), finishing the colour choice of E5-07 (`explore`).
- RG-59 (a subcategory inherits its root's colour; a colour is `#RRGGBB`): unchanged, the app keeps sending `#RRGGBB` or `null`.
- ADR-0036 (theme tokens shared with the extension): unchanged, the palette is not a theme token (the extension draws no category).

## Impact

- AI cost: none. Private items: none. Persisted data: none (the server stores what the user picks, as today). API contract: none. Prompt or fiche schemas: none.
- Code: `app/src/ui/` (palette and colour function, `CategoryDot`), `features/classification/` (swatches), `features/library/ItemCard`, `features/today/ResumeCard`.
- Docs: `docs/dev/conventions-app.md`, `docs/spec-v1.md`, `docs/backlog.md`.
- Coordination: the backend change `category-palette` plans `#3F71D3` (the Dev blue) as the new default, merge date not fixed; nothing here waits on it.

User QA: yes (deferred to the grouped QA session; merge on green CI and clean review).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `classification-actions`: colours are chosen among the nine swatches of the category palette instead of eight provisional ones.
- `app-shell`: a category colour is drawn in the shade of the theme (dark pair, or lightened outside the palette).
