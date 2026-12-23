# Proposal

Backlog story: **E9-11** (new, « Relier deux fiches qui parlent du même sujet »).

Rules: **RG-144 (new: related items)**, **RG-145 (where the content of a fiche comes from, created by `fiche-redesign`; this change brings its part on the other fiches, `web-supplement` the part on the web)**; amended: **RG-149**, **RG-12, RG-79, RG-81, RG-91, RG-92, RG-95, RG-102, RG-105**; also RG-14, RG-37, RG-54, RG-62, RG-63, RG-70, RG-75, RG-76, RG-80, RG-82, RG-90, RG-97, RG-125 · ADRs: **a new one, ADR-0053 (two fiches are linked by one sentence, none is rewritten)**, which specifies the related items announced by ADR-0010 and ADR-0024; also ADR-0004, ADR-0005, ADR-0017, ADR-0018, ADR-0021, ADR-0022, ADR-0023, ADR-0027, ADR-0035, ADR-0043.

Reserved numbers, settled against `main` just before the merge: migration `00036`, contract `0.26.0`, ADR-0053, RG-144 and RG-145. RG-138 and RG-139 do not exist and are not reused.

Depends on **`analysis-prompt-13`**, which keeps one to three subjects for each analysed item (`item_subjects`). This change starts once it is on `main`.

## Why

An article read in March and a reel saved in December speak of the same tool. The second one gives the command that the first one lacked. Today nothing says so: Ghislain reads the old fiche, incomplete, without knowing that the answer is two lines away in his own library. A tag gathers fifty items; it does not say which one completes which.

Ghislain decided on 2026-12-22: **link the two fiches, without rewriting the old one**. The old fiche says in one sentence what the new one brings, with its title; the new one shows the old one.

## What Changes

- **After each analysis, Hippo looks for the fiches that share its subject**, without AI: the same subject, or that subject word for word in the title or the tags of an older item. So the items analysed before the subjects existed are found too, and nothing is analysed again for this.
- **Subjects too broad do not link by themselves**: the name of a category never does; a subject carried by more than ten items does only with a second one in common.
- **One short call to Claude Haiku for each pair, three pairs at most per analysis.** It sees the title and the text of the two fiches and nothing else, says whether they really speak of the same thing, and writes one sentence: what the newer one brings over the older one. Nothing more to say, or a doubt: no link.
- **The sentence is checked without AI**: a figure, a version or a command that is not in the newer fiche drops it, and the link with it.
- **It happens in the follow-up of the analyses, every 15 minutes**, after a night as after « Analyser maintenant », which is not made slower. 40 calls a day at most, always within the budget; what does not fit waits for the next day.
- **Neither fiche is rewritten.** Reading status, position, review and « À lire » do not move.
- **Never a private item**, on either side: both are read again in the transaction that reserves the cost of the call. Checking « Privé » on one side removes its links.
- **The user can remove a link**; it never comes back, even after a new analysis.
- **The app** shows « Dans tes autres fiches » below the fiche: the sentence, the title of the other fiche, which opens it, and words that say the AI wrote it. It reads offline.
- **The export** carries the same block in the files of both items. The sentence is not searched.

### Changed from the study of 2026-12-22

- A subject carried by more than ten items is no longer excluded, only insufficient by itself: the study would have cut off the precise subjects Ghislain follows most.
- The call leaves in the follow-up, not at the end of the analysis: one code path for the night and the daytime, one queue that survives a restart, no longer wait for « Analyser maintenant ».
- Three guards were missing: a daily bound, a pause when the service does not answer, no more than three calls paid for one analysis.
- The new fiche shows the sentence too, not only the title of the old one: what is new to him is just as useful there.

### Cost

At the prices of ADR-0043 (0.10 $ and 0.50 $ per million tokens, direct calls): about **0.00065 $ a call**, 4,750 input tokens and 350 output tokens without thinking. For 600 items a month, half of them with 1.7 candidates (assumption): **about 0.33 $ a month**; the study said 0.15 $, the first version of the prompt 0.18 $. At the daily bound every day, 0.81 $ (design, appendix C).

**Trial: 0.10 $ at most** on fictional pairs, within the total of 1.50 $ agreed by Ghislain for the redesign, of which `analysis-prompt-13` reserves up to 0.90 $. Three paid steps, each after his yes: 0.0134 $ and 0.0270 $ paid for the first two, 0.04 $ at most for the third and last (design, D13).

## Capabilities

### New Capabilities
- `related-items`: which items are compared, when, with what guards; what is kept, what removes a link; the operation that removes one.

### Modified Capabilities
- `item-reading`: the links in the detail of an item; the sentence is not searched.
- `offline-sync`: a link brings its two items again.
- `item-fiche`: the block « Dans tes autres fiches ».
- `fiche-contents`: this block has its line in the « Sommaire », while a link is shown.
- `markdown-export`: the block in the file of an item.
- `statistics`: the comparisons count in the cost of the month.

## Non-goals

- Rewriting, completing or merging a fiche with another one (decision of 2026-12-22, RG-37, RG-62).
- Going through the whole library at once: an old pair is linked when one of its two items is analysed. A « Tout relier » would be a paid run to decide apart.
- Search by meaning, vectors (ADR-0024, V1.5), and links found without a shared subject.
- Links made by hand; a graph; a screen of the subjects.
- Links between an edition of the watch and an item, unless it was kept and analysed as an item.
- The part of RG-145 on the web, and the line that says what a fiche was written from (« Écrit par l'IA d'après l'article »): `web-supplement`, and `fiche-redesign`, already there.
- A mention of the links in the review, the lists, « Aujourd'hui » or a notification.
- Colours, drawing and type: the art direction comes later. This change gives the content, the words, the states and the accessibility.

## Impact

- **AI cost**: above. Counted at its highest before each call, then at its real cost (RG-81), in the cost of the item compared (RG-105).
- **Private items**: a fifth path to an AI, the first that takes two items. A mandatory test of RG-12 of its own, with either side private.
- **What leaves the NAS (RG-92)**: titles and texts of public fiches, to Anthropic, which already wrote them. Never the note, the annotations, the address, the category nor the tags.
- **Persisted data**: one migration (`related_items`, `comparison_calls`, one column on `items`). No existing migration changes, no row is rewritten, no item is synced again by the update.
- **API contract**: `Item.related` (required list), `DELETE /api/items/{item_id}/related/{other_id}`, the descriptions of two costs. In `api/openapi.yaml` first.
- **Prompt and fiche schemas**: the analysis prompt, its envelope and the schemas do not change, so its eval set is not played again. A separate prompt, in `docs/prompt/related/`, has its own fictional pairs and its own trial.
- **Dependencies, `infra/`**: none.
- **App**: one block on the fiche, no change of the local copy's version, no native module. An app of before the update ignores the links.
- **User QA: yes**, by daily use, without checklist (Ghislain, 2026-12-22).

## Risks

See `design.md`. The main one: the rate of false links and of dropped sentences is unknown before the trial. A missing link costs nothing; a false one is noise in a fiche, so every doubt gives no link.

## Open questions

None for Ghislain. The choices made without him are listed in `design.md`, « Decisions taken alone ».
