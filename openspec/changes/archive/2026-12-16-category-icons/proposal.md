# Proposal

Backlog story: **E9-02 — An icon for each category**. Second of the four changes of epic E9, after `category-levels` (on which this branch starts).

Rules: RG-11, RG-12, RG-50, RG-51, RG-52, RG-53, RG-56, RG-59, RG-72, RG-74, RG-90, RG-97, **RG-130 (new: the icon of a category)**, `docs/metier.md` § 6 (starting categories) · ADRs: ADR-0009, ADR-0017, ADR-0018, ADR-0022, ADR-0032, ADR-0035, ADR-0042.

## Why

Ghislain wants an icon beside each category and subcategory, to recognise them at a glance. Today only a coloured dot tells them apart, and every subcategory repeats the dot of its parent.

## What Changes

- **Decisions taken with Ghislain (2026-12-16)**:
  1. Hippo sets the icons of the starting categories at the update; the user changes any of them, picking from a list. **The AI never chooses an icon.**
  2. A category without an icon of its own takes the one of the nearest category above that has one; without any, a folder. A category proposed by the AI is in that case.
  3. The tree he was shown, with the name and icon of each category, is the new starting tree (below).
- **RG-130 (new)** writes these decisions down.
- **An icon is a key of a closed list** owned by the contract, not the name of an SF Symbol: the app maps each key to its symbol, so that the contract does not depend on iOS. The list holds the icons of the starting tree and a few dozen common ones.
- **Contract**: `icon` (own, nullable) and `display_icon` (never null, `folder` when nothing above has one) on a category, `icon` accepted when creating and editing, as `color` and `display_color` already work. The keys are an enum of the contract, `CategoryIcon`, which only ever grows.
- **Database**: one migration adds the column and gives their icon to the starting categories still bearing their starting name, wherever the user moved them. It renames nothing and moves nothing.
- **The starting tree of a new user** becomes: Tech (Dev, IA, Infra & DevOps, Actus, with their present subcategories as a third level), Cuisine, Jeux vidéo, Maison & quotidien, Plantes, Voyages & sorties. « Actu tech » becomes « Actus ». Tech takes the blue of Dev, which inherits it. An existing user's tree is untouched.
- **The eval set and most backend tests keep the former tree**, the one of the only user in production, frozen beside the new one (design D5): the paid requests stay the same to the byte.
- **The app** shows the icon, in the colour of the category, where it shows the dot today: Explorer, the category step of « Corriger », the filter, the merge sheet, the cards, the fiche, the review and « Échecs » in Réglages. « Emplacement » shows no dot today and gets no icon. The category sheet gets a picker of icons, each with a spoken name.

| Category | SF Symbol shown to Ghislain (keys: design D1) |
| --- | --- |
| Tech | `desktopcomputer` |
| Dev | `chevron.left.forwardslash.chevron.right` |
| Java & Spring · Bases de données · Front & mobile · Architecture & pratiques | `cup.and.saucer` · `cylinder.split.1x2` · `iphone` · `square.stack.3d.up` |
| IA | `sparkles` |
| Outils & agents · Modèles · Usages au quotidien | `wand.and.stars` · `brain` · `person.crop.circle` |
| Infra & DevOps | `server.rack` |
| Conteneurs & orchestration · CI/CD · Cloud · Auto-hébergement | `shippingbox` · `arrow.triangle.2.circlepath` · `cloud` · `externaldrive` |
| Actus | `newspaper` |
| Cuisine · Jeux vidéo · Plantes | `fork.knife` · `gamecontroller` · `leaf` |
| Maison & quotidien | `house` |
| Ménage · Bricolage · Astuces pratiques | `bubbles.and.sparkles` · `hammer` · `lightbulb` |
| Voyages & sorties · Lille | `airplane` · `mappin.and.ellipse` |

## Non-goals

- Icons for content types and tags, image or emoji icons, a search among the icons.
- Anything sent to or received from the AI about icons. The référentiel does not carry them.
- Reorganising an existing tree, or giving an icon to a category the user created or renamed.
- The new Bibliothèque, « Organiser » and the order of the categories: `library-shelves`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `category-management`: the icon of a category, read, written, inherited, kept by a merge, cleared on a tombstone; the starting icons; the palette on the new tree.
- `classification`: the new starting tree; the référentiel without icons.
- `offline-sync`, `offline-cache`: the displayed icon in the sync and in the copy.
- `classification-actions`: the icon picker of the category sheet.
- `app-shell`: how a category is shown, the same on every screen. `explore`, `review-screen` and `settings-screen` name no dot and need no delta.
- `library`, `item-fiche`: the icon in place of the dot their requirements name.

## Impact

- **AI cost**: none.
- **Private items**: none involved.
- **Persisted data**: one migration: a nullable column and the icons of untouched starting categories, with their `change_seq`, as `00014_category_palette.sql` did. Nothing else is written.
- **API contract**: two members added to a category, one to its creation and its edit.
- **Prompt, fiche schemas**: none. The eval tool seeds its database with the starting tree of production, not with fixtures of its own: changing that tree would change its requests and fail its expected paths. It is therefore given the former tree, frozen (design D5). No paid run. For a new user only, the référentiel holds the new tree, with a description for « Tech ».
- **Dependencies**: none. `ui/Icon` already draws SF Symbols with `expo-symbols`.
- **Rollout**: an older app ignores the new members and keeps its dots; a newer app on an older server finds no icon and shows the folder, and choosing one is refused (`400`) until the nightly update. An app that meets a key it does not know shows the folder.
- **Known consequence, already accepted** (RG-55, E9-04): in the new tree, Dev, IA and Infra & DevOps are subcategories, so a category the AI proposes for one of them is created under Tech until `proposal-depth`.
- **Parallel work**: the watch session takes migration numbers: ours is checked just before merging, with no deferred merge while another open pull request carries a migration.
- **Docs**: `metier.md`, `glossary.md`, `spec-v1.md`, `backlog.md`, `conventions-app.md`.

User QA: no checklist (daily use, agreed on 2026-12-08); the simulator check on iPhone 18 Pro is done by the agent.
