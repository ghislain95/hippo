# Proposal

Backlog story: E7-05 (« Portions et liste de courses »), second half. The portions are the change `recipe-portions` (RG-108).

Rules: RG-12, RG-44, **RG-79 (completed)**, RG-90, RG-91, RG-92, RG-97, **RG-98 (completed)**, **RG-102 (completed)**, **RG-108 (completed)**, **RG-109 (new)**, **RG-131 (completed)** · ADRs: ADR-0004, ADR-0017, ADR-0018, ADR-0022, ADR-0032, ADR-0035 (none is challenged).

## Why

Once a recipe is chosen and its portions set, the next thing is to buy what it needs. Ghislain did it in another app, whose list takes the ingredients one by one, does not add up two recipes and does not sort by aisle.

## What Changes

- **One shopping list (RG-109)**, kept on the NAS, held on each iPhone, read and changed without network.
- **From a recipe**: « Ajouter à la liste de courses » opens a sheet with every ingredient checked, at the portions shown; what is ticked in the fiche arrives unchecked. Adding a recipe again replaces its lines.
- **By hand**: a field at the top of the list (« café », « éponges »).
- **Same name, one line**: « oignon » of two recipes is one line with its total and its detail. Two different names stay two lines.
- **By aisle**, from a list of words in the app, without AI; what is unknown goes under « Autres ».
- **Whole numbers to buy**: « 4 ½ » eggs in the fiche, 5 in the list.
- **Nothing goes by itself**: a ticked line moves to the bottom, « Retirer les cochés » and « Vider la liste » are gestures. Deleting the recipe leaves its lines.
- **In the library**: one row, « Liste de courses », always there. Nothing in Aujourd'hui, no third tab.
- **The fiche of a recipe in the list** says so, and opens on the portions of the list.

Agreed with Ghislain on 2026-12-17, with the mock-ups (`mockups.md`).

## Capabilities

### New Capabilities
- `shopping-list`: the list on the server, its routes, and what each change does.
- `shopping-list-screen`: the sheet, the list, its aisles and totals, in the app.

### Modified Capabilities
- `recipe-portions`: the portions of a recipe that is in the list.
- `offline-writes`: the changes of the list in the queue.
- `library-shelves`: the row « Liste de courses ».

## Non-goals

- Several lists, a list shared with another person, a meal plan, calories, prices.
- Live updates between two iPhones: each one gets the changes when it syncs, or at its own next change.
- Adding « 200 g » and « 2 c. à soupe » of flour, or « crème » and « crème liquide »: they stay two lines.
- Moving a line to another aisle by hand, or editing a line: it is removed and typed again.
- The list in the export (RG-91), which holds items.

## Impact

- **AI cost**: none; nothing is sent to the AI. **Private items**: the list of a private recipe goes where its fiche goes, the NAS and the copy of each iPhone, never to the AI (RG-12).
- **Persisted data**: two new tables in one migration; no existing row is touched. The list is in the backups (RG-98). In the app: one entry of the copy and one of the queue.
- **API contract**: two operations, `getShoppingList` and `changeShoppingList`.
- **Prompt or fiche schemas**: none. **Dependencies**: none.
- **Order of delivery**: an app newer than the NAS keeps its changes until the NAS is updated (4 a.m.).
- **User QA: no** checklist (daily use, agreed on 2026-12-08), although the change is visible in the app. The agent checks it on the iPhone 18 Pro simulator.

## Open questions for Ghislain

None: the five questions of the framing were answered on 2026-12-17.
