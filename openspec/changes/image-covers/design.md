# Design

## Context

- **The app draws a cover wherever there is one.** `ItemRow.tsx:95`, `SmallCard.tsx:53`, `CoverCard.tsx:86` and `ReviewCard.tsx:85` give `coverOf(summary)` to one component, which takes the kind for its icon only; on `feat/dive`, the cards of « Plonger » do the same through `WrittenCover`. A captured image has the pattern there only because its `cover` is null.
- **The fiche never reads the cover of an image**: `FicheScreen.tsx:421-432` draws `FicheCover` when `item.kind !== 'image'`, else `ItemImage` with `item.assets[0]`, the image captured.
- **The server refuses it in two places**: `coverOf` returns at once for an item without extraction (`extraction/coverlook.go:102`), and `coverable` asks for `kind = 'link'` (`store/covers.go`). The table `item_covers` (migration `00033`) has no condition on the kind.
- **Everything after the row already works for any item**: `loadCovers` fills the lists, the detail, the sync and the review; `ServedImage` serves the file to its owner; `DeleteItem`, `AssetPaths` and the backup of the folder take it along.

So the copy asked for is enough: no migration, no field, no line of code in the app.

## Decisions

### D1. The cover of a captured image is a row of `item_covers`

The copy of a link's image, with the same bounds as RG-147 writes them: 800 pixels, JPEG quality 80, 300 KiB, at least 200 pixels on its shorter side. `coverable` becomes `(i.kind = 'image' OR (i.kind = 'link' AND i.link_only = 0)) AND i.status <> 'queued' AND i.deleted_at IS NULL`, for `KeepCover` and `WriteNoCover`; `LinksWithoutCover` adds `i.kind = 'link'`.

It is not in `assets`, for the reason of ADR-0054: the analysis and the export read all the images of an item. The decision of the ADR holds and is only applied to one more kind, so there is no new ADR.

*Discarded*: a field of its own, or the `assets` in the summary (a contract change and code in each list, to load up to 20 MB a row); a copy made on demand by the assets route (an image decoded inside a request, 4.5 s for a 48-megapixel photo on the NAS).

### D2. Which image, and which formats

| Format captured (`capture/image.go`, RG-02) | Decoded by `imagecopy` | Turned upright |
| --- | --- | --- |
| JPEG | yes; a progressive one of 48 megapixels is over the memory | EXIF orientation (`orientation.go:27`) |
| PNG | yes; an interlaced or 16-bit one of 48 megapixels is over the memory | not read |
| HEIC, tiles included | yes; over 8 bits at 48 megapixels is over the memory | `irot` and `imir` (`orientation.go:148`) |
| WebP | yes | not read |

- **All four are decoded today**, by the child that makes the copy sent to the AI: no dependency is added. The app and the share extension send a photo in its own format, so HEIC does arrive.
- **Orientation, camera and position**: `copyImage` (`copy.go:39`) decodes, reduces, turns, then encodes the pixels with `image/jpeg`, which writes no metadata at all. The copy is upright and holds no EXIF, hence no position. The captured image keeps its own, as today.
- **Not read**: the orientation a PNG or a WebP may carry. Screenshots have none; the copy the AI receives has the same limit.
- **Several images in one item**: the first, by identifier, which the fiche shows. A capture makes exactly one today (`store.NewItem.Asset`); the query says `ORDER BY id LIMIT 1` all the same.
- **Not decoded, over 50 megapixels, over the memory or the 30 s, or a side under 200 pixels**: `none`, for good. The item is `extracted` and analysed as before, and keeps its pattern.

The 200 pixels are kept for images too: RG-147 says « trop petite pour servir », and a copy 80 pixels wide is stretched fourteen times on a large card. An image more than four times as long as wide falls under it.

### D3. When: after the extraction is written, in the goroutine of the worker

`write` records the image as `extracted`, then calls `coverOf`, as for a link. For an image it opens the stored file and gives it to `keepCopy`, which already makes the copy, writes the file, then the row, and removes the file if the item is gone. The capture was answered long before; the item can already be read and analysed.

The next item of the queue waits: 1 to 5 s for a photo, 30 s at the very most, plus the turn of D4. *Discarded*: in the capture request (it would wait and could fail); a goroutine of its own (a second child of the worker, against ADR-0038).

```go
// internal/store
type ImageWithoutCover struct{ ItemID, Path string }
func (s *Store) ImageToCopy(ctx context.Context, userID, itemID string) (path string, err error)
func (s *Store) NextImageWithoutCover(ctx context.Context, userID string, night time.Time) (*ImageWithoutCover, error)

// internal/extraction
func CapturedLimits() imagecopy.Limits
type CoverFiles interface { /* Keep, Remove */ ; Open(path string) (*os.File, error) }
type CoverOptions struct { /* Files, Copier, Timeout */ ; Captured CoverCopier }
```

Both queries filter by `user_id` (RG-90). A file that does not open is a failure of the NAS: `later`. The path of an image reaches `extraction`, which talks to no AI.

### D4. Memory: one large child at a time

The limits of a link's copy (8 megapixels, 48 MiB) refuse any phone photo. `CapturedLimits` are those of the copy for the AI, 50 megapixels, 256 MiB and 30 s, with the bounds of D1 on the output.

| Image | Peak of the child | Time |
| --- | --- | --- |
| JPEG of 12 megapixels, dev Mac | 44 MB | 0.33 s |
| HEIC of 12 megapixels, dev Mac | 53 MB | 0.54 s |
| Screenshot, dev Mac | 40 MB | 0.06 s |
| HEIC of 48 megapixels, **on the NAS** | 142 MiB | 4.5 s |
| PNG of 48 megapixels, dev Mac | 209 MB | 0.46 s |

ADR-0038 counts one such child in the 384 MB: the service 80, the reading child 48, the copy 256. Today the worker only runs children of 48 MiB, and the analysis one child at a time. With this change both could decode a photo together, 592 on paper, or a photo beside the pictures of a reel (160 MiB).

So **the large children take turns**: `copy-image` under its large limits (the images and the covers of the analysis, the captured images of the worker) and `grab-frames`. A small file of `cmd/hippo` wraps them; the packages do not change, since they are all behind interfaces.

```go
// cmd/hippo/turn.go
type heavyTurn chan struct{} // of size 1, one for the process
func (t heavyTurn) copier(c *imagecopy.Copier) turnCopier    // Copy: waits its turn, or imagecopy.ErrStopped
func (t heavyTurn) grabber(g *framegrab.Grabber) turnGrabber // Grab: waits its turn, or framegrab.ErrStopped
```

The time limit of a child starts when it starts, not while it waits. The copies of a link's cover (48 MiB) stay out of the turn. The worst sum stays 384.

What the wait costs: an analysis waits one copy of a photo, seconds; the worker waits the pictures of a reel, 60 s at most. A reel whose step has a time limit counts the wait in it: at the limit it ends as `unavailable` or `unreadable`, and is looked at again at its next analysis (RG-107).

*Discarded*: a smaller memory for the images of the worker (48 MiB refuses a HEIC of 12 megapixels); more memory for the container (an ADR and a change on the NAS); a lock of the whole analysis pass (the worker would wait for the batch).

### D5. The images already there

The night of the covers, at 2:15, by the same goroutine: first the images of every user, then the links as today.

- **20 a night**, `NightImages`, counted apart from the 20 links. No pause between two: no site is asked. About 90 s on the NAS for 20 photos of 48 megapixels; 10 minutes if each reached its limit, then 17 for the links, over before the backup at 3:00. Running past it would lose nothing: the backup copies the database, then the files.
- **Resumable, never twice**: each look writes its row, so the next image is the first one without a row, newest first, then those to try again. `none` and `kept` are never looked at again. A stop writes nothing, and the next night starts there. The loop is bounded by its count, even if a row cannot be written.
- **A failure of the NAS** (file, disk, child that does not start): `later`, three nights in all; three in a row end the night, links included, since they need the same disk.
- **A capture made meanwhile goes first**: `captures` is called before each image, as before each link.
- **The iPhone gets them**: `KeepCover` gives the item a new `change_seq` in its transaction, and the next sync answers it. The update itself advances nothing, so no full sync.

*Discarded*: all at once at the first start (an unknown time during which no link is extracted).

### D6. The fiche, and the app

No code. The fiche of an image shows the captured image alone, loaded as today, even when it has a cover. The small copy is not used there while the original loads: it would be a second image to download, and a jump when the original replaces it.

An app that is not updated shows the covers too: `cover` is a field it already draws.

### D7. The contract

Descriptions of `Cover` and of the two `cover` properties: a copy of the image its page gives for a link, of the captured image for an image. No field, operation nor schema changes, so `info.version` stays `0.27.0`, as for the last change of a description alone (commit `2838278`). `make generate` follows.

### D8. What holds the guarantees

| Rule | How | Proof |
| --- | --- | --- |
| RG-12, no cover to an AI | the analysis reads `assets`, never `item_covers`; no reader of an item gets the path of its cover | « The analysis of a captured image does not hold its cover »: one image a request, of the size of the copy made for the AI, which a cover of 800 pixels cannot give |
| RG-12, a private image | its copy is made by a child without network; the analysis refuses the item as before | « A private image has its cover » |
| RG-90 | `user_id` in the two new queries; the file is under `<user_id>/` | store test with two users; « Another user's cover is not found » |
| RG-79 | `DeleteItem` gives back the two paths; `KeepCover` refuses a deleted item, whose file is then removed | « Deleting a captured image removes its two files » |
| RG-91 | the export reads `assets` | « The export holds no cover » |
| RG-98 | the backup copies the folder | « A backup holds the covers », unchanged |
| Budget (RG-81) | nothing is asked of an AI | same test as RG-12 |

**Disk**: 32 to 88 KiB a copy as measured for links, 300 KiB at most: 30 to 90 MB for 1,000 images, beside originals of up to 20 MB each, and as much in the backups, which share the unchanged files. RG-24 bounds the extracted text, not the disk: it does not apply.

## Vocabulary

No new term. **Couverture** (`cover`) now also names the small copy of a captured image; its row in the glossary says « pour un lien » and is corrected. **Image** (`asset`) stays the file captured, **Copie de l'image** the one sent to the AI.

## Folders touched

- `backend/internal/store` (`covers.go`), `backend/internal/extraction` (`coverlook.go`, `night.go`), `backend/cmd/hippo` (`covers.go`, `turn.go`, `main.go`, `analysis.go`). `imagecopy`, `framegrab`, `capture`, `analysis` and `httpapi` do not change.
- `api/openapi.yaml`, descriptions. `app/src/features/covers`, one test.
- Migration: no. Prompt or fiche schema: no. Conventions: « Fichiers des images » and « Processus enfants » of `docs/dev/conventions-backend.md`.

## Decided alone

1. The floor of 200 pixels holds for captured images (D2).
2. 20 images a night, apart from the 20 links, before them (D5).
3. A copy that fails by its time or its memory is not tried again, as for a link.
4. The large children take turns, in `cmd/hippo` (D4).

## Risks / Trade-offs

- [A portrait screenshot is soft on the largest cards: 368 pixels wide, drawn over about 1,100] → the cover of a reel is close to that already; the fiche has the original. A larger copy is a change of RG-147.
- [A tall screenshot keeps its pattern for good] → said to Ghislain. Lowering the floor later means deleting the `none` rows of the images, in a migration.
- [A photo in Display P3 comes out slightly less saturated: the colour profile is ignored] → as in the copy sent to the AI.
- [Many photos captured at once hold back a link captured after them] → seconds each; the photos themselves are readable at once.
- [Unverified: the time of a JPEG or a PNG of 48 megapixels on the NAS] → the HEIC, the slowest on the Mac, took 4.5 s of its 30 there. The first night's log lines (`item cover`, `duration_ms`) say it.
