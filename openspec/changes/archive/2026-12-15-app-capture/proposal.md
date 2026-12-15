# Proposal

Backlog story: **E5-05 — Capture in the app**, the last large feature of the V1. It also closes what E2-04 (`capture-image`, 2026-10-27) and E5-04 (`item-fiche`, 2026-12-07) left to it: the image size checked before sending, and the capture made offline, queued and replayed.

Rules: RG-01, RG-02, RG-03, RG-04, RG-05, RG-06 (made precise), RG-07, RG-08, RG-09, RG-10, RG-11, RG-12, RG-15, RG-38, RG-90, RG-92, RG-102 · ADRs: ADR-0012, ADR-0014, ADR-0016, ADR-0017, ADR-0018, ADR-0027, ADR-0033, ADR-0036.

## Why

Today a capture only comes from the iOS share sheet: an idea, a note dictated in the metro or a photo found later in the library cannot be captured from Hippo itself, and the share extension refuses to keep anything offline (RG-06). The app already has a local queue of writes replayed when the server answers (RG-102); the capture is the one write it still lacks.

## What Changes

- **Capture button (＋)** at the top of every tab, beside « Réglages » (decided with Ghislain on 2026-12-03). It opens the **Capture** sheet above the tabs.
- **Capture sheet**: three forms, « Lien », « Note », « Image ». A link is pasted or typed and checked as an `http` or `https` URL (RG-02); a note is written or dictated with the iOS keyboard; an image is chosen in the photo library through the iOS picker, which shows the whole library and gives the app only the chosen photo, without any permission prompt (decided with Ghislain on 2026-12-08). A link and an image take an optional « Note (facultative) » (RG-03). The « Privé » switch is off by default (RG-10). Text is trimmed (RG-09); « Enregistrer » is not offered for an empty note or an invalid link.
- **Image format, as the share extension** (decided on 2026-12-08, Q2): the original HEIC, PNG, WebP or JPEG is sent as the picker gives it, metadata included (only the copy sent to the AI is stripped, RG-38). Shown as « Image · HEIC · 2,4 Mo ». Any other format (GIF, BMP, RAW) is refused in the sheet, « Format non pris en charge » (decided on 2026-12-15, Q8): converting it, as the extension does, would need a second native dependency.
- **Sizes checked before anything is queued** (RG-02, inherited from E2-04): an image of 20 MB at most (20 × 1 048 576 bytes), a link or note body and a capture note of 1 MB at most, and a whole image body under the server's 21 MB. Beyond, nothing is queued and the sheet says « Image trop lourde » or « Texte trop long » with the size: a capture that the server would answer `413` is never queued, so never replayed without end.
- **Every capture goes through the queue** (decided on 2026-12-08, Q3): « Enregistrer » writes the capture to the local queue with a **capture id** (ULID) drawn at that moment, closes the sheet at once, online or not, and asks a replay. The replay sends `POST /api/items` with `source: manual` and that `client_id`; a capture sent twice never creates two items (RG-08). Offline, it leaves when the server answers again (RG-06).
- **Captures to send** (« À envoyer », decided on 2026-12-08, Q4): a block at the top of Aujourd'hui and of the library lists the captures the server has not accepted yet, one line each (form icon, URL, first line of the note, or « Image · HEIC · 2,4 Mo »), with their state: « Pas encore envoyée », « Envoi… », « Refusée », or « Envoyée » between the server's answer and the sync that brings the item. A line does not open; it is in no search, filter nor count. A capture leaves the block once the sync brings its item, which then shows as an ordinary card.
- **A capture the server refuses is kept** (RG-06 made precise with Ghislain on 2026-12-08, Q5): marked « Refusée » in the block with the server's reason, with « Copier le lien » or « Copier le texte » and « Retirer ». « Retirer » is also offered on a capture not sent yet, after a confirmation. Any `4xx` but `401`, `408` and `429` refuses it, `404` included; without a usable answer (`401`, `408`, `429`, `5xx`, no answer), the capture is kept and sent again later, like an item write.
- **The image waits next to the queue** (decided on 2026-12-08, Q6): a copy of the chosen photo in `Library/Caches`, out of the iPhone's backups (RG-92). If iOS empties that folder for room, the capture is lost and the app says so once; the original stays in Photos. The text of a link or a note waits in the queue itself. Captures not sent yet are lost, like the item writes, when the app is rebuilt with another token or server (decided on 2026-12-15, Q9): a capture never leaves under another token (RG-90).
- **A duplicate link is said once** (decided on 2026-12-08, Q7): when a link answers `200` at its first sending, or with an item that was there before the capture (RG-04), the app says « Déjà dans Hippo », with « Ouvrir » to the existing item when the copy holds it; its note was appended (RG-04), and a capture marked « Privé » made it private (RG-15). A later `200` (a capture sent again after a lost answer, or after the app was killed while sending) says nothing (RG-08): the alert is never wrong (as long as the NAS's clock does not go back), at the price of a duplicate left unsaid when it was captured offline and its item had not been synced yet.
- **The queue moves to version 2**: a new kind of row, a capture, which names no existing item; a queue of version 1 is migrated, its pending item writes kept, where the app today empties a queue of another version.
- **New dependency `expo-image-picker`** (the SDK's version), for the photo library; accepted by Ghislain on 2026-12-08 (Q1).

Mockups: `mockups.md` and the HTML mockups, validated by Ghislain on 2026-12-08.

## Capabilities

### New Capabilities
- `capture-screen`: the Capture sheet: its button, its three forms, the private switch, the checks before queuing, the image chosen and its format, what it says, and the « À envoyer » block with its actions.

### Modified Capabilities
- `offline-writes`: the queue also holds captures (version 2): queued with their capture id, replayed as `POST /api/items`, kept when refused, dropped when their image is gone, a duplicate said once.
- `app-shell`: every tab shows the capture button (＋), which the requirement « Réglages opens from every tab » excluded until E5-05.
- `today`: the « À envoyer » block, at the top, before « Revue de la nuit ».
- `library`: the « À envoyer » block, at the top of the list, outside the search, filters and counts.

## Non-goals

- Several images in one capture, a video, a file from Files (a PDF), a capture from the camera: the photo library only, one photo at a time, as the share extension.
- Converting an image to another format; sending while the app is suspended (an upload cut in the background starts again).
- Detecting a duplicate link before sending (it would copy the URL normalisation of RG-05 into the app); editing a capture once queued; capturing to a chosen category or with tags.
- Any change to the share extension, to the backend, to `api/openapi.yaml`, to the prompt or to the fiche schemas.
- Animations and haptics beyond what iOS gives (E5-10).

## Impact

- **AI cost**: none. A capture is analysed by the nightly batch like any other; the app never asks an analysis.
- **Private items**: a capture marked « Privé » is sent with `is_private: true` to the NAS only, and never to the AI (RG-12, enforced by the server). Its text and image wait on the iPhone's caches only, out of the backups (RG-92), and are never logged.
- **Persisted data**: the queue file moves to version 2 (a `captures` table, the item writes kept); a folder of queued images in `Library/Caches`, each file deleted once its capture is accepted or removed. Nothing on the server changes.
- **API contract**: none (`POST /api/items` already takes JSON or multipart with `client_id` and `source: manual`).
- **Prompt and fiche schemas**: none.
- **Dependencies**: `expo-image-picker` (native module): `make build-ios-sim` and a run on the iPhone 18 Pro simulator before the pull request.
- **Code**: `app/src/app/capture.tsx` (new route), `app/src/features/capture/` (new), `app/src/features/offline/` (queue version 2, replay), `app/src/features/today/`, `app/src/features/library/`, the tab headers. **Docs**: `metier.md` (RG-06 made precise, accepted by Ghislain on 2026-12-08 and 2026-12-15), glossary (« capture à envoyer »), `spec-v1.md` (Capture, File d'écritures), `conventions-app.md` (the native upload of an image, the queued files, the picker), backlog.

User QA: yes, deferred to the grouped QA session decided by Ghislain (it does not hold the merge).
