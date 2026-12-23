# Proposal

Backlog story: **E10-04** (« Une image pour chaque lien »), epic « Refonte visuelle », opened by the change `motion-foundation` (E10-01).

Rules: **RG-147 (new: the cover of an item)**; amended: **RG-23, RG-63, RG-91, RG-92, RG-107**; also RG-12, RG-20, RG-27, RG-79, RG-90, RG-97, RG-98, RG-104, RG-125 · ADRs: **a new one, ADR-0054 (the cover of an item)**, which amends ADR-0008 and ADR-0050; also ADR-0004, ADR-0017, ADR-0018, ADR-0022, ADR-0023, ADR-0027, ADR-0032, ADR-0035, ADR-0038, ADR-0039, ADR-0045.

The exact French text of the rules is in design.md, « Texts for docs/metier.md ».

## Why

An item is a title and an icon: nothing tells two links apart at a glance. Ghislain decided on 2026-12-22 to keep the image of the page, or the cover of the reel, as the image of the item. No image found: no insisting, the app will show a colour and a pattern. He agreed to the rules and the ADR this needs, and to the change being carried to its merge.

RG-23 already names a preview image, never fetched (docs/spec-v1.md). ADR-0050 wrote that no image of a reel is ever kept: that sentence is what this change amends.

## What Changes

- **Where it comes from**: the page already read by the extraction. `og:image`, else `twitter:image`; the cover given by the page of an Instagram reel or post; the thumbnail of a YouTube video. No second request for the page, one request more per link, for the image.
- **When**: right after the extraction is written, once. A cover that does not come changes nothing of the item and is never asked again.
- **What is kept**: one JPEG copy made by Hippo, 800 pixels on its longer side at most, 300 KiB at most, without metadata. Never the original. An image whose copy has a side under 200 pixels is useless (one-pixel logo, thin banner) and not kept.
- **Same network policy as the rest**: no local address (RG-27), 5 s, 8 MiB, no cookie, no referrer.
- **Links already there**: each night, without AI, the 20 newest links never looked at, 5 of them at most on Instagram, once each. Only the cover is taken.
- **The contract**: `cover` on `Item` and `ItemSummary`; the file is served by `GET /api/assets/{asset_id}`.
- **The app** shows it on the card of Aujourd'hui, the row of the Bibliothèque and the head of a fiche, with React Native's `Image` and the system's cache. No new dependency, no redesign.
- **Deletion** removes it with its item; the backup holds it; the export does not.

### Impact

- **AI cost**: none. No call, no token, no change of a request.
- **Private items**: a private link has a cover too. Its image is asked to the site that hosts it, as its page is today; it then stays on the NAS and the iPhone. No cover, private or not, ever goes to an AI, and a test proves it (RG-12).
- **Persisted data**: a new table, migration `00033`; existing rows are not touched. About 60 MB for 1,000 links (estimate), 300 MB at the very most, and as much again in the backups, which share their files.
- **API contract**: `0.24.0`, additive.
- **Prompt, fiche schemas**: none.
- **Requests**: one more per link captured; at most 40 a night for the links already there (redirects aside), until each was looked at once.

User QA: no checklist (daily use).

## Non-goals

- Colour, pattern, new layout: the art direction comes later.
- A thumbnail in the lists for a captured image: it is already the image of its item, in its fiche. A reduced copy of it is a later change.
- Refreshing a cover, choosing it, hiding it, a setting.
- Keeping the pictures drawn from a reel's video: still never kept (RG-107).
- Covers in the export, the review, the widget, « Reprendre », the news.
- A new dependency (`expo-image`): design D9 says what is lost without it.

## Open questions

None. What was decided without Ghislain is in design.md, « Decisions taken alone ».

## Capabilities

### New Capabilities
- `item-covers`: where a cover comes from, when it is asked, what is kept, who receives it, the links already there, how the app shows it.

### Modified Capabilities
- `image-assets`: the `404` of an image is never cached, whether a captured image or a cover.
- `item-deletion`: the start-up removal of orphan files knows the covers.
- `reel-screen`: the reading of a screen still leaves nothing; the cover kept for the item is not its business.
- `offline-cache`: a copy filled by an app older than the covers gives them to its lists, without a full sync.
