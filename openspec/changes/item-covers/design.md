# Design

## Numbers to check before the merge

Reserved, not final: migration **00032**, contract **0.25.0**, **ADR-0054**, **RG-147**, story **E10-04**. `main` holds 00031, 0.22.0, ADR-0050 and RG-141; other changes in progress hold the numbers between. They are settled against `main` and the open pull requests just before the merge (task 8.3).

The migration was reserved as 00034, but a test refuses a gap in the numbers, so it is 00032 on this branch. To renumber it: rename `00032_item_covers.sql`, then change `itemCoversVersion` (`migrations_item_covers_test.go`), `latestVersion` (`migrations_palette_test.go`) and `beforeItemCovers` (`httpapi/covers_test.go`). The number is also written in `docs/spec-v1.md` (« item_covers »), in this file (the two paragraphs of this section, D1), in `proposal.md` (Impact) and in `tasks.md` (1.2). A number used twice fails the tests. A number **lower** than one already applied on the NAS would be refused by goose at the start: the last merged takes the highest.

The offline copy of the app is version **10** on this branch (D9); `main` and the open branches hold 9 on 22 December 2026. If another change takes 10 first: move the entry of the covers after its own in `MIGRATIONS` (`offline/schema.ts`) and raise `SCHEMA_VERSION`, the only place that writes the number; then `asVersion9`, named as its neighbours after the version it goes back to, takes the next number (`olderCopy.ts`, its test, `offline/covers.test.ts`, `docs/dev/testing.md`).

## Context

- `internal/extraction.Worker` reads one link at a time in one goroutine: page downloaded by `fetcher`, read in a child process of 48 MiB, then `store.WriteExtraction`. `readMeta` ignores `og:image`.
- `fetcher` already has `modeCover`: any body streamed to a nameless file, 8 MiB (`MaxCoverSize`), https-only redirects, free space checked, address policy on every connection. `reel.go` uses it for the cover of a reel without video.
- `internal/imagecopy` makes a JPEG copy in a bounded child (`hippo copy-image`); its limits are given by the caller, up to its constants. It reads JPEG, PNG, WebP and HEIC, turns upright, flattens transparency on white (`scale.go`), never enlarges, writes no metadata.
- `assets` rows are read by two paths that take **every** asset of an item: the request to the AI (`analysis`, `writeImage`) and the export.
- `GET /api/assets/{asset_id}` serves a file to its owner with an immutable cache header; the app loads it with `assetSource` and `force-cache`.

## Goals / Non-Goals

Goals: one light image per link, taken once, never in the way of an extraction, never sent to an AI. Non-goals: in proposal.md.

## Decisions

### D1. A table of its own, `item_covers`, not `assets`

A cover stored in `assets` would leave with the item to the AI (RG-12) and into the export (RG-91) unless each reader filtered it: one forgotten filter is a leak. A separate table makes the safe path the default one. `store.Item` and `store.ItemSummary` get `Cover{ID, Width, Height}`, **without its path**: no reader of an item can open the file. The path leaves the store by one function, which only `httpapi` calls.

Alternatives: `assets` with a `role` column (the leak above); columns on `items` (nullable group of six, and the state of the catch-up on every item).

Migration `00032_item_covers.sql`, new, no existing migration touched, no row written, `sync_sequence` untouched (so no item comes again). One row per link looked at:

| Column | Meaning |
| --- | --- |
| `item_id` primary key, `user_id` | composite key to `items (id, user_id)` (RG-90) |
| `outcome` | `kept`, `none` (final), `later` (to try again) |
| `tries` | number of looks, 1 to 3 |
| `looked_at` | ISO 8601 UTC |
| `id` unique, `path`, `width`, `height`, `size_bytes` | the file, a ULID as an asset; all set if and only if `outcome = 'kept'` (`CHECK`) |

`STRICT`. No row: never looked at.

### D2. The address comes from the page already read

`outcome` and the answer of the reading child get `cover`, a raw address, filled on a success status only:

- **web page**: first usable of `og:image`, `og:image:url`, `og:image:secure_url`, `twitter:image`, `twitter:image:src`; resolved against the final address of the page; `data:`, any scheme but http(s) and an address that leads to the page itself (`#`, `?`, its own) ignored; http asked in https; 2,048 characters at most. In `readMeta`, so a paywall page (RG-23) has it too.
- **reel or post**: `display_url` of the embed page (`reelMedia`, already decoded), with or without caption; when the embed page gives none, the `og:image` of the page asked for the text. The image of a login page is never taken.
- **YouTube**: the widest of `videoDetails.thumbnail.thumbnails` in the player data already read. The shape is the one of the fixture `pagestest/video.go`; **unverified** on a real page. A page without player data falls back on its `og:image`; oEmbed is not asked for an image.

A candidate that fails is not followed by the next one: one request per link.

### D3. When: after `WriteExtraction`, in the same goroutine

`extract` writes the item, then looks at its cover before the next item. The extraction is never delayed; the next one waits a few seconds at most (5 s of download, 10 s of copy). The write that keeps a cover advances `change_seq` and `updated_at`, as `WriteScreenOutcome` does; `none` and `later` change nothing the `Item` answers and advance nothing.

| What happened | Row |
| --- | --- |
| Copy kept | `kept` |
| No address, refused address, status, timeout, too heavy, unreadable, too small, memory | `none` |
| `reasonNetwork`, `reasonStorageUnavailable`, a child that cannot start, Instagram's refusal (`429`; the login page for a reel or a post; a `429` on the image of a reel too) | `later`, `none` at the third try |
| Stop, crash | none: the night takes it |
| The two cases above for a kept article (`rss`) | `none`: the night never asks its page (D7), so a `later` would stay for good. A crash leaves no row, and changes nothing either |
| The login page for any other link of Instagram, a profile for one | `none`: it shows them to its members only. A shared link (`/share/reel/…`), which the code does not know for a reel, follows this row: accepted, one look instead of three |

### D4. Network policy

`modeCover` as it is: `PublicAddress` on every connection (RG-27), 10 redirects, https, no proxy, no cookie, no `Referer`, 5 s, 8 MiB, free space. `Accept: image/jpeg,image/png,image/webp;q=0.9`: a site that negotiates does not answer AVIF, which Hippo cannot read. The type declared is not trusted: `imagecopy` recognises the bytes.

### D5. What is kept

A second `imagecopy.Copier`, in the same child command, with its own limits: longer side **800**, quality **80**, output **300 KiB**, **8 million pixels**, memory **48 MiB**, 10 s. `imagecopy` does not change. The limits are `extraction.CoverLimits()`.

- 800 pixels: sharp as a thumbnail, slightly soft at the full width of an iPhone (about 1,200 pixels). Doubling the side would triple the weight.
- 48 MiB: the copy takes the place of the reading child, which is over by then in the same goroutine. The budget of ADR-0038 (service, one reading child, one copy child of 256 MiB) is unchanged. An image that needs more (a large progressive JPEG or 16-bit PNG, see the measures) gives no cover.
- **Useless image**: the shorter side of the copy under **200** pixels. One rule refuses the one-pixel logo, the favicon and the banner flatter than 4:1.
- Weight: 30 to 90 KB on the images below. They are drawn by code, not photos: the weight of real covers is **unverified**.

Measured on 22 December 2026 on a Mac (Apple M4 Max, arm64; not the NAS), `go test -tags noasm -run '^$' -bench CoverCopy -benchtime 5x ./internal/extraction/`. « Held » is the highest memory the Go runtime of the child held, the one its limit of 48 MiB bounds; « resident » is the peak of the whole process.

| Image | Copy | Held | Resident | Time |
| --- | --- | --- | --- | --- |
| JPEG 1200 × 630 | 32 KiB | 11 MiB | 22 MiB | 27 ms |
| JPEG 1200 × 630, strong grain | 88 KiB | 11 MiB | 22 MiB | 35 ms |
| JPEG 1080 × 1920 | 33 KiB | 11 MiB | 23 MiB | 39 ms |
| JPEG 1280 × 720 | 34 KiB | 11 MiB | 23 MiB | 29 ms |
| JPEG 3264 × 2448 (8 Mpx) | 37 KiB | 21 MiB | 32 MiB | 96 ms |
| PNG 3264 × 2448, 8 bits | 37 KiB | 41 MiB | 52 MiB | 267 ms |
| PNG 3264 × 2448, 16 bits | refused | - | 19 MiB | 17 ms |
| progressive JPEG 1600 × 1200 (2 Mpx) | 39 KiB | 22 MiB | 32 MiB | 43 ms |
| progressive JPEG 2400 × 1600 (4 Mpx) | 35 KiB | 37 MiB | 48 MiB | 71 ms |
| progressive JPEG 3264 × 2448 (8 Mpx) | refused | - | 63 MiB | 19 ms |

So the 8 million pixels hold for a baseline JPEG and an 8-bit PNG; a progressive JPEG passes at 4 million and not at 8. Accepted: the images made for sharing are about 1200 × 630. A refusal by memory gives `none` and the worker goes on (tested).

### D6. Files, deletion, backup, export

- `DATA_DIR/assets/<user_id>/<id>.jpg`, beside the images. `extraction` declares `CoverFiles{Keep(ctx, userID, id, r) (path, error); Remove(path) error}`; `cmd/hippo` gives it over `assetfs`, which a new `depguard` rule, `extraction-knows-no-file-store`, keeps out of `extraction`, with `internal/analysis`.
- The file is committed first, then `store.KeepCover` writes the row if the item of that user is live. Not written: the file is removed. A crash between the two leaves an orphan, removed at start-up: `AssetPaths` returns the covers too.
- `DeleteItem` deletes the row and returns the path with those of the assets; the purge finds nothing left.
- Backup: unchanged, it copies the folder and links what did not change. Export: unchanged, it reads `assets` only.

### D7. Links already there: a slow catch-up

Yes, because without it the lists would stay without images for all that Ghislain already kept. Bounded so that it is never noticed:

- **2:15**, Paris time, constant, by `schedule.Run`: the runbook keeps the NAS awake from 2:00 to 4:30 only, and at 0:30 it could sleep every night. Between the batch (2:00) and the backup (3:00); the update is at 4:00. `schedule.Run` only wakes the extraction worker, which does it in its own goroutine: no second child, and before each link it first empties the queue of captures.
- **20 links a night, 5 of them on Instagram**, all users together, 10 s between two. At worst 50 s a link, about 17 minutes in all: over by 2:32, before the backup. Two requests per link: **40 a night** and their redirects. 200 links take 10 nights.
- `store.LinksWithoutCover(ctx, userID, night, after, limit)`, where `night` is the start of the night, so that no link is looked at twice in it: `kind = 'link'`, live, not `queued`, not `link_only`, source other than `rss`, no row or `later`; ordered by `tries`, then newest first. `later` goes behind the rest, so a dead link never blocks the head of the list.
- Kept news (`rss`) is left out: its page may be loaded only after its `robots.txt` (RG-125), three requests for one image.
- One page per link, read by the existing readers, only `cover` used: the embed page alone for a reel, the video page alone for YouTube, no fallback on a second one. HTML only: a PDF is not downloaded.
- Three failures of the NAS in a row (its network, its disk, a child that cannot start) end the night; a refusal of Instagram ends Instagram for the night. The login page is a refusal for a reel or a post only: a profile is given up, and the turn goes on. It counts among the 5, since Instagram was asked.
- **The reels of the night go first.** Nothing is asked to Instagram while a reel or a post of any user waits for its extraction or for the batch (`store.WaitingLinks`, read before each link): a refusal brought about here would cost it its caption, its voice or its screen that night. The links of Instagram are then passed over until the next night, the others go on. No signal between the analysis and the extraction: the status of the items says it, whatever the hour of the batch and the clock changes. The price: as long as reels wait for days (no key for the AI, budget of the month reached, batch that does not leave), the links of Instagram wait too. Taking them after the end of the batch instead would need such a signal, and a night that waits for it.
- The queue is read again after each pause: a link deleted meanwhile is never asked. A night that comes while the worker waits after an outage runs at once.
- A missed night (NAS off) is not caught up.
- **Clock changes** (`schedule.Daily`, tested in `cmd/hippo/covers_test.go`): in March 2:15 does not exist and the night runs once, at 3:00; in October it exists twice and the night runs once, at the first. In March the batch, the catch-up and the backup thus start at the same instant. Harmless: the backup copies the database before it lists the files, so a cover kept meanwhile is at worst a file without row in that backup, removed at the start after a restore; and the night is over by 3:17, before the update.
- **Memory, beside the batch** (ADR-0038, 384 MiB): the batch runs under one lock and starts its children one at a time, the largest being the copy of an image (256 MiB; `grab-frames` 160, `extract-page` and `copy-sound` 48). The worker has one child at a time too, reading or copying a cover, 48 MiB each. So at most one child of each side, as by day when an analysis is asked during an extraction: 80 MB for the service, 256 and 48 MiB, the sum ADR-0038 was sized on, without margin. What is measured is lower: 289 MiB for the container with the heaviest image (a PNG of 48 million pixels, docs/spec-v1.md). A copy refused for its memory was seen at 63 MiB resident for an instant, over its 48 (D5): 289 + 63 still holds. The two together were **not measured** in the container. If memory lacks, the kernel kills the largest process, the copy of the image, and its item leaves without it (ADR-0038).

### D8. Contract `0.25.0`

- `Cover {id, width, height}`, all required. `Item.cover` and `ItemSummary.cover`, required, `anyOf: [{$ref: Cover}, {type: "null"}]`.
- `getAsset`: no new operation. Its description says that it also serves the cover of an item, a reduced copy made by Hippo; same authentication, `404` and cache header. Its `404` now carries `Cache-Control: no-store`, for an image as for a cover: the iPhone keeps a `404` that says nothing, and answers it again once the image is there. `store.ServedImage(ctx, userID, id)` looks in both tables with `user_id`, and replaces `Store.Asset`, which had no other caller.
- Generated names do not collide (`ScreenOutcomeCover` is a constant, `Cover` a type): checked with `make generate`.

### D9. The app: React Native's `Image` and the system's cache

One component, `features/covers/CoverImage`: the icon of the kind on the `background` colour (`surface` on the fiche, whose screen is already `background`: the frame would not be seen), the image over it once loaded (`resizeMode="cover"`), hidden from VoiceOver. A cover that does not load leaves the icon: same size, no jump, no message. It is asked again after the next sync that succeeds, as `ItemImage`: one hook for both, `offline/useFailedImage`, which keeps a failure with the date of the last sync that had succeeded and forgets it when that date changes. A sync that leaves `offline` was not enough: after a short cut or a `500` the state never goes there, and the icon stayed until the app was closed. `CoverImage` takes a cover or null and decides alone what shows without one (nothing today) and without its image (`WithoutImage`), for the redesign to take over.

- Card of Aujourd'hui: right of the title and of the line under it, 64 points (`sizes.row`). Row of the Bibliothèque: at the far right, 44 points (`sizes.target`); the icon of the category stays at the left and titles stay aligned. Neither at the accessibility text sizes.
- Fiche: above the header, full width, `aspectRatio = max(width / height, 16 / 9)`; not pressable. The frame is laid out before the image comes, so the reading position (RG-76) does not move.
- A cover a sync brings to a fiche already open would push the text down by its height, on an app reopened in the morning after a night of covers. `fiche/useSteadyCover` keeps the cover the fiche had when there was first something to read; the new one shows at the next opening. Before there is a fiche to read, it shows at once.
- A fiche begun before its cover came resumes a little higher in its text: the position is a part of the whole scroll (RG-75), which the cover makes longer. At most the height of the cover, about ten lines, once. The other way round, see the risks.
- `summaryOf` copies `cover`; `coverOf` reads it as null when absent (older copy or server).
- **The copy takes a new version** (first written here as unchanged). The NAS updates itself at night, the app when Ghislain installs it. Meanwhile the older app stores the covers in the items it syncs and leaves them out of the summaries its lists read, and the server never brings those items again: their cards and rows would stay without cover for good. Its entry copies the member from the item to its summary, in the next copy of an interrupted full sync too. No full sync, no request.

**Offline copy: the system's cache**, as for captured images (ADR-0018): no code, no capacity of ours, in `Library/Caches`, bounded and emptied by iOS. `force-cache` is `NSURLRequestReturnCacheDataElseLoad` (`react-native` 0.88.2, `React/Base/RCTConvert.mm:132`), on the shared `NSURLCache` (`Libraries/Network/RCTHTTPRequestHandler.mm:93`). Its default size is 20 MB on disk on macOS 27.2 (measured with `URLCache.shared`); on iOS it is **unverified**. At 60 KB each, about 300 covers.

What is lost without `expo-image`: no size of our own, no covers fetched ahead (one never seen online is an icon offline), no fade nor blurred placeholder, no separate decoded cache for long lists. If the art direction needs them, `expo-image` is then proposed to Ghislain with its reason. A file cache of ours over `expo-file-system` was refused: about 150 lines and an eviction to maintain, for what that library does.

### D10. What holds the guarantees

- **RG-12**: `internal/analysis` has no way to a cover (no path in `store.Item`, D1). Proven from the capture to the services: a private and a public link with covers, a night and an immediate analysis, every byte the fake services received searched for the bytes, the id and the address of the covers. Same shape as `TestPrivateReelIsNeverLookedAt`. Two barriers hold: the cover is not among the images of its item, and a request holds images for an item of kind `image` only. With a cover put in `assets` the first one alone fails, and the test with it; with the second one removed too, the image is seen in the request itself. The search of the bytes of the file is not enough alone: an image is copied again before it leaves. The second barrier alone has its own test, `TestOnlyAnImageItemSendsItsImage` in `internal/analysis`: a link given an asset leaves without image, red once the condition on the kind is removed. The images the screen service receives are counted: the 12 frames of the video and nothing more, red once a kept cover is added to them.
- **RG-90**: `user_id` in every query of `item_covers`, the composite key in the database, `404` for another user; the isolation sweep gets a cover in its fixtures. `AssetPaths` stays the maintenance exception already documented.
- **RG-81**: no call to an AI, nothing to check.
- **Logs**: `item_id`, `outcome`, `reason`, `http_status`, duration. Never an address, a host, a title nor a path.

### D11. Reach of the change

`backend/internal/extraction`, `store`, `httpapi`, `editing`, `cmd/hippo`; `app/src/features/covers` (new), `today`, `library`, `fiche`, `offline` (a new version of the copy). No change in `imagecopy`, `assetfs`, `analysis`, `backup`, `export`. `ItemCard` and `ItemRow` are also in reach of the redesign: whoever merges second takes the other's version.

## Vocabulary

« Couverture » (`cover`) exists in the glossary for the image Instagram gives for a reel. Its sense widens to **the image Hippo keeps for a link**; the picture read alone when a reel has no video is « la couverture donnée par Instagram ». « Image » (`asset`) stays a captured image. The night work has no name shown to the user; in the code, `catchUp`.

## Texts for docs/metier.md

New rule, in « Extraction », after RG-104:

> - **RG-147** — **Couverture d'un élément.** Pour un lien, Hippo garde une image, sa couverture : celle que la page annonce pour son aperçu, celle qu'Instagram donne pour un reel ou une publication, la vignette d'une vidéo YouTube. Il la prend une seule fois, juste après l'extraction, sans la retarder et sans IA, avec les mêmes interdits que pour une page (RG-27). Il n'en garde qu'une petite copie faite par lui, 800 pixels au plus et sans métadonnées, jamais l'original. Une image illisible, trop lourde ou trop petite pour servir (un logo d'un pixel, une bannière fine) n'est pas gardée. Sans image, Hippo n'insiste pas : l'élément n'a pas de couverture. Une image capturée est déjà l'image de son élément. Un élément privé a sa couverture comme un autre ; aucune couverture, privée ou non, ne part à l'IA (RG-12). Elle est supprimée avec son élément (RG-79) et sauvegardée avec les images (RG-98). Les liens gardés avant cette règle reçoivent la leur peu à peu : 20 par nuit au plus, dont 5 chez Instagram, les plus récents d'abord, une seule fois chacun, ou trois si le réseau manque ou si Instagram refuse ; rien d'autre de l'élément ne change. Un lien seul (RG-125) n'en a pas, et une nouvelle gardée avant cette règle n'est pas redemandée. Hors ligne, une couverture déjà vue reste visible tant que l'iPhone la garde ; sinon l'icône de l'élément la remplace, sans message. *(Ajoutée le 22 décembre 2026 avec Ghislain.)* Pour un lien neuf aussi, si Hippo s'arrête, si le réseau manque ou si Instagram refuse, il la cherche de nouveau la nuit, trois essais en tout. Une nouvelle gardée n'est cherchée qu'une fois : ces cas la laissent sans couverture. Une page qu'Instagram ne montre qu'à ses membres, un profil par exemple, n'est pas un refus : son lien reste sans couverture. *(Précision du 22 décembre 2026.)*

Added at the end of each rule, except where said:

> - **RG-23** : « image d'aperçu » devient « image d'aperçu, selon RG-147 ». *(Précisée le 22 décembre 2026 avec Ghislain : la couverture.)*
> - **RG-63** : Seconde exception : pour un lien gardé avant RG-147, sa page est redemandée une fois, la nuit, pour sa couverture seulement ; son contenu et sa fiche ne changent pas. Une réanalyse ne redemande jamais la couverture. *(Complétée le 22 décembre 2026 avec Ghislain : la couverture.)* Pour un lien neuf, si Hippo s'arrête, si le réseau manque ou si Instagram refuse, il la cherche de nouveau la nuit, trois essais en tout : sa page est alors redemandée, pour elle seulement (RG-147). *(Précision du 22 décembre 2026.)*
> - **RG-91** : La couverture d'un lien (RG-147) n'est pas exportée : l'export contient les images capturées. *(Complétée le 22 décembre 2026 avec Ghislain : la couverture.)*
> - **RG-92**, après la phrase sur la page d'intégration d'Instagram : Elle demande aussi la couverture de l'élément (RG-147) au site qui l'héberge, qui peut être un autre que celui de la page ; rien sur l'utilisateur, ni l'adresse de la page, ne lui est envoyé. *(Complétée le 22 décembre 2026 avec Ghislain : la couverture.)*
> - **RG-107** : « jamais les images ni la vidéo » devient « jamais les images tirées de la vidéo ni la vidéo ; la couverture gardée pour l'élément suit RG-147 ». *(Précisée le 22 décembre 2026 avec Ghislain : la couverture.)*

## Decisions taken alone

Ghislain decided: keep the image of the page or the cover of the reel; none found, no insisting. The rest is mine, to be told to him:

1. The catch-up of the links already there, and its bounds (20, 5, three tries). Its time, 2:15, was set by the main session from the hours the runbook keeps the NAS awake.
2. Private links have a cover too, catch-up included: their page is asked once more, and their image to its host.
3. Covers are not exported.
4. 800 pixels, JPEG, 300 KiB, 200 pixels for the shorter side.
5. The thumbnail of a YouTube video, which his sentence does not name.
6. Kept news of before the change left without cover.
7. A cover never refreshed: neither by a new analysis nor by sharing the link again.
8. The places in the app: right of the title, far right of the row, 16:9 at most in the fiche; nothing at the largest text sizes in the lists.
9. The system's cache rather than ours.
10. A cover that comes while a fiche is read waits for its next opening.
11. A kept article whose cover fails on the network or a stop is left without cover: its page may not be asked by night.
12. The covers of Instagram wait while a reel waits for its extraction or for the batch.

## Risks / Trade-offs

- [A site's generic image (its logo, the same on every page) is kept as a cover] → accepted: telling it apart needs comparisons between items. The 200-pixel rule takes the smallest only.
- [The host of an image learns that the NAS asked for it, private links included] → no cookie, no referrer, no id. The same as opening the page once.
- [Instagram blocks the NAS because of the catch-up] → 5 a night, 10 s apart, stop at the first refusal, none while a reel waits for the night (D7). What remains: a refusal that lasts until the reels of the next day, or an analysis asked by hand at that hour. The captions of new reels matter more: if refusals are seen in the logs, lower the 5.
- [An image made to attack a decoder] → decoded in the bounded child, in Go, never in the service.
- [A cover asked over http only] → lost: https only.
- [Two sync answers for a new link: extracted, then its cover] → one more small answer; the alternative delays the extraction.
- [The system's cache keeps the cover of a deleted item until iOS evicts it] → already true of captured images (docs/spec-v1.md, Hors ligne).
- [Covers share the system's cache with the captured images: a long list scrolled once can evict one, which then says « Image disponible avec le réseau » offline] → accepted: the image comes back with the network. How many covers it takes is not measured: 30 to 90 KB each on images drawn by code, unverified on real ones. A cache of our own is `expo-image`, with the art direction (D9).
- [Two iPhones, one still on the older app: a position recorded under a cover resumes a little lower on the one that shows none, so a few lines can be skipped] → at most the height of the cover, about ten lines, and only until that iPhone has the new app. Accepted: a position kept in points would not fit another text size.
- [Disk of the NAS] → 300 MB at the very most for 1,000 links, 60 MB expected; as much again in the backups, which hard-link unchanged files.

## Migration Plan

Forward only. On the first start: an empty table, no item brought again; new links have covers at once, the others from the next night. Going back to the version before is the restore already described (RG-98, ADR-0040); the files left are orphans, removed at its start-up.
