# Proposal

Backlog: E7-08 (epic « Fiches »), first of two deliveries: the title. The passages of a fiche follow in a second change.

Rules: RG-163 added (« Titre modifié »); RG-44, RG-61 and RG-102 completed; RG-12, RG-26, RG-60, RG-92, RG-95 and RG-145 applied, not reworded · ADRs: ADR-0060 added; ADR-0007, ADR-0018 and ADR-0051 applied.

## Why

Hippo names an item by itself. When that name is wrong, vague, or simply not the words Ghislain would look for, nothing can be done: the fiche is not editable (RG-44). On 28 December 2026 Ghislain decided that a fiche can be changed, title and passages, and that the text of the AI is always kept and can be put back.

## What Changes

- **A title of one's own, for any item.** Touching the title of a fiche lifts it from the page, with « Modifier » under it. One writes in place, then « C'est bon ».
- **Hippo's title is kept beside it**: under the title, « Modifié par toi » lifts it with what Hippo had written and « Remettre ».
- **Nothing overwrites it**: neither the extraction, nor a reanalysis, nor a changed note.
- **It never leaves for the AI**: a reanalysis, a comparison and a web search read Hippo's title.
- **It works without network**, and it is the title of the lists, of the search and of the export.
- **« Modifier le titre » in the ⋯ menu**: a gesture that nothing shows has its way in the menu too.

**What stays alive**: the title that rises at the first reading, the long press that selects its text, the title in the bar. **What comes alive**: the title that lifts, the mascot that looks over the bar while one writes, the stroke of ink drawn in the margin once it is done.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `item-editing`: a title can be corrected and put back.
- `item-analysis`: what leaves for the AI holds Hippo's title.
- `item-deletion`: Hippo's title goes with its item.
- `item-fiche`: the title is changed from the fiche, and says so.
- `offline-writes`: the title is a queued write.

## Non-goals

- The passages of a fiche, their annotations, « Ajouter » and « Retirer »: the next change, on the same components.
- Changing a title from a list, by a swipe or a long press: the fiche is one touch away.
- Giving the title to the AI as a hint: the capture note is for that (RG-155).

## Impact

- **AI cost**: none. **Prompt and fiche schemas**: unchanged. **Dependencies**: none.
- **API contract**: `ItemPatch.title`, `Item.given_title`, `title` in `CorrectedField`.
- **Persisted data**: one nullable column on `items`, empty for every item of today; one kind of write more in the queue of the iPhone, whose waiting writes are kept.
- **Private items**: a private item can have a title of one's own, and never leaves (RG-12).
- **Install**: the NAS first, then the app. An older server refuses the write, and the app says so once.
- **User QA: yes**, by daily use, after a look on the simulator.

## Decided by Ghislain

On 28 December 2026, on the interactive mock-up « Ta main dans la fiche »: the title and every passage can be changed; touching opens; after a reanalysis the title stays; the text of the AI is kept and can be put back. What one writes never leaves for the AI, title included. The motion and the style are to be finished in this delivery.

## Decided here, to confirm by use

- Giving back exactly Hippo's title is the same as « Remettre »: the item follows Hippo again.
- 1,000 characters at most, the bound of the titles read from the pages, on one line.
- « Modifier le titre » in the ⋯ menu, though the mock-up does not show it: since `signs-and-gestures`, no gesture is without a sign.

## Open questions

None.
