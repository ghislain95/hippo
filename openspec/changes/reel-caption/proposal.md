# Proposal

Backlog story: E7-03 (« Légende d'un reel et coût d'une analyse »), epic E7.

Rules: RG-12, RG-20, RG-21, **RG-23 (amended)**, RG-24 to RG-27, RG-33, RG-35, RG-37, RG-39, RG-63, RG-80 to RG-82, RG-90, **RG-92 (amended)**, **RG-104 (new: the caption)**, **RG-105 (new: the cost)** · ADRs: **ADR-0025 (replaced by a new ADR)**, ADR-0008, ADR-0017, ADR-0021, ADR-0032, ADR-0035, ADR-0037 (its plan to use yt-dlp for transcripts rests on ADR-0025), ADR-0043.

## Why

Instagram reels are one of Ghislain's first sources (developer and AI tools, recipes), and their fiches are poor even when the caption holds the whole recipe. Two causes are in the code and the prompt: the extraction puts the caption on one line, and the prompt calls « simple légende de vidéo » a poor content. ADR-0025 planned a secondary account and its cookies; the public embed page now gives the caption without any account.

## What the code does today

- An Instagram link has no path of its own: it is read as any web page. Too little article text gives `fallback`, with `og:description` as content. `clean()` squashes its line breaks (`backend/internal/extraction/text.go`, called by `readMeta` in `page.go`). YouTube descriptions already keep theirs (`cleanDescription` in `youtube.go`).
- The page is asked with the captured URL as sent, `igsh` included. RG-05 removes it from the normalised URL only.
- The AI is told « extraction: repli sur les métadonnées » for such an item (`backend/internal/analysis/message.go`), on top of step 7 of the prompt and the description of `content_ok` in the envelope.
- `analysis_calls` holds one cost per direct call, by item: immediate analyses, answers asked again (RG-35), second passes (RG-39). The cost of a night is on the batch only, but the tokens of each line are read when its results are applied, so an exact cost per item is possible, from now on only. No cost of an item is in the API.

## What Changes

- **The caption of a public reel or post (RG-104)**: for an Instagram link that names a reel or a post, the NAS asks the public embed page, built from the id alone, and keeps the whole caption as the extracted content, line breaks kept. No account, no cookie kept, no tracking parameter sent.
- **It counts as read**: such an item is `full`, not `fallback`. Its provisional title is the first line of its caption (a private item is never analysed and keeps it).
- **Nothing lost when it fails**: no caption, page changed, login page, redirect off Instagram, time or size exceeded: the page is read as today, without the tracking parameter and with the line breaks of `og:description` kept, within the same 15 seconds (RG-23).
- **Prompt, version 10, and the description of `content_ok`**: a caption is judged on what it holds. It is poor only when it does not give what the reel promises. Version 9 belongs to pull request 98 (`sibling-proposals`), to merge first; if another change takes 10, this one takes the next free version.
- **Eval set** (34 cases once pull request 98 is merged; 40 to 47 judge the final prompt and never tune it): two fictional cases with a full caption (a developer tool, a recipe) and one with a teaser (« le lien en commentaire »). Case 14, the reel without caption, must stay poor.
- **The cost in the fiche (RG-105)**: one line, « Coût de l'analyse », with enough digits: an analysis costs about 0.0014 $, and the format of Réglages would show « 0,00 $ ».
- **A new ADR** replaces ADR-0025: embed page, no account, accepted risks. ADR-0025 only gets its new status.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `item-extraction`: an Instagram reel or post is read with its caption; its fallback; line breaks of `og:description`.
- `item-analysis`: the cost of an item is recorded, night included, and served.
- `item-fiche`: the cost line.

## Non-goals

- Frames, cover, voice (E7-04); portions and shopping list (E7-05); comments; stories; profiles; private accounts.
- Any account, cookie kept, browser imitation, yt-dlp, third-party service, or retry loop against Instagram.
- Short or unknown Instagram addresses: read as a web page, as today.
- Reading again the reels already saved: RG-63 forbids a new download. « Relancer » redoes their fiche with the new prompt on the text already kept; deleting and sharing again gets the whole caption.
- Costs of past nights, a cost in the lists, in the export or per month and type.

## What could be cut

1. **The cost line, into its own change.** It shares no code with the caption and brings the only migration, the only contract change and the only app rebuild. Without it, the caption reaches the NAS overnight with nothing to install.
2. The exact cost of the nights (question 3, option B): no migration.
3. Posts (`/p/`): reels only.

## Impact

- **AI cost**: no new call. Richer captions give longer fiches and some second passes. At the average of the last eval run (0.0014 $ per case, direct price), 100 reels cost about 0.14 $ a month, most of it already spent today. Budget guards unchanged (RG-81). One paid run of the eval set: 37 cases three times, at about 0.0014 $ each, so about 0.16 $, **which needs Ghislain's agreement**.
- **Private items**: no new path to the AI (RG-12); a test proves that a private reel is extracted and never sent. The NAS asks Instagram for private items too, as it does today (RG-92, question 4).
- **Persisted data**: one new migration for the cost of an item. Existing fiches are not rewritten.
- **API contract**: one nullable member on the item, its analysis cost. No route changes. An older app build ignores it.
- **Prompt and schemas**: prompt version 10 and the description of one envelope member; no fiche schema changes.
- **User QA: no** checklist (daily use, agreed on 2026-12-08), although the cost line is visible. The app is to be rebuilt to show it.

## Risks

| Risk | Answer |
| --- | --- |
| Instagram changes or blocks the page. The evidence is 2 reels of large accounts, one day, from the Mac | Today's behaviour takes over; the reason class is logged, without address nor content. Trial first (question 1) |
| Terms of use forbid automated collection, even logged out | Already true of today's reading. No account at stake; one or two requests per shared reel, under Hippo's own user agent. Likely sanction: the home address blocked (assumed) |
| SSRF and size | The existing client only: address policy on every connection (RG-27), final host checked, 2 MB (the embed page weighed about 240 KB), 15 s, read in the bounded child process. The id is validated, then the URL is built, never copied |
| Deleted, private or age-restricted reel | Fallback with the capture note; content judged poor (RG-37) |
| Hostile text in a caption | Treated as content by the prompt, which has no tool but its answer; unknown links removed (RG-37). A hostile caption joins the tests |
| A caption that looks complete while the video holds the rest | Question 2 |
| Personal content in a public repository | Every fixture is fictional; nothing of the trial is committed |

Unverified: the embed page for `/p/` addresses, and the form of every address the share sheet gives. The trial covers both.

## Decisions (Ghislain, 2026-12-17)

1. **Trial before building**: about ten links he really shared; go on from 8 whole captions out of 10. The trial also reads, from the same answer, whether the video is offered and has its sound: E7-04 depends on it.
2. **When the rest is in the video**: the fiche keeps what the caption gives and is marked « contenu partiel ». This is a step, not the goal: **voice and images are what he wants**, so that the fiche is complete. E7-04 follows this change at once, and nothing here may make it harder.
3. **The cost line counts everything spent on the item**: nights, immediate analyses, answers asked again, second passes, reanalyses. An older fiche shows nothing until it is analysed again. Voice will count in it.
4. **Private reels** are read through the embed page too, and never sent to an AI.
5. **Paid run**: every case three times, about 0.16 $, 0.30 $ at most.

**Split**: the cost goes to its own change, `analysis-cost`, with the only migration, contract change and app rebuild. It does not wait for the trial. The parts of this proposal about the cost (RG-105, `item-fiche`, the migration, the contract) move there.

## Result of the trial (2026-12-17)

Fourteen reels really shared by Ghislain, one request each with the NAS's own client, from home: **14 whole captions of 14**, line breaks kept, 0.5 to 0.9 s, about 240 KB. The condition (8 of 10) is met.
- **What a caption is worth**: four hold the essential, two the ingredients without the steps, eight almost nothing (a teaser, « recipe on YouTube », « comment SKILLS »). So most of these reels stay « contenu partiel » until voice and images.
- **The video**: offered for 12 of 14. The two without are `copyright_blocked`, and their captions are among the empty ones.
- **The tracking parameter changes its name at each share** (ten names in fourteen links, never `igsh`). RG-05 removes `igsh` only: the same reel shared twice makes two items. For a recognised reel or post, the whole query goes from the normalised URL; the captured URL is kept as it is.
- `/p/` addresses were not tried.

The French wording of the rules is written in the design, and needs his reading.
