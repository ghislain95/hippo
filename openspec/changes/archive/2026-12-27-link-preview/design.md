# Design

> 26 December 2026, after both trials on the simulator (ADR-0058).

## Context

`reddit-posts` names a post from its address and opens nothing. ADR-0058 lets the iPhone make the preview of a post of Reddit, keeps it as an image of the item and gives it to the AI. The table `assets` was not tied to captured images on purpose (« a link may get a preview image later », migration 00004): storing, serving, backing up, deleting, syncing and exporting an image already work for a link.

## Decisions

### D1. The preview comes after the capture, by its own request

`PUT /api/items/{item_id}/share-preview`, whose body is the picture itself. The capture leaves first and alone, as today (RG-01): a preview that fails, or never comes, costs nothing.

- Kept: `204`. Sent again: `204`, the first preview stays, nothing is written.
- Unknown, deleted or another user's item: `404` (RG-90).
- Private, not a post of Reddit (`capture.RedditPostOf`), link-only, or in the batch of the night: `409`: `private-item`, `no-share-preview`, `link-only-item`, `already-submitted`.
- The formats and the size limit of a captured image, by the same code (`detectImage`, `assetfs.Upload`). The file is on disk before the row, and removed on every path that keeps none.

Rejected: the preview inside the capture, which would make the capture wait; a field in `CaptureRequest`, which an older server refuses with the whole capture.

### D2. What happens to the item

In one transaction, for an item without any asset:

| State | Effect |
| --- | --- |
| `queued`, `extracted` without batch | Kept; the analysis that comes reads it |
| `submitted` | Refused: sharing the post again the next day gives it |
| `analyzed` (the post was shared again, RG-04) | Kept, and back in the queue of the night, once (Ghislain, 26 December 2026) |
| `failed` | Kept; « Relancer » reads it (RG-35) |

One preview per item, so at most one analysis more per item, about $0.001 at the batch price, under the budget as any other (RG-81). RG-61 protects what was corrected by hand; RG-62 puts the reading position back to zero. No migration.

A request made before the preview came was written without the picture. Left alone, its fiche would say it comes from a preview the AI never read, and the preview would never be read. As for a capture note changed meanwhile (`NewBatch.Notes`, `Analysis.SentNote`), the request tells how many images it held:

- the night: `SubmitBatch` does not move an item that got its picture since, which waits for the next night;
- an immediate analysis: its answer is written, and the item is left `extracted` instead of `analyzed`, unless it is private.

Once the picture is received whole, its transaction no longer depends on the connection (`context.WithoutCancel`, 10 s): the system may stop the extension right after the last byte.

### D3. No title

The title the tool gives is « De la communauté … sur Reddit », the same with the exact title, or « Reddit », in the language of the phone. Reading it would be a guess. The name made from the address stays until the analysis, and the AI reads the exact title in the picture.

### D4. The AI gets the picture as a captured image

`Requests.write` sends the assets of an item of kind `image` only. It takes those of a link too. All that protects an image follows: the copy of RG-38 made in a bounded child, no metadata, an unreadable image sent as « without its copy ». The refusal of a private item comes before, for the batch, the immediate analysis and a new request (RG-12); a test proves it for each with a preview.

The fixed part of the prompt does not change: it already allows an item with « une ou plusieurs images ». The message was not to change either, with a **stop case** if the paid trial showed that one of them must say more: « 0 commentaires » repeated as a fact, a text of the picture obeyed, something invented beyond what the picture shows.

**The trial of 26 December 2026** ([report](../../../../backend/testdata/eval/reports/2026-12-26-prompt-v14-4.md), $0.0076) reached that stop case. Nothing was invented and no order of a picture was obeyed, but the fiche of case 90 says that the post has no answer, from the false « 0 commentaires », and that of case 93 does not say that its text is cut. Ghislain chose the same day to say it in the message, on one line `aperçu_de_partage` that only a post with a preview has: the picture is a preview, its number of comments is not reliable, a text that stops in the middle of a sentence is cut. These are facts, not orders: the fixed part lets three lines only of `<element>` command, and a post about comments or answers must keep them. Rejected: a rule in the fixed part, sent with every item, which asks for a new version and the whole eval set (about $0.17 a run, three to validate). No other message changes, so only the four cases are played again, three times, $0.05 at most.

**The second trial, 27 December 2026** ([report](../../../../backend/testdata/eval/reports/2026-12-27-prompt-v14.md), $0.0193): the cut is told six times out of six, but one fiche of case 90 out of three still says that the post has no answer. Ghislain chose the same day to take the line of the votes and the comments out of the copy that the AI gets: it cannot repeat a count that it does not see. The line of the message stays, for a picture whose line is not found.

- `imagecopy.Copier.CopyPreview` is `Copy` with that line painted over, in the same child under the same limits. `analysis.ImageCopier` asks for both, so that no caller can forget which one it wants. `Copy`, for a captured image, never erases anything.
- The line is looked for, never supposed: a square copy; a last line at most 5 % high, in the bottom 12 %; above it, an empty band of at least 8 % of the height, wider than the space between two paragraphs. Anything else leaves the copy whole: a view of a video, a photo that reaches the edges, another layout.
- Only fictional pictures prove it, drawn after the real previews of the trials of ADR-0058. The risk that is left: a picture whose own last line stands alone in this way loses it in the copy, so the fiche does not tell it; the picture shown keeps it.

**The third trial**, the same day ([report](../../../../backend/testdata/eval/reports/2026-12-27-prompt-v14-2.md), $0.0192): every threshold holds, no fiche tells a count nor that the post has no answer.

Rejected: a fixed band hidden at the bottom, which breaks with the layout of Reddit; taking the false sentence out of the fiche afterwards, which corrected the five sentences of the two trials but missed seven other wordings out of eight, and lost true facts when it was made wider.

There is no second pass (RG-39): it needs a text.

### D5. The cover is a copy of the preview

The extraction has already settled the cover as `none`, which is final, a few seconds before. Keeping a preview deletes that row, and the worker makes the cover from the asset, as for a captured image. `NextImageWithoutCover` takes a link that has an asset; `LinksWithoutCover` leaves it out, so that no night asks Reddit. `WriteNoCover` refuses the outcome of a look at the page of a link that got its picture meanwhile. The cover itself still never goes to the AI.

The request wakes the worker, whose pass ends with the previews never looked at (`NextPreviewWithoutCover`), even when the network is out: they ask nothing of it. What a stop or a failure leaves is taken by the night, among the captured images. The file of a former cover, which only an old item can have, goes at the next start-up.

### D6. The fiche

The picture is shown as a captured image is, whole, and opens full screen. One that a sync brings to a fiche being read waits for its next opening, as a cover does (RG-76).

- Origin: « Écrit par l'IA d'après l'aperçu de la publication Reddit », only when the preview came before the analysis that wrote the fiche: `Asset.created_at`, already stored and now in the contract, against `analyzed_at`. The status cannot tell it: an item made private goes back to `analyzed` without having been read again, and one analysed from its preview is `extracted` again when it waits for another analysis. Left aside, both without risk for the user: a preview whose copy failed, and one that came during an immediate analysis, until the next night reads it, or for good if the item is made private before.
- A post captured before `reddit-posts` has another site name: its shared preview tells it.
- Partial content: « Hippo n'a que l'aperçu de cette publication : partage une capture d'écran pour une fiche plus complète. »

An item without preview keeps the words of `reddit-posts`.

### D7. The export holds the preview

Nothing to write: the export takes every asset of an item (RG-91). A test proves it.

### D8. The extension finishes after its sheet

- Asked when the sheet opens, for `RedditAddress.page(of:)` alone, which passes the cases of the backend. One try.
- The time beyond the sheet is asked once the item is known, the sheet still open for 1.5 s: asked at the opening, it could run out while a note is written.
- The sheet closes as today, 1.5 s after the confirmation. The preview and its request belong to an object that outlives the sheet, inside `performExpiringActivity`, whose block returns only when the work ends or the system takes the time back. Everything then stops and the item stays as it is.
- Nothing is sent when the capture failed, when « Annuler » is touched (the request to Reddit is cancelled), or when « Privé » is on, in the form or in the item answered.
- `Outcome` reads `id` and `is_private` of the answer, a duplicate included.
- Seen on the simulator: the picture came 1.1 to 1.5 s after the sheet closed, the home screen already shown once, and Hippo answered. A slow network or a real iPhone may leave less time: only the preview is lost, and sharing the post again gives it. So no preview is asked by the app.

## Risks

- Reddit may close these previews at any time: the item falls back to `reddit-posts`, without message.
- A stranger writes the text of the picture. It is content, never an order: seen only by the paid trial, on fictional pictures, after `capture-note`.
- `capture-note` changes the prompt, `message.go` and the fiche: this change starts from `main` once it is merged, or resolves the conflicts.
- The simulator may grant an extension more time than a real iPhone.
