# Proposal

## Why

Every category of the app is drawn in the same provisional blue `#3A5BC7` (`store.DefaultCategoryColor`, change `read-api`; « Points ouverts » of `docs/spec-v1.md`): the starting categories have no colour, and the default was a placeholder until the category palette was chosen. Ghislain chose it on 7 December 2026 on a light and dark board: nine colours, one per starting root, with contrast measured. The app already draws the palette as light→dark pairs (change `app-category-palette`, PR #58); the server still has to give the starting roots their colour and replace the default.

## What Changes

Decided with Ghislain on 7 December 2026: palette option A (the server keeps one light colour per category, the app holds the pairs), Q2 A of the board (the hues of the board), default Q1 A, existing data Q2 A.

- **Starting roots get their palette colour**, as their own `color` (RG-59: their subcategories inherit it):
  Dev `#3F71D3` · IA `#895FC9` · Infra & DevOps `#088187` · Actu tech `#667789` · Maison & quotidien `#946F04` · Cuisine `#BC5805` · Plantes `#32851B` · Jeux vidéo `#AD52A7` · Voyages & sorties `#C64955`.
  - A new user's seeded tree carries them.
  - **Existing data** (Ghislain's database on the NAS): a migration gives its palette colour to each live root category that still has no colour of its own and still bears its starting name exactly. A root renamed, moved, deleted, merged or already coloured by the user is left as it is.
- **The default colour becomes `#3F71D3`** (the Dev blue of the palette, which has its dark pair in the app), for a category neither it nor its root has a colour: categories the user creates without colour and the AI's proposals.
- **Every category whose displayed colour changes advances its modification sequence** in the migration, one value per row, so that the app's local copy receives the new `display_color` at the next incremental sync (ADR-0035): the roots coloured, their subcategories without colour of their own, and every live category that fell back to the old default. The default is a constant: changing it advances nothing by itself, the migration does.
- No contract change: `display_color` already exists.

## Capabilities

### New Capabilities
None.

### Modified Capabilities
- `category-management`: the starting roots carry their palette colour; the default colour of a category without colour.
- `offline-sync`: the categories whose displayed colour changes with the palette are answered again by the next incremental sync.

## Impact

- **Story**: none of the backlog; decided by Ghislain on 2 December 2026 as a change of its own (« Points ouverts » of `docs/spec-v1.md`), board and decisions on 7 December 2026.
- **Rules**: RG-59, RG-90, RG-97. **ADR**: ADR-0018, ADR-0032, ADR-0035.
- **Business rules written in `docs/metier.md`**: none (RG-59 already sets inheritance and the `#RRGGBB` form; the palette itself is a design value, written in the spec).
- **AI cost**: none. The colour is never sent to the AI.
- **Private items**: none.
- **Persisted data**: migration `00014_category_palette.sql` (number checked against main at the time of the merge) writes `color` on matching starting roots, advances `sync_sequence` and the `change_seq` and `updated_at` of the affected categories. It writes no other column and deletes nothing. Decided with Ghislain (stop case « données réelles », 7 December 2026).
- **API contract**: none.
- **Prompt or fiche schemas**: none.
- **Code**: `internal/store` (starting tree, default constant, migration and its test), docs.
- **App**: none (the palette pairs and the swatches are already in `app/src/ui/categoryPalette.ts`).

User QA: yes — after the update on the NAS, the categories of the iPhone show their colours in light and dark (grouped QA session; the merge does not wait).

## Non-goals

- Giving a colour automatically to a root category the user or the AI creates later (it takes the default until the user recolours it).
- Exposing the palette through the API, or a dark colour in the contract (option C, not chosen).
- Recolouring a category the user already coloured or renamed.
