# Proposal

Backlog story: **E7-03** (« Légende d'un reel et coût d'une analyse »), its first half. The cost of an analysis (RG-105) left for its own change, `analysis-cost`, on 2026-12-17.

Rules: RG-04, **RG-05 (amended)**, RG-12, RG-20, RG-21, **RG-23 (amended)**, RG-24 to RG-27, RG-37, RG-39, RG-63, RG-81, RG-90, **RG-92 (amended)**, **RG-104 (new: the caption of a reel)** · ADRs: **ADR-0025 (replaced by a new ADR)**, ADR-0008, ADR-0027, ADR-0033, ADR-0037 (its plan to use yt-dlp rests on ADR-0025), ADR-0043.

## Why

Instagram reels are one of Ghislain's first sources (developer and AI tools, recipes), and their fiches are poor even when the caption holds the whole tip. Two causes are in the code and the prompt: the extraction puts the caption on one line, and the prompt calls « simple légende de vidéo » a poor content. ADR-0025 planned a secondary account and its cookies; Instagram's public embed page gives the caption without any account.

## What the code does today

- An Instagram link has no path of its own: it is read as any web page. Too little article text gives `fallback`, with `og:description` as content, its line breaks squashed (`clean()`, called by `readMeta` in `page.go`). YouTube descriptions keep theirs (`cleanDescription` in `youtube.go`).
- The page is asked with the captured URL as sent, tracking parameter included.
- RG-05 removes `igsh` only, while Instagram renames its parameter at each share: the same reel shared twice makes two items.
- The AI is told « extraction: repli sur les métadonnées » for such an item, on top of step 7 of the prompt and the description of `content_ok`.

## What Changes

- **The caption of a public reel or post (RG-104)**: for an Instagram address that names a reel or a post, the NAS asks the public embed page, built from the id alone, and keeps the whole caption as the extracted content, line breaks, hashtags and emojis included. No account, no cookie kept, no tracking parameter sent.
- **It counts as read**: such an item is `full`, not `fallback`. Until its analysis, its title is the first line of its caption.
- **Nothing lost when it fails**: no caption, page changed, login page, redirect off Instagram, time or size exceeded: the reel's page is read as today, without the tracking parameter, within the same 15 seconds (RG-23).
- **The line breaks of `og:description`** are kept for every page that falls back.
- **The same reel shared twice is one item (RG-05)**: the whole query of a recognised address goes from the normalised URL. The captured URL is kept as it is.
- **Prompt, version 10, and the description of `content_ok`**: a caption is judged on what it gives. When the rest is only in the video, the fiche keeps what the caption gives and is marked « contenu partiel ».
- **A numbered emoji is not a fact** for the check of a fiche (RG-39): it asked for a second pass for nothing.
- **Eval set**: three fictional cases, a full developer tip, a recipe with its ingredients only, a teaser. Case 14, the reel without caption, must stay poor.
- **A new ADR** replaces ADR-0025: embed page, no account, accepted risks.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `item-extraction`: a reel or post is read with its caption; its fallback; the line breaks of `og:description`.
- `item-capture`: the normalised URL of a reel or post has no query.
- `item-analysis`: a numbered emoji is not a fact.

## Non-goals

- The cost of an analysis (`analysis-cost`).
- Frames, cover, voice (E7-04); portions and shopping list (E7-05); comments, stories, profiles, private accounts.
- Any account, cookie kept, browser imitation, yt-dlp, third-party service, or retry loop against Instagram.
- `/share/…` and other Instagram addresses: read as a web page, as today.
- Merging the forms of one address (`/reel/` and `/reels/`, with or without a user name): two forms stay two items.
- Reading again the reels already saved: RG-63 forbids a new download. « Relancer » redoes their fiche with the new prompt on the text already kept.

## Impact

- **AI cost**: no new call. Richer captions give longer fiches and some second passes, about 0.0018 $ each in the last eval run, so 100 reels cost about 0.18 $ a month, most of it already spent today. Budget guards unchanged (RG-81). Paid runs of the eval set: about 0.19 $ for 37 cases three times, 0.30 $ at most, agreed.
- **Private items**: no new path to the AI (RG-12); a test proves that a private reel is read and never sent. Instagram is asked for private items too, as today, now with the id alone (RG-92).
- **Persisted data**: no migration. Items already saved are not rewritten; their old normalised URL stays (design D2).
- **API contract**: none. **Dependencies**: none.
- **Prompt and schemas**: prompt version 10 and the description of one envelope member; no fiche schema changes.
- **App**: none. The caption reaches the NAS with its night update; nothing to install on the iPhone.

User QA: no checklist (daily use, agreed on 2026-12-08).

## Risks

| Risk | Answer |
| --- | --- |
| Instagram changes or blocks the page. The evidence is 14 reels, one day, one home connection | Today's behaviour takes over; the log says why the caption was missed, without address nor content |
| Terms of use forbid automated collection, even logged out | Already true of today's reading. No account at stake; one or two requests per shared reel, under Hippo's own user agent. Likely sanction: the home address blocked (assumed) |
| SSRF and size | The existing client only: address policy on every connection (RG-27), final host checked, 2 MB, 15 s, read in the bounded child process. The id is validated, then the URL is built, never copied |
| Hostile text in a caption | Data for the prompt, which has no tool but its answer; unknown links removed (RG-37) |
| Personal content in a public repository | Every fixture and case is fictional; nothing of the trial is committed |
| A `/p/` address, never tried | Same path, same fallback; the log tells |

## Decisions (Ghislain, 2026-12-17)

1. **Trial before building**: met, see below.
2. **When the rest is in the video**: the fiche keeps what the caption gives and is marked « contenu partiel ». This is a step, not the goal: **voice and images are what he wants**. E7-04 follows this change at once, and nothing here may make it harder.
3. **Private reels** are read through the embed page too, and never sent to an AI.
4. **Paid run**: every case three times, 0.30 $ at most.

## Result of the trial (2026-12-17)

Fourteen reels really shared by Ghislain, one request each with the NAS's own client, from home: **14 whole captions of 14**, line breaks kept, 0.5 to 0.9 s, about 240 KB.

- **What a caption is worth**: four hold the essential, two the ingredients without the steps, eight almost nothing (a teaser, « recipe on YouTube », « comment SKILLS »). Most of these reels stay « contenu partiel » until voice and images.
- **The video**: offered for 12 of 14. The two without are `copyright_blocked`.
- **The tracking parameter** had ten names in fourteen links, never `igsh`.
- `/p/` addresses were not tried.
