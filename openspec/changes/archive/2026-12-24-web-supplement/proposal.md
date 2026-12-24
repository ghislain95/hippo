# Proposal

Backlog story: **E9-12** (new, « Compléter une fiche par une recherche sur internet »).

Rules: **RG-143 (new: the web supplement)**, **RG-145 (its part on the web; the rule comes with `related-items`)**; amended: **RG-12, RG-37, RG-79, RG-81, RG-91, RG-92, RG-95, RG-102, RG-105, RG-149**; also RG-14, RG-27, RG-34, RG-39, RG-44, RG-62, RG-63, RG-64, RG-70, RG-75, RG-76, RG-80, RG-82, RG-90, RG-97 · ADRs: **a new one, ADR-0055 (a fiche is completed by a web search, apart from it)**, which amends ADR-0021 (default budget, share of the web); also ADR-0004, ADR-0005, ADR-0017, ADR-0018, ADR-0022, ADR-0023, ADR-0024, ADR-0027, ADR-0035, ADR-0043, ADR-0053.

Reserved numbers, settled against `main` just before the merge: migration `00037`, contract `0.27.0`, ADR-0055, RG-143. RG-138 and RG-139 do not exist and are not reused.

Depends on **`analysis-prompt-13`** (the question of each link, `items.web_question`) and comes after **`related-items`** (same place of the follow-up, RG-145). It starts once both are on `main`.

## Why

A reel praises a tool without saying its licence, its price or whether it still lives. The fiche says so honestly (« prix non précisé »), and Ghislain opens a browser to finish the work himself. The answer is often one search away.

Ghislain decided on 2026-12-22: Hippo may complete a fiche by searching the web **when the AI finds it useful**, and the budget may rise to 7 $ a month for it. He wants something that works well, complete and intelligent. He also wants to see what comes from where: what a page says must never pass for what the captured content says.

## What Changes

- **After the analysis of a public link that left a question**, Hippo asks Claude Haiku to search the web, two searches at most, and to answer in a few French sentences that cite their page.
- **Only sentences that cite a page are kept**, six at most. A figure that is neither in the cited passage nor in the fiche drops its sentence. The addresses come from the citations of the service, never from the text of the AI.
- **The fiche is never touched.** The supplement lives apart and is shown below it, under « Trouvé sur le web », with the date of the search, the words that say the AI wrote it, and the name of the site under each sentence, which opens the page.
- **Nothing sure or useful: nothing is shown.** No « rien trouvé », no waiting state.
- **What leaves**: the title, the question and the text of the fiche. Never the capture note, the annotations, the address, the category nor the tags. A line of the fiche that holds a word only the note has does not leave either, so no search can repeat it.
- **Never for a private item**, a note, an image or a link kept alone. The item is read again in the write that reserves the cost, then before the answer is written.
- **Within the follow-up of the analyses, every 15 minutes**, after `related-items`: same queue, same reservation of the cost, same pause when the service does not answer.
- **The web yields to the analyses**: 3 $ a month at most, and nothing more once only 1 $ of the budget is left. The default budget goes from 5 $ to 7 $.
- **A new analysis keeps the supplement**; when it is more than 30 days old, it is searched again and replaced only if something is found.
- **The user can remove it**, for good. It is found by the search, exported, readable offline.

### Changed from the study of 2026-12-22

| Study | Here | Why |
| --- | --- | --- |
| One search | Two at most | A first search often gives the name, the second one the price or the version. About 0.4 $ a month more, within the same cap |
| Four sentences | Six | What a tool is, its licence, its price, its version, its state: four cut a useful answer |
| A long answer that pauses is continued once | Not continued | The pause comes after 10 internal turns by default; two searches do not get there. It would be a second bill for a path never exercised |
| A new analysis always keeps the supplement | Searched again after 30 days | A price or a version of last spring would stay for ever |
| Reserve 0.025 $ | 0.033 $ | Two searches |
| — | The supplement can be removed | A fiche is not editable (RG-44): it is the only recourse against a wrong sentence |
| — | Lines that hold a word of the note stay home | Checking the question is not enough: the AI that searches could take the word from the fiche |
| — | It is searched | The exact name of a tool shown in a reel is often nowhere else |

### Cost

About **0.0125 $ a supplement with one search**, 0.024 $ with two (design, appendix C). 600 items a month, a quarter of them with a useful question (assumption): 150 supplements, **about 1.9 to 2.4 $ a month, 3 $ at most by construction**. All AI spend together: 4 to 6 $ a month, 7 $ at most.

**Trial: 0.25 $ at most**, in paid steps, each after Ghislain's yes. With 0.90 $ for `analysis-prompt-13` and 0.10 $ for `related-items`, 0.25 $ is left of the 1.50 $ he agreed.

## Capabilities

### New Capabilities
- `web-supplement`: which items are searched, when, with what guards; what leaves; what is kept of the answer; what removes it; the default budget.

### Modified Capabilities
- `item-reading`: the supplement in the detail of an item; it is searched.
- `offline-sync`: a supplement brings its item again.
- `offline-cache`: the copy searches the supplement.
- `item-fiche`: the block « Trouvé sur le web ».
- `fiche-contents`: its line in the « Sommaire », first of the parts below the fiche.
- `markdown-export`: the block in the file of an item.
- `statistics`: the web searches count in the cost of the month.

## Non-goals

- Rewriting or correcting a fiche with the web (RG-37, RG-39). When a page contradicts the fiche, both are shown, each with its origin.
- A search asked by hand, a chat, a question typed by the user.
- Searching for a note, an image or a private item.
- Reading whole pages (`web_fetch`): appendix D says when to look at it again.
- Searching the whole library at once: an old item is searched after its next analysis.
- Refreshing a supplement by itself: its date is shown.
- The line at the head of a fiche that says what it was written from (« D'après l'article… »): it belongs to the redesign of the fiche (E10-05), with its layout.
- A mention of the supplement in the review, the lists, « Aujourd'hui » or a notification.
- Colours, drawing and type: the art direction comes later. This change gives the content, the words, the gestures, the states and the accessibility.

## Impact

- **AI cost**: above. Counted at its highest before each call, then at its real cost, searches included (RG-81), in the cost of the item (RG-105). The first cost of Hippo that is not made of tokens only.
- **Private items**: a sixth path to an AI, and the first whose words go further, to a search engine. A mandatory test of RG-12 of its own.
- **What leaves the NAS (RG-92)**: the title, the question and the fiche of a public link go to Anthropic, which already wrote them. The words of the search go to the search service that Anthropic uses.
- **Persisted data**: one migration (seven columns on `items`, one table `web_calls`, the triggers of the search index written again). No row is rewritten, no item is synced again by the update.
- **API contract**: `Item.web_supplement`, `DELETE /api/items/{item_id}/web-supplement`, the descriptions of the costs. In `api/openapi.yaml` first.
- **Prompt and fiche schemas**: the analysis prompt, its envelope and the schemas do not change: its eval set is not played again. A separate prompt, in `docs/prompt/web/`, with its own trial.
- **Configuration**: the default of `MONTHLY_BUDGET_USD` goes from 5 to 7, in the code and both compose files. A NAS whose configuration says 5 keeps 5 until Ghislain changes it: nothing breaks, the web just stops at 4 $.
- **Dependencies**: none.
- **App**: one block on the fiche, a new version of the local copy for its search index, no native module. An app of before the update ignores the supplement.
- **User QA: yes**, by daily use, without checklist (Ghislain, 2026-12-22).

## Risks

See `design.md`. The main ones: the rate of wrong sentences is unknown before the trial; a page can lie, and Hippo then shows its lie with its name under it; an intention of the capture note told in other words could reach the search engine, which no code can see.

## Open questions

None left. The gate of the trial was missed on one sentence of 16, and Ghislain chose on 24 December 2026 to deliver the search all the same (`design.md`, « Ghislain's answer »). The choices made without him are listed there, « Decisions taken alone ».
