# Design

## Context

A category already has a colour of its own (`color`) and one to display (`display_color`), inherited from the nearest category above by `store/category_tree.go` on the server and `features/offline/categoryTree.ts` in the app. An icon follows the same path. See `proposal.md` for the decisions taken with Ghislain and RG-130 for the rule.

What was measured on a scratch copy of the branch, on 2026-12-16, nothing of it committed:

- With the new starting tree alone, about fifty backend subtests fail, among them seven of the twelve committed eval cases: the eval tool seeds its database with the **production** starting tree (`internal/promptev/run.go:281`), not with fixtures of its own.
- With the former tree frozen and given to the eval tool and to three test helpers (D5), the eval package passes unchanged, the référentiel of that tree keeps its recorded bytes (`twoLevelBlock`), and five subtests about a new user are left to change, plus one helper that opens an existing database.
- The contract of D1 lints and generates (`CategoryIcon.Valid()`, `nullable.Nullable[CategoryIcon]`), and the backend builds.

## Goals / Non-Goals

**Goals:** recognise a category at a glance, everywhere the dot is today; not one byte more nor less sent to the AI for an existing user or an eval run.

**Non-Goals:** those of the proposal.

## Vocabulary

- **icon** (« icône ») and **displayed icon** (« icône affichée »): added to the glossary with this design.
- **former tree**: the 24 starting categories of before 16 December 2026, on two levels, nine roots. It is the tree of every existing user, Ghislain included.

## What is touched

- **Contract** `api/openapi.yaml`, version 0.10.0: schema `CategoryIcon` added; `Category` gains `icon` and `display_icon`, both required; `CategoryCreate` and `CategoryPatch` gain `icon`. Descriptions of `listCategories`, `createCategory`, `updateCategory` (icon beside colour, acceptance, what is written below), `mergeCategory` (the target keeps its icon). No operation and no problem type is added.
- **Migration**: yes, one new file, `00016_category_icons.sql` (number checked again just before merging). No existing file changes.
- **Backend**: `internal/store` (`categories.go`, `category_tree.go`, `category_edit.go`, `category_merge.go`, `sync.go`, `users.go`), `internal/classification`, `internal/httpapi` (`categories.go`, `sync.go`), `internal/promptev` (`run.go`, its seeding only).
- **App**: `ui/` (`categoryIcons.ts`, `CategoryIcon.tsx`, `CategoryDot.tsx` removed), `features/offline`, `features/classification`, `features/explore`, `features/library`, `features/fiche`, `features/review`, `features/settings`.
- **Prompt, envelope, fiche schemas: none.** `docs/prompt/eval-set.md` says which tree its expected paths belong to.

**Guarantees on these paths.** `user_id`: `icon` is read and written by the queries that already filter by it, and every join of the migration ties the user. Private items: no item is read nor written; `analysis/referentiel.go` reads `store.Category`, which gets no icon field, and a scenario compares the référentiel before and after a choice. Budget: no call is added. Logs: `classification` goes on logging member names only, never a key.

## Decisions

### D1 — Neutral keys, an enum of the contract that only grows

`CategoryIcon` is an enum of 83 keys in `snake_case`: the 25 of the starting tree, the folder and 57 common ones. A key names what is drawn, never an SF Symbol nor a category.

| Theme | Key, French name read by VoiceOver, SF Symbol |
| --- | --- |
| Default | `folder` Dossier `folder` |
| Home | `house` Maison `house` · `sofa` Canapé `sofa` · `washing_machine` Lave-linge `washer` · `key` Clé `key` · `bubbles` Bulles `bubbles.and.sparkles` |
| Food | `cutlery` Couverts `fork.knife` · `cup` Tasse `cup.and.saucer` · `carrot` Carotte `carrot` · `wine_glass` Verre à pied `wineglass` |
| Health, sport | `heart` Cœur `heart` · `medical_kit` Trousse de soins `cross.case` · `pills` Médicaments `pills` · `running` Course à pied `figure.run` · `dumbbell` Haltère `dumbbell` · `ball` Ballon `soccerball` · `bicycle` Vélo `bicycle` · `trophy` Trophée `trophy` |
| Money, work | `credit_card` Carte bancaire `creditcard` · `banknote` Billet de banque `banknote` · `chart` Courbe `chart.line.uptrend.xyaxis` · `briefcase` Mallette `briefcase` · `building` Immeuble `building.2` · `newspaper` Journal `newspaper` |
| People | `person` Personne `person.crop.circle` · `people` Deux personnes `person.2` · `family` Famille `figure.2.and.child.holdinghands` · `gift` Cadeau `gift` |
| Culture | `theatre_masks` Masques de théâtre `theatermasks` · `paint_palette` Palette de peintre `paintpalette` · `music_note` Note de musique `music.note` · `headphones` Casque audio `headphones` · `film` Pellicule `film` · `television` Télévision `tv` · `book` Livre `book` · `books` Rangée de livres `books.vertical` · `camera` Appareil photo `camera` · `photo` Photo `photo` |
| Nature, animals | `leaf` Feuille `leaf` · `tree` Arbre `tree` · `mountain` Montagne `mountain.2` · `sun` Soleil `sun.max` · `water_drop` Goutte d'eau `drop` · `paw` Patte `pawprint` · `bird` Oiseau `bird` |
| Travel, transport | `airplane` Avion `airplane` · `map` Carte `map` · `map_pin` Repère de carte `mappin.and.ellipse` · `suitcase` Valise `suitcase` · `tent` Tente `tent` · `globe` Globe `globe` · `car` Voiture `car` · `train` Train `tram` · `boat` Bateau `ferry` |
| Shopping | `cart` Chariot `cart` · `clothes` Vêtement `tshirt` |
| School, science | `graduation_cap` Coiffe de diplômé `graduationcap` · `pencil` Crayon `pencil` · `atom` Atome `atom` · `test_tube` Éprouvette `testtube.2` |
| Tech | `computer` Ordinateur `desktopcomputer` · `code` Code `chevron.left.forwardslash.chevron.right` · `smartphone` Téléphone `iphone` · `database` Base de données `cylinder.split.1x2` · `server` Serveur `server.rack` · `cloud` Nuage `cloud` · `hard_drive` Disque dur `externaldrive` · `package` Colis `shippingbox` · `cycle` Flèches en boucle `arrow.triangle.2.circlepath` · `layers` Couches `square.stack.3d.up` · `sparkles` Étincelles `sparkles` · `magic_wand` Baguette magique `wand.and.stars` · `brain` Cerveau `brain` · `game_controller` Manette de jeu `gamecontroller` |
| Tools, security | `hammer` Marteau `hammer` · `tools` Outils `wrench.and.screwdriver` · `gear` Engrenage `gearshape` · `scissors` Ciseaux `scissors` · `lock` Cadenas `lock` · `shield` Bouclier `shield` |
| Ideas | `light_bulb` Ampoule `lightbulb` · `star` Étoile `star` · `puzzle` Pièce de puzzle `puzzlepiece` |

This order is that of the enum and of the picker.

**Every symbol exists on the app's minimum iOS.** That minimum is 16.4, the default of the Expo template, which `app.config.ts` does not change (`platform :ios` of `ios/Podfile` in `app/node_modules/expo/template.tgz`; `app/node_modules/expo-symbols/ios/ExpoSymbols.podspec:14`). The latest of the 83 came with iOS 16.1 (`tree`, `mountain.2`), by Apple's table (`name_availability.plist` of `CoreGlyphs.bundle`, read on macOS 27.2). `dog`, `cat` and `flask` need iOS 17 and are left out: an unknown name draws nothing (`expo-symbols/ios/SymbolView.swift`, `reloadSymbolIOS`).

**The compiler keeps it so.** `app/src/sf-symbols.d.ts` narrows the type of symbol names to those of iOS 16.4, by the interface `sf-symbols-typescript` 2.2.0 offers for it (`dist/index.d.ts:1-6`, « SF Symbols 4.2 » is iOS 16.4, line 5206):

```ts
declare module 'sf-symbols-typescript' {
  interface Overrides { SFSymbolsVersion: '4.2' }
}
```

Tried on the scratch copy: the whole app compiles, and `dog`, `cat`, `flask` are refused. The file declares a type and imports no code: the rule on transitive packages holds.

**Two versions that do not know the same keys:**

| Case | What happens |
| --- | --- |
| The app receives a key it does not know | It draws the folder, for the category and those that inherit it. The copy keeps the key: the next version of the app draws it. The sheet selects nothing and sends nothing unless the user chooses. |
| The server receives a key it does not know | `400 about:blank`, nothing written, like a malformed colour. The NAS updates itself every night and the app is installed by hand, so the server is ahead in practice. |
| A server older than the icons | It refuses the member `icon`. The sheet sends only what changed, so every other edit works. |

So a key is never removed, renamed nor given another meaning, and the description of the schema says so. An enum rather than a pattern: the app's map is then exhaustive at compile time (a key added to the contract without a symbol and a name fails `tsc`), and the server's check is generated.

*Rejected*: a pattern with a list in Go and another in TypeScript (three lists to keep equal); the SF Symbol name in the contract (the proposal).

`iphone` may only depict an iPhone (Apple's restriction, `symbol_restrictions.strings`). It was shown to Ghislain, and the app is not distributed.

### D2 — The server checks the key with the generated `Valid()`

The generated decoder does not check an enum. `httpapi` refuses an `icon` for which `CategoryIcon.Valid()` is false, with `invalidCategoryRequest`, before calling `classification`: the same `400`, before the `404`, as every form. It is the one form not held by `internal/classification`, because the list belongs to the contract; `conventions-backend.md` says so. `classification.Creation.Icon` and `Edit.Icon` then carry a plain string, and `members()` gains `icon` between `color` and `status`.

The store writes keys too (D4, D5). A test of `httpapi` checks that every key of both trees and of the migration is `Valid()`.

### D3 — Inheritance and writes, beside the colour

- `ALTER TABLE categories ADD COLUMN icon TEXT`, nullable, **without a `CHECK`** on the list: it would be a second copy of the enum, needing a migration for each key added. The server checks before it writes (D2).
- `categoryRow` gains `icon`, so that `next == current` goes on deciding whether an edit writes. `categoryTree` answers both members by one walk:

```go
func (t categoryTree) inherited(id int64, own func(categoryRow) sql.Null[string]) *string
func (t categoryTree) inheritedColor(id int64) *string
func (t categoryTree) inheritedIcon(id int64) *string
func (t categoryTree) display(id int64) categoryDisplay // {color, icon string}, comparable
```

- `SyncCategory` gains `Icon`, `InheritedIcon` and `DisplayIcon()`, with `DefaultCategoryIcon = "folder"`. As for the default colour, changing this constant needs a migration that advances the categories that fall back to it.
- `writeChangedColors` becomes `writeChangedDisplays`: a category below a written one gets a new `change_seq` when its `categoryDisplay` differs, so one value even when both members change. Its callers (edit, merge) keep their place and order.
- `planCategory` applies `icon` without touching the status (RG-72). `writeCategoryTombstone` clears it. A merge never writes it on the target. `resolveProposedCategory` is unchanged: no icon.

### D4 — Migration `00016_category_icons.sql`

Modelled on `00014_category_palette.sql`, whose header it follows (database-wide, each join ties the user, the exception to `nextChangeSeq`):

1. The column.
2. A temporary table of the 24 former names with their key, « Actu tech » with `newspaper`. Neither « Tech » nor « Actus »: no existing user was seeded with them.
3. `icon` set on each live, active category whose name is one of them, exactly, and whose `created_at` is its user's `categories_seeded_at`.
4. The categories that now display an icon: those, then every live category below, by a recursive expression with `UNION` and no depth column, which ends on a loop (D1 of `category-levels`; run on SQLite 3.54 with a loop, a moved branch and a homonym). `ROW_NUMBER() OVER (ORDER BY id)` gives each its offset.
5. `change_seq` and `updated_at` of these, then `sync_sequence`, as `00014`.

**Differences with the palette.** It asks neither for a root nor for a place: Ghislain is filing Dev, IA, Infra & DevOps and Actu tech under Tech. The changed set is read after the icons are set, since nothing displayed one before.

**Two categories of the same starting name.** The 24 names are distinct, so a name alone designates one starting category. A « Cloud » the user created under Dev has another `created_at`, and gets nothing. The one case the guard cannot see is a starting category the user renamed to another starting name (« Plantes » renamed « Cuisine » once the first was deleted): it gets the icon of the name it bears. That is the right drawing, and one gesture changes it.

**What an existing user sees.** A « Tech » created by hand shows the folder until an icon is chosen. A starting category renamed (« Actu tech » to « Actus ») too.

`latestVersion` of the migration tests becomes 16. The scenarios of `00014` that count the sequence or list what it alone changes now stop at version 14 (`storetest.CreateAtVersion`), because `00016` advances some of the same rows again. `TestCategoryKeysBackfill` counts 24 more values.

### D5 — The new starting tree, and the former one frozen

```go
// StartingCategory is a category of a starting tree; an empty member is NULL.
type StartingCategory struct {
	Name, Description, Color, Icon string
	Children                       []StartingCategory
}

var startingTree []StartingCategory         // metier.md §6: what a new user gets
var FormerStartingTree []StartingCategory   // before 16 December 2026: never given to a new user

func (s *Store) CreateUserWithTree(ctx context.Context, name, tokenHash string, tree []StartingCategory) (string, error)
```

`seedCategories` walks any depth, parents first, siblings in order: the ids read as the table. `EnsureSingleUser` and `CreateUser` keep their signature and give `startingTree`.

`FormerStartingTree` is the palette and names of before, without icons. It serves:

- **The eval tool**: `promptev/run.go` creates its user with it. Same ids 1 to 24, same order, same paths, same descriptions: the requests keep their bytes, hence their cost, and past reports stay comparable. `expected.json` files do not change. A test pins the `<categories>` block an eval request carries.
- **The tests**: the helpers of `internal/analysis`, `internal/httpapi` and `internal/store` that create the shared users. The tests then go on running on the tree of the only user in production, and their scenarios stay true word for word. Tests about a new user call `CreateUser` or `EnsureSingleUser`. The `httpapi` helper that opens an already seeded database keeps `EnsureSingleUser`.
- **The seeds at version 6** of the migration tests, and the comparison of `00014`'s table with the colours of before.

Moving the eval set to a three-level tree belongs to `proposal-depth` (E9-04), with its paid run.

**At the archive**, the Purpose of `category-management`, `classification`, `offline-sync` and `review` gains: « Unless a scenario says « a user just created » or « a new user », its users have the former starting tree: the 24 categories of two levels `metier.md` §6 held before 16 December 2026, which the only user in production has. »

**Description of Tech for the AI**, the only new one: « Informatique et numérique : ce qui ne relève d'aucune de ses sous-catégories. » It steers the AI to the subcategories. The wording is ours: shown to Ghislain on 2026-12-16, not confirmed by him. It ships all the same: nobody receives it until a new user is created, there is none, and a constant changes it. No eval run covers it.

*Rejected*: rewriting the eval cases for the new tree (a paid run, and every request changes, for a tree no user has); raw SQL in the tests (a second way to seed).

### D6 — Tech takes the blue, Dev inherits it

Nine categories carry the nine colours: Tech `#3F71D3`, then IA, Infra & DevOps, Actus (the slate of Actu tech), Maison & quotidien, Cuisine, Plantes, Jeux vidéo, Voyages & sorties, unchanged. Dev has none and shows the same blue. One category per swatch stays true, and recolouring Tech recolours Dev, which a new user expects. The app's palette does not change; its comments and the table of `conventions-app.md` name Tech and Actus.

### D7 — The local copy needs no migration

`applyPage` stores the whole JSON of a category (`row`, `offline/apply.ts:87`), so `icon` and `display_icon` are in the copy as soon as a page brings them, even when an app older than the icons wrote it. `categoryTree` reads them from this JSON, both possibly absent at run time whatever the generated type says:

`icon ?? icon of the nearest above ?? display_icon of the highest ?? 'folder'`

`SCHEMA_VERSION` stays 2 and no full sync is asked. A row stored before the icons lacks both members and gives the folder; the migration of D4 advances exactly the categories that show anything else, so the next incremental sync completes the copy. `LibraryEntry.category` gains `icon`, the displayed one, which the cards, the fiche, the review and « Échecs » read.

*Rejected*: columns `icon` and `display_icon` in the copy (a migration of the live and of the next copy, for members no query filters on).

### D8 — One component draws a category

`ui/categoryIcons.ts` holds `CATEGORY_ICONS`, a `Record` of the contract's keys to their French name and symbol, in the order of D1, and `symbolOf(key: string)`, the folder for a key that is not an own member of it. `ui/CategoryIcon.tsx` replaces `CategoryDot` at its eight places:

| Form | Where | Drawing |
| --- | --- | --- |
| `tile` | a root in a list: Explorer, category step of « Corriger », filter, merge targets | symbol at `body`, in a square of `radius.tile` padded by `spacing.xs`, tinted by `tint()` at 12 % |
| `row` | a subcategory in these lists | bare, at `callout` |
| `inline` | beside the path of an item: card, fiche, review, « Échecs » | bare, at `caption` |

The component takes the `depth` of the row rather than the name of a form: 0 gives `tile`, more gives `row`, none gives `inline`. Its four lists thus cannot disagree.

- **Only these places.** `OptionRow` (« Emplacement ») and the card of a proposal show no dot today and do not change.
- **Colour**: `categoryColour()`, unchanged. Contrasts computed on the nine pairs: on its own 12 % tint, 3.95:1 at least in light and 5.70:1 in dark; on a pressed row in light, 3.02:1. All are above the 3:1 asked of a graphic, which this is not even held to: the name is always written.
- **A pale colour outside the palette** (`#FFFF00`) loses the thin border the dot had, and would be faint on a light surface. The app offers the nine swatches only, so it takes a hand-made request; accepted, the name still says it.
- **Dynamic Type**: `ui/Icon` already multiplies its size by `fontScale`, and the square follows by its padding. At the accessibility sizes (`useAccessibilityTextSize`) the square goes and every form is drawn at `caption`, which still grows: a 60-point square would break names in two.
- **VoiceOver**: decorative, as `ui/Icon` without `label`. No label changes.
- `radius.tile` (7) is the one new token, in `tokens.json`; the share extension reads the colours only. `sizes.dot` stays: the sync line uses it.

### D9 — The picker

Section « Icône », last of the sheet, after « Couleur »: `IconPicker`, built as `ColourSwatches`. « Icône de la catégorie parente » first for a subcategory, then one wrapped grid of 83 targets of `sizes.target`, about twelve rows on an iPhone 18 Pro. Inline rather than behind a row, like the colours: it is the last section, so its length pushes nothing down.

- Each target: `accessibilityRole="button"`, the French name, `accessibilityState.selected`. The symbol has a fixed size, as the swatches do: the target does not grow, so the symbol must not overflow it.
- Selected: a 2-point `accent` frame, and the symbol in `accent`. The frame, not the colour, tells it.
- A root without an icon selects nothing, as with the colours; « Dossier » is in the grid for who wants to leave an inherited icon or a former choice.
- `CategoryFields.icon` is the category's own key (typed by the contract, null for none), unknown ones included, so that an untouched one is never sent. `creationBody` sends it only when chosen, `changedMembers` only when changed.
- The banner of a proposal reads « …changer la description, l'emplacement, la couleur ou l'icône, non. »

## Risks / Trade-offs

- **New users get a tree the eval set does not play** → there is none today; `proposal-depth` plays a deep tree before the app has a second user.
- **RG-55 in the new tree**: a category proposed for Infra & DevOps lands under Tech. Already decided and written in E9-04; a scenario pins it.
- **The migration cannot be undone by going back to an older image** → the older binary ignores the column; the nightly backup is made before each update (RG-98). No category loses anything.
- **The number 00016 is taken by the watch work** → checked just before merging, `latestVersion` and the file renamed together; no deferred merge while another open pull request carries a migration.
- **83 symbols drawn when the sheet opens** → seen on the simulator in the last group; if it is felt, the section goes behind a row as « Emplacement » does, with the same component.

## Open Questions

None that changes what is built. The description of Tech (D5) still waits for Ghislain's word.
