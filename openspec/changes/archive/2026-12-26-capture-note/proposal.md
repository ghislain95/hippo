# Proposal

Backlog story: **E7-06** (« La note de capture guide l'analyse »), asked and framed by Ghislain on 2026-12-25, widened by him on 2026-12-26: the note may also ask for a search on the web or a comparison with other fiches, and it is changed from the app.

Rules: **RG-155 (new: the capture note is an instruction)** and **RG-158 (new: the requests of the note)**; amended: **RG-03, RG-12, RG-14, RG-34, RG-39, RG-41, RG-79, RG-81, RG-91, RG-92, RG-95, RG-102, RG-105, RG-143, RG-144, RG-145, RG-149**; also RG-01, RG-02, RG-04, RG-07, RG-09, RG-26, RG-27, RG-33, RG-35, RG-36, RG-37, RG-44, RG-45, RG-53, RG-60, RG-62, RG-63, RG-75, RG-76, RG-80, RG-90, RG-97, RG-106, RG-107, RG-125 · ADRs: **two new ones, ADR-0059 (the capture note commands the analysis, the content never does) and ADR-0061 (a note may ask for a search or a comparison; only the words that ask may leave), which amends ADR-0055**; also ADR-0004, ADR-0005, ADR-0006, ADR-0017, ADR-0023, ADR-0027, ADR-0032, ADR-0035, ADR-0043, ADR-0050, ADR-0053.

Reserved numbers, settled against `main` just before the merge (design, « Numbers to check before the merge »): migration `00038`, contract `0.28.0`, ADR-0059, ADR-0061, RG-155, RG-158, prompt version 14, envelope version 3.

## Why

At the moment of sharing, Ghislain often knows what he wants: « sans le bootcamp », « surtout les sauvegardes », « déjà testé, trop lent sur mon portable ». Today the note is only a hint of intent: the AI may use it to file, and nothing says whether it did. The fiche keeps the advert he asked to drop, buries the part he wanted, and what he already knows stays at the very bottom.

Ghislain decided on 2026-12-25: his note is an instruction. It may leave a subject out, insist on another one, or add what he already knows. What is left out is one line in the fiche and stays in the transcript; what he adds is marked « Noté par toi » and never mixed with what the source says; only his note commands, never a text found in the content.

On 2026-12-26 he goes further: « profiter de la puissance de l'IA […] pour qu'elle fasse des recherches, croise », with each origin in sight in the fiche. « Cherche s'il y a mieux en 2026 » and « compare avec Parlotte » are lost today: nothing of a note may leave for the web, and the comparison of fiches only says whether two of them speak of the same thing.

## What Changes

- **The analysis follows the capture note**: a subject left out is no longer in the fiche, nor in its title, tags and subjects; a subject he insists on comes first and in more detail; a request to file is followed, after a type or a category corrected by hand.
- **Two more texts in the answer of the AI**, `note_left_out` and `note_added`, kept beside the fiche, never in it. The eight fiche formats do not change.
- **Hippo checks both without AI, and never rejects a paid answer for them**: without capture note both are emptied; an addition that the note does not say is dropped; a line left out is always said, cut when it is long.
- **The second pass does not bring back what was left out**: it is told, and a second fiche that names the subject again is refused.
- **A page can no longer imitate a tag of the message**, so it cannot write a false capture note. The code of a fiche keeps the tags of its source.
- **The fiche shows both**: « Noté par toi : … » at the top, « Laissé de côté à ta demande : … » at the end. The export has both, the search neither.
- **The note asks for a search on the web**: the AI rewords the question from the only part of the note that asks, which Hippo finds without AI; the answer is under « Cherché à ta demande », with the exact question, its pages and its date.
- **The note asks for a comparison**: Hippo finds up to three public fiches without AI, and shows under « Comparé à ta demande » a table, an aspect a row, each side checked against its own fiche.
- **A request always says where it stands**, waiting, nothing sure, no fiche, budget reached, not sent; its answer stays until he removes it. It goes before what Hippo looks for by itself, outside its bounds of the day, within the same money.
- **The note is changed from the fiche**, also offline, and the app then offers a new analysis, which waits for the note. What a share added meanwhile is kept.
- **Four starters** under a capture note, in the app and in the share sheet: « Cherche… », « Compare avec… », « Surtout… », « Sans… ».

## Non-goals

- Nothing retroactive: the fiches of today change only when they are analysed again.
- Changing the note, or sharing again with a note, still starts no analysis (RG-26, RG-63). Only an addition that the note no longer says leaves at once (design, D7).
- An address that only the note gives may still be a link of the fiche: RG-37, agreed with Ghislain on 2026-12-16, does not change.
- No button to bring back what was left out, no editing of the two texts: a new analysis writes them again (RG-44).
- No instruction on the form of a fiche (its length, its language, its tone), nor on several items at once.
- No request without a new analysis: changing the note offers one, and starts none.
- No verdict in a comparison, no comparison with more than three fiches, none with a private one; no request for a note item, a link kept alone or a link that could not be read.
- No button to confirm a question before it leaves (Ghislain, 2026-12-26); no wider editing of a fiche, of its title or of its parts: story E7-08.
- The voice, the choice of the pictures and the reading of the screen of a reel do not get the note (RG-106, RG-107): the transcript and the screen keep everything.
- The web search and the comparison of two fiches that Hippo does by itself do not change: they get neither text, nor a word that only the note has (RG-143, RG-144).

## Capabilities

### New Capabilities

- `note-requests`: what a capture note asks to search or to compare, what may leave, the answers, their life and their removal.

### Modified Capabilities

- `item-analysis`: the two texts, their checks, the tags a page imitates, the second pass; the two requests in the answer, and the question of the content that gives way.
- `item-reading`: the two texts and the requests in the detail of an item, not in the lists; the sentences found on request are searched.
- `item-editing`: the note changed without losing what a share added meanwhile.
- `item-fiche`: the block at the top and the line at the end; the two blocks of the requests, their states, « Retirer »; the sheet « Ma note » and the analysis it offers.
- `fiche-contents`: the lines of both blocks.
- `item-deletion`: all of it goes with the item, on both sides of a comparison.
- `markdown-export`: the two texts and the answers around the fiche.
- `offline-sync`, `offline-cache`: they come with their item, each change of a request included; the update brings none again.
- `offline-writes`: the note in the queue, its migration, an analysis that waits for the changes of its item.
- `capture-screen`, `share-extension`: the starters.
- `web-supplement`, `related-items`: neither text leaves, and a request takes nothing from them.

## Impact

- **AI cost**: the analysis makes no new call. A longer system prompt and two short texts, a few cents a month at 600 items (estimate, read in the trial). A second pass may start only because of the figures of a subject left out: about 0.003 $ each (estimate). **A request costs what he asks**: 0.012 to 0.023 $ a search, about 0.001 $ a comparison (measured on the calls they copy); one search a day is 0.45 to 0.70 $ a month, within the 3 $ of the web and the budget (RG-81). **Paid trials: 1.50 $ at most, all included** (Ghislain, 2026-12-26), launched by Ghislain; steps, thresholds and caps in [`docs/prompt/eval-set.md`](../../../../docs/prompt/eval-set.md).
- **Private items**: a private item never leaves, its note included, also when the note comes from sharing the link again. **Two new paths to the AI**, a requested search and a requested comparison: neither takes a private item, nor compares with one, and what a fiche gave to a comparison leaves when it becomes private. Byte by byte tests on each (RG-12). For a public item, the words of its note that ask for a search may now reach the web, never the rest: ADR-0061.
- **Persisted data**: one migration, two nullable columns on `items`, two tables for the requests, a column on each table of calls; no rewrite and no item synced again. All is emptied with a deleted item (RG-79). On the iPhone, one migration of the queue, which holds captures not sent yet: tested on a full one.
- **API contract**: `Item` gains `note_left_out` and `note_added`, text or null, and `requests`; `ItemPatch` gains `user_note_bases`; new `DELETE /api/items/{item_id}/requests/{kind}`. An installed app ignores them.
- **Prompt and schemas**: prompt version 14, envelope version 3; the eight fiche schemas do not change. The eval set comes first: twenty new cases, and new expected members. Two more prompts, for the requested search and the requested comparison, each with its cases; those of the supplement and of the links do not change.
- **Update of the NAS**: a batch sent before the update and applied after it goes back to the queue and is paid twice. To update while no batch is under way.
- **App**: to reinstall, after the NAS.
- **User QA: yes**, by daily use: Ghislain reports what he sees, without a checklist. The first display was validated on a mockup; the one of the requests was shown to him without reserve nor an explicit yes, « Retirer » added after it: the pull request says so.
