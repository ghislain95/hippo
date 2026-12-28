# Proposal

Backlog: E10-20 (epic « Refonte visuelle »), second delivery of the usage feedback of 28 December 2026.

Rules: RG-12, RG-50, RG-51, RG-52, RG-54, RG-56, RG-59, RG-60, RG-72, RG-73, RG-74, RG-97, RG-102, RG-130, RG-131 and RG-132 applied, none reworded · ADRs: ADR-0042, ADR-0051, ADR-0052, ADR-0057. No new ADR.

## Why

Ghislain does not find how to put an item in a second category from « Corriger »: the box at the start of a row does not say « also in ». Creating a category there shows « Où la mettre ? », a line of chips that scrolls sideways and hides the tree; he refused it. The same category is created, edited and moved by three different forms. In the library, « Nouvelle catégorie » is at the very bottom of the tree.

## What Changes

- **One card for a category**, to create it, create one under another, edit it and move it. Its header has the living colour of the category, its path, name, icon and description. Two tabs, « Où la mettre » and « Couleur et icône ». One button, that says what it does or what is missing.
- **The tree is in the card**: « Premier niveau », then all of it, with a field to search. The category itself is a row in it, that slides under the place touched.
- **« Déplacer vers… » no longer writes at the touch**: it opens the card, and « Enregistrer » writes. This follows from the single card.
- **« Corriger »**: a name touched is the main category; a plus at the end of each row, then a check, is « also in ». Chips on top tell the draft, each with a cross. « Nouvelle » beside the field opens the card over the sheet, which keeps its draft. The button reads « Ranger dans X et Y ».
- **Library**: a plus beside « Organiser », instead of the row at the bottom; « Tout replier » under the categories, only when something is unfolded; a menu ⋯ on the page of a category, with every gesture of its long press, « Supprimer » included.
- **A category just created is shown at once**, and the header of the card shrinks and lands where it lives.

**What goes**: `CategoryForm`, `MoveSheet`, `PlacePicker`, the chips « Où la mettre ? » and the route `move/[id]`.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `classification-actions`: one card creates, edits and moves; the sheet of the places is removed.
- `filing-sheet`: the plus, the chips, the creation by the card, the words of the button.
- `library-shelves`: the plus, « Tout replier », the landing of a new category.
- `library`: the menu of the page of a category.
- `category-arrangement`: « Organiser » names its own places, that were those of the removed sheet.

## Non-goals

- Delivery 3 (E10-21): the plus on « Types » and « Ta veille », the long-press menu of the rows, the half-filled circle, the ⋯ of types and tags, the title of the sheet « Corriger », the icons of the settings.
- « Organiser »: its screen, its list of places and its words stay.
- Creating a type or a tag in « Ranger »: as today, in the sheet.
- Creating or editing a category without network (RG-74, RG-97).
- Merging from the card: « Fusionner dans… » keeps its sheet.

## Impact

- **API contract, server, migration, prompt, fiche schemas, dependencies**: none. The calls are `POST` and `PATCH /api/categories`, as they are.
- **AI cost**: none. No analysis is asked (RG-60).
- **Private items**: from the sheet of a private item, only what is typed as a name and a description is sent, never its title, link, note or fiche (RG-12); tested. The card says that the AI reads both before they are sent. Nothing is logged.
- **Persisted data**: none on the iPhone. On the server, a root created from the library now has a colour of its own (below).
- **User QA: yes**, by daily use, after a look on the simulator.

## Decided by Ghislain

On 28 December 2026, on the interactive mock-up « Trier sans se bloquer »: « L'arbre dans la carte », instead of the chips; a plus on each row of « Corriger », rather than two boxes « Principale » and « Aussi dans »; a plus beside « Organiser »; one form for all.

## Decided here, to confirm by use

- **From « Ranger », the card is a sheet over the sheet**, not a view in it: pulled down, it leaves the draft as it was.
- **The place offered from « Ranger »** is the top of the branch of the item's main category, as today, and « Premier niveau » without one.
- **A root created from the library is sent the colour its header shows**, one of the least used, as « Ranger » already does. It had the default blue. The colour shown must be the one it gets.
- **The card never changes the place by itself**: today, the sheet proposes another when the name is taken. A lost answer could then create the category twice.
- **« Modifier… » opens on « Couleur et icône »**, the name being above in any case; the other ways in open on « Où la mettre ».
- **The keyboard does not come up by itself**: the tree would be hidden at once.
- **The menu ⋯ keeps the words of the long press** (« Déplacer vers… », « Fusionner dans… »), « Accepter » included for a proposal.
- **The main category is taken out by the cross of its chip**, its row having no plus. VoiceOver keeps « Retirer » on the row.
- **Beyond four chips**, « et N autres ».
- **A name taken at creation** no longer says « fusionne-les », nothing existing yet to merge.
- **On the page of a category, nothing flies**: a message says where the new one is.

## Open questions

None.
