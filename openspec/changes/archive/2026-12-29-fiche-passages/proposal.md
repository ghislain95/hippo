# Proposal

Backlog: E7-08 (epic « Fiches »), second and last delivery: the passages. The title was the first (`item-title`).

Rules: RG-164 and RG-165 added (« Passages de l'utilisateur », « Ses mots après une réanalyse »); RG-44, RG-61, RG-91, RG-95, RG-102, RG-108, RG-109 and RG-145 completed; RG-12, RG-39, RG-62, RG-63, RG-78, RG-79, RG-90, RG-92, RG-144, RG-150 and RG-158 applied, not reworded · ADRs: ADR-0062 added; ADR-0007, ADR-0018, ADR-0051 and ADR-0060 applied.

## Why

A fiche is right for most of what it says, and wrong or incomplete in one line: the oven of this kitchen runs hot, a step is missing, a price changed. Today that line cannot be touched (RG-44): the only place to write is the annotations, far below, where nothing says which line they are about. On 28 December 2026 Ghislain decided that every passage can be changed, annotated, removed, and that one can be added, the text of Hippo always kept.

## What Changes

- **Touching a passage lifts it**, as the title: « Modifier », « Annoter », « Ajouter », « Retirer ». The long press still selects and copies.
- **What the user wrote says so**: a stroke of ink in the margin, « Modifié par toi » or « Ajouté par toi ». « Remettre » brings back the text of Hippo.
- **An annotation is read under its passage**, always unfolded.
- **A removed passage leaves a thin line**, « Passage retiré », with « Remettre ».
- **An ingredient is changed in two fields**, its name and its quantity. The portions, « Pas à pas » and the shopping list follow.
- **After a reanalysis**, what the user changed, added or annotated goes down to « Noté par toi », each with the passage it was about. What was removed may come back.
- **Everything reads the version of the user**: the fiche, the review card, « Sommaire », « Pas à pas », the search, on the server and on the iPhone, and the export.
- **Nothing of it leaves**, neither to an AI service nor to the web. It works without network, and two iPhones never overwrite each other's passages.

**What stays alive**: the ink that rises at the first reading, the mascot of the end of the fiche, the ticks, the portions. **What comes alive**: any passage that lifts, the mascot that looks over the bar while one writes and jumps once it is kept, the stroke drawn in the margin, the annotation that comes under its passage.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `item-editing`: a passage is written, put back, and outlives an analysis.
- `item-analysis`: nothing the user writes in a fiche leaves.
- `note-requests`: the words of the user name no fiche to compare.
- `item-deletion`: the passages go with their item.
- `item-reading`: the detail carries them, the search reads the version of the user.
- `markdown-export`: the version of the user, and who wrote what.
- `item-fiche`: the passages are changed from the fiche; the circle of an ingredient ticks it.
- `fiche-contents`, `recipe-portions`, `step-by-step`, `shopping-list-screen`: they follow the version of the user.
- `offline-writes`: a passage is a queued write of its own.
- `offline-cache`: the copy searches the version of the user.

## Non-goals

- Changing what is not a passage: the headings, the code, the links, the names, addresses, times, prices and versions of the facts, what comes from the web, from another fiche, from a comparison or from the capture note, and the transcript (design D2).
- Moving a passage, adding a section, formatting buttons.
- Changing anything from « Pas à pas », from the review card or from a list.
- Giving what the user wrote to the AI: the capture note is for that (RG-155).
- Moving the annotations of today, which stay at the bottom of the fiche (RG-78).

## Impact

- **AI cost**: none; no paid run. **Prompt and fiche schemas**: unchanged. **Dependencies**: none.
- **API contract**: `Item.passages`, `ItemPatch.passage`, `ItemPatch.removed_passage`, schemas `Passage` and `PassageChange`. No new route.
- **Persisted data**: migration `00041`, two empty columns on `items` and the six triggers of the search index written again; one kind of write more in the queue of the iPhone, whose waiting writes are kept; one entry more in the copy.
- **Private items**: a private item can have passages of its user, and never leaves (RG-12). For a public one, a canary word is looked for on every path to an AI service.
- **Install**: the NAS first, then the app. An older app shows the fiche of Hippo and loses nothing. An older server refuses the write, and the app says so once.
- **User QA: yes**, by daily use, after a look on the simulator.

## Decided by Ghislain

On 28 December 2026, on the interactive mock-up « Ta main dans la fiche »: everything under « What Changes »; the version of the user in the search and the export; the annotations of today stay where they are; motion and style finished in this delivery.

## Decided here, to confirm by use

- An annotation, a passage added and a line of « Noté par toi » have no text of Hippo behind them: removing one says so, with « Annuler ».
- A passage both changed and removed is one thin line; « Remettre » brings back the user's version, and its own « Remettre » the one of Hippo.
- The same passage written on two iPhones without network: the last one received is shown, the other goes down to « Noté par toi ». Nothing is lost.
- « Ajouter » puts a passage right under the one touched, after those already added there.
- Bold and code keep their marks (`**`, `` ` ``) in the field: without them, changing a word would lose them.
- The top of the fiche counts them, « · 3 passages de toi »: it said that the AI wrote everything (RG-145).
- The question asked before « Réanalyser maintenant » says how many passages go down.
- « Modifier un passage », in the ⋯ menu, lifts the first passage on the screen: no gesture is without a sign.

## Open questions

The deltas are written on the recommended answer of each; only Q1 is in a requirement.

1. **An ingredient is ticked by touching its row today.** Recommended: the circle ticks, the words lift. Else: the whole row still ticks, and a small pencil at its end lifts it.
2. **The small facts** (time, price, town, address) are not passages here. Recommended: not in this delivery.
3. **The mock-up lets one see the whole fiche as Hippo wrote it**, by touching « Écrit par l'IA ». Recommended: not in this delivery, since each passage shows the text of Hippo when it is touched.
