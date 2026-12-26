# Proposal

Backlog story: **E7-06** (« La note de capture guide l'analyse »), asked and framed by Ghislain on 2026-12-25.

Rules: **RG-155 (new: the capture note is an instruction)**; amended: **RG-03, RG-34, RG-39, RG-41, RG-91, RG-145**; also RG-01, RG-04, RG-12, RG-14, RG-26, RG-35, RG-36, RG-37, RG-44, RG-45, RG-53, RG-60, RG-63, RG-75, RG-76, RG-79, RG-80, RG-81, RG-90, RG-92, RG-95, RG-97, RG-106, RG-107, RG-143, RG-144, RG-149 · ADRs: **a new one, ADR-0059 (the capture note commands the analysis, the content never does)**; also ADR-0004, ADR-0005, ADR-0006, ADR-0017, ADR-0023, ADR-0027, ADR-0032, ADR-0035, ADR-0043, ADR-0050, ADR-0055.

Reserved numbers, settled against `main` just before the merge (design, « Numbers to check before the merge »): migration `00038`, contract `0.28.0`, ADR-0059, RG-155, prompt version 14, envelope version 3.

## Why

At the moment of sharing, Ghislain often knows what he wants: « sans le bootcamp », « surtout les sauvegardes », « déjà testé, trop lent sur mon portable ». Today the note is only a hint of intent: the AI may use it to file, and nothing says whether it did. The fiche keeps the advert he asked to drop, buries the part he wanted, and what he already knows stays at the very bottom.

Ghislain decided on 2026-12-25: his note is an instruction. It may leave a subject out, insist on another one, or add what he already knows. What is left out is one line in the fiche and stays in the transcript; what he adds is marked « Noté par toi » and never mixed with what the source says; only his note commands, never a text found in the content.

## What Changes

- **The analysis follows the capture note**: a subject left out is no longer in the fiche, nor in its title, tags and subjects; a subject he insists on comes first and in more detail; a request to file is followed, after a type or a category corrected by hand.
- **Two more texts in the answer of the AI**, `note_left_out` and `note_added`, kept beside the fiche, never in it. The eight fiche formats do not change.
- **Hippo checks both without AI, and never rejects a paid answer for them**: without capture note both are emptied; an addition that the note does not say is dropped; a line left out is always said, cut when it is long.
- **The second pass does not bring back what was left out**: it is told, and a second fiche that names the subject again is refused.
- **A page can no longer imitate a tag of the message**, so it cannot write a false capture note. The code of a fiche keeps the tags of its source.
- **The fiche shows both**: « Noté par toi : … » at the top, « Laissé de côté à ta demande : … » at the end. The export has both, the search neither.

## Non-goals

- Nothing retroactive: the fiches of today change only when they are analysed again.
- Changing the note, or sharing again with a note, still starts no analysis (RG-26, RG-63). Only an addition that the note no longer says leaves at once (design, D7).
- An address that only the note gives may still be a link of the fiche: RG-37, agreed with Ghislain on 2026-12-16, does not change.
- No button to bring back what was left out, no editing of the two texts: a new analysis writes them again (RG-44).
- No instruction on the form of a fiche (its length, its language, its tone), nor on several items at once, and no search nor comparison asked by the note: a change of its own (design, Q2).
- The voice, the choice of the pictures and the reading of the screen of a reel do not get the note (RG-106, RG-107): the transcript and the screen keep everything.
- The web search and the comparison of two fiches get neither text (RG-143, RG-144).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `item-analysis`: the two texts, their checks, the tags a page imitates, the second pass.
- `item-reading`: the two texts in the detail of an item, not in the lists nor in the search.
- `item-fiche`: the block at the top and the line at the end.
- `item-deletion`: both go with the item.
- `markdown-export`: both around the fiche.
- `offline-sync`: both come with their item; the update brings none again.
- `web-supplement`, `related-items`: neither text leaves.

## Impact

- **AI cost**: no new call. A longer system prompt and two short texts, a few cents a month at 600 items (estimate, read in the trial). A second pass may start only because of the figures of a subject left out: about 0.003 $ each (estimate). **Paid trial: 1 $ at most, all included**, launched by Ghislain; steps, thresholds and caps in [`docs/prompt/eval-set.md`](../../../docs/prompt/eval-set.md).
- **Private items**: no new path. A private item never leaves, its note included, also when the note comes from sharing the link again; a test proves it byte by byte (RG-12).
- **Persisted data**: one migration, two nullable columns on `items`, no rewrite and no item synced again. Both are emptied with a deleted item (RG-79).
- **API contract**: `Item` gains `note_left_out` and `note_added`, text or null. An installed app ignores them.
- **Prompt and schemas**: prompt version 14, envelope version 3; the eight fiche schemas do not change. The eval set comes first: twelve new cases, five new expected members.
- **Update of the NAS**: a batch sent before the update and applied after it goes back to the queue and is paid twice. To update while no batch is under way.
- **App**: to reinstall, after the NAS.
- **User QA: no.** The display was validated on a mockup; Ghislain reports from daily use.
