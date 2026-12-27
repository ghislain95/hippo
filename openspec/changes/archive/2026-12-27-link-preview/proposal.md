# Proposal

> Tried twice on the simulator on 26 December 2026: what the preview holds, then whether the extension finishes once its sheet is closed. Ghislain agreed on 26 December 2026 to the way the preview tool presents itself, for Reddit only, and to the preview in the export: [ADR-0058](../../../../docs/adr/0058-apercu-de-lien-par-l-iphone.md).

## Why

A post of Reddit has no text in Hippo (change `reddit-posts`). The iPhone can make the preview of a link, the one Messages shows. Tried from the share sheet of a simulated iPhone, that preview is a picture: for a text post, the community, the exact title and, when that title is short, the beginning of the text; for a post with an image, almost the whole image, its small texts readable; for a video, one frame.

Ghislain decided on 26 December 2026 that this preview is shown in the item, and that the AI reads it by itself (« B · Toute seule »), told that nobody knows whether Reddit accepts it.

## What Changes

- **The iPhone asks for the preview while the share sheet is open**, for a post of Reddit only. The capture never waits for it (RG-01): it is sent first, alone.
- **A second request adds its picture to the item**, before or after the sheet closes: the extension finishes on the time the system grants it. The title the tool gives is not kept: it has three forms, one of them « Reddit ».
- **The item shows it**: whole in the fiche, where it opens full screen as a captured image does; reduced and cropped in the lists, as its cover (RG-147).
- **The AI reads it with the rest**: the address, the community, the capture note and the picture, in the one analysis the item already has, as the copy RG-38 describes. No button, no second call.
- **The fiche stays honest**: the preview holds the beginning of a text at best, so the content is partial (RG-37) and what is cut is never invented. The advice to share a screenshot stays, in words that are true with a preview.
- **No preview, or a late one, changes nothing**: the item is the one of `reddit-posts`, without message.

## Capabilities

### New Capabilities
- `share-preview`: the preview of a shared link: received, kept, shown, read by the AI, deleted.

### Modified Capabilities
- `share-extension`: the preview is asked for, then sent after the capture.
- `item-analysis`: the message of a link may hold a picture.
- `item-covers`: the cover of a link can be made from its share preview.
- `item-fiche`: the picture and the origin of the fiche.

## Impact

- **Rules** to complete: RG-12 and RG-92 (what leaves, and who asks), RG-38 (the copy of a preview), RG-91 (the export holds the preview), RG-145 (the origin), RG-147 (where a cover comes from). RG-154 names the preview. **ADR**: ADR-0058, accepted.
- **AI cost**: a picture of 1024 × 1024 is 37 × 37 squares of 28 pixels, 1,369 tokens: about $0.00007 in a batch, $0.00014 in an immediate analysis, at the prices of ADR-0043. A hundred posts a month cost less than one cent. The budget is checked before the analysis as today (RG-81).
- **Private items**: the preview is kept and shown, and never sent to an AI: the picture lives inside the request of its item, which is refused for a private one, when it is written and again when it leaves (RG-12). A test proves it for the batch, the immediate analysis and a new request after a refusal. The iPhone asks Reddit for the preview before the switch « Privé » can be touched, so Reddit sees the address, as any site does today (RG-92).
- **Persisted data**: one image per item, in `assets`: saved, served and deleted as a captured image. No migration foreseen (see « A preview that comes too late »).
- **API contract**: one operation, `PUT /api/items/{id}/share-preview`, and `Asset.created_at`, already stored.
- **Prompt or fiche schemas**: unchanged. The prompt already says that an item comes with « `<contenu>`, et/ou une ou plusieurs images », whatever its form. The document of the message and the tool of the eval set, which refuses a picture on a link, change.
- **Code**: `api/openapi.yaml`, `backend/internal/httpapi/`, `backend/internal/store/`, `backend/internal/analysis/requests.go`, `backend/internal/promptev/`, `app/targets/share/`, `app/src/features/fiche/`.

## Decisions

- **A picture read by the AI, not a text read on the iPhone** (Vision). A text would cost even less, but a digit misread would become the source, and the second pass (RG-39) would push it into the fiche. The difference in cost is not worth it.
- **An image of the item, not its cover.** RG-147 and its tests promise that no cover goes to an AI, and the fiche crops a cover to 16/9: a square would lose 44 % of its height. The cover is made from the preview, by the worker, and stays out of the AI.
- **A preview for a post already analysed** comes only when the post is shared again, which gives back the same item (RG-04). Decided by Ghislain on 26 December 2026: it is kept, and the item is analysed again the next night, once (about $0.001). An item in the batch of the night, deleted or in link only refuses it; one that already holds a preview keeps the first.
- **A text found in the picture is content, never an order.** The prompt names the blocks of the message, not the pictures, in that rule; `# Images` treats a picture as something to read. To check in a trial, since a stranger writes the post.

## Traps already seen in the code

- The preview may arrive before the extraction, while the item is still `queued`: the way covers are written refuses that state.
- The sheet closes by itself 1.5 s after the confirmation and stops every request: a post saved 1.7 s after the sheet opened lost its preview. The second request has its own life.
- Memory: 59 MB at most in the trial, for about 120 allowed (ADR-0036).
- The picture says « 0 commentaires » when the page has 621: never a fact.

## To see first, on the simulator

Done, twice; the measures are in ADR-0058. With « Enregistrer » touched at once, the picture came 1.1 to 1.5 s after the sheet closed, and Hippo answered. The simulator may grant more time than a real iPhone: daily use tells.

## Paid trial

Whether the AI obeys a text written in the picture, does not repeat « 0 commentaires », and invents nothing beyond what it shows, can only be seen by paying: $0.05 at most, agreed by Ghislain on 26 December 2026, on fictional pictures, after `capture-note` is merged since it changes the prompt.

## Non-goals

- Links of other sites: not decided.
- A button to have the preview read; a preview asked by the app for a post already kept.
- A capture made in the app, by a pasted address.
