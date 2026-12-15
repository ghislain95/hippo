# Design

## Context

See proposal.md for why and what, `mockups.md` for the validated screens (C1 to C9). Today the queue (`app/src/features/offline/queue/`, `hippo-writes.db`, version 1) holds writes of existing items only; `openQueue` drops a queue of any other version (`queueSchema.ts`); `Replayer` (`replay.ts`) sends `PATCH` and `PUT /progress`, bounded at 15 s, drops a `404` silently and reports the other refusals to `ReplayRefusals`. The contract's `createItem` already takes everything a capture needs. The share extension (Swift) has its own, separate capture code (ADR-0036).

An adversarial pass by `architect` (2026-12-08) raised fifteen objections; each is resolved below (A1 to A15 in the decisions).

Touched: `app/src/app/capture.tsx`, `app/src/app/_layout.tsx`, `app/src/features/capture/` (new, the screens), `app/src/features/offline/` (`captures.ts`, `captureReplay.ts`, `useCaptures.ts` new, `queue/`, `replay.ts`, `sync.ts`), `app/src/features/navigation/TabStack.tsx`, `app/src/features/today/TodayScreen.tsx`, `app/src/features/library/LibraryScreen.tsx`, `app/src/api/upload.ts` (new), `app/src/testing/` (fakes), `app/app.config.ts`, `app/package.json`. No Go package, no `api/openapi.yaml` operation or schema (`createItem`, `LinkCapture`/`NoteCapture`/`CaptureImageRequest` used as they are), no server migration, no prompt nor fiche schema, so no eval.

`user_id`: the server sets it from the token; the queue is bound to the token's fingerprint (D8). Private items: `is_private` is sent with the capture and the server never sends a private item to the AI (RG-12); the app calls neither `analyze` nor `retry` for a capture. Budget: a capture costs nothing; the nightly batch checks it (RG-81).

## Goals / Non-Goals

**Goals:** one path for every capture, online or not; no loss that is not said; every scenario testable in jest on the real queue, copy, engine and HTTP client, with fakes at the native boundaries only (picker, file system and its upload, clipboard).

**Non-Goals:** a background upload that survives the app's suspension; a progress percentage; sharing code with the Swift extension.

## Decisions

### D1. The captures are a second table of the same queue, version 2 (A1)

`captures(seq INTEGER PRIMARY KEY AUTOINCREMENT, client_id TEXT UNIQUE, kind 'link'|'note'|'image', body TEXT, image TEXT NULL, size INTEGER NULL, captured_ms, attempted INTEGER 0|1, accepted_ms NULL, item_id NULL, known_ms NULL, refused_status NULL, refused_detail NULL)`, STRICT. `body` is the JSON of the contract's members, `client_id` and `source` included, built once at the capture and sent as is; for an image it holds the text members only, and `image` its format (`heic`, `png`, `webp`, `jpeg`), from which the file name and the MIME type follow.

`openQueue` gets the migration list of the copy (`schema.ts`, `openCopy`): an older version is migrated in one transaction, a newer one or a failed migration is recreated. v1 → v2 creates `captures` and touches no write. An older build that meets a v2 queue still drops it (limit already accepted in RG-102).

The table has its own class, `queue/CaptureQueue.ts`, beside `WriteQueue` on the same file and the same chain of writes (`Stores` is `{ db, queue, captures }`): a capture never changes once queued, where a write is replaced and merged.

The engine's code stays in `features/offline/`, its images and ULID in `queue/`: the screens of `features/capture/` import the engine, never the reverse, so there is no cycle between the two folders. The screens use `useCapturesToSend()` and `useCaptureActions()` (`useCaptures.ts`), `engine.onCaptureNotice`, and the types of `captures.ts`.

Alternative rejected: a third file `hippo-captures.db`. It avoids the migration, but the engine would open, bind, empty and fail three stores together, and the backlog asks to reuse the queue.

### D2. The capture id: ULID from the clock and SQLite's randomness (A13)

No API of the app's runtime gives safe randomness, and `expo-crypto` would be one more dependency. The 80 random bits come from `SELECT hex(randomblob(10))` on the queue, just before the insert: an image needs its id first, its file being named after it, and the `UNIQUE` column refuses a collision. The 48 time bits come from the engine's clock. The id needs to be unique for one user, not secret. Encoding is a pure function (`ulid.ts`), tested on the extension's example (`01M7A5K280` for 2026-11-13T10:00:00Z).

### D3. Sending: the same replayer, with its own rules for a capture (A2, A3, A12)

`Replayer.runOnce` sends the item writes first, as today, then the captures that are neither accepted nor refused, by `seq`. Writes first: they are small, and a 20 MB image must not hold back a pin. Answers for a capture: `2xx` accepted (its `item.id` kept); `401`, `408`, `429`, `5xx`, any status outside `2xx` and `4xx`, no answer or the bound reached: the run stops, everything kept; any other `4xx`, `404` included: refused, status and `detail` stored, the run goes on. A `2xx` whose body holds no item id is a capture accepted without an id. A refusal of a capture never reaches `onRefusals`. The bound is 15 s for JSON, 330 s for an image, as the extension (the server gives 5 minutes).

An image upload cut by iOS when the app is suspended starts again at the next replay; the capture id makes it harmless (RG-08).

Writing on a capture not sent yet is impossible: a line of the block opens nothing.

### D4. Upload of an image: the native multipart of expo-file-system (A8)

`src/api/upload.ts` sends an image with `File.upload(url, { uploadType: MULTIPART, fieldName: 'image', mimeType, parameters, headers, signal, sessionType: 'foreground' })`. Sources, at expo-file-system 58.0.16: `build/File.d.ts:203`, `build/NetworkTasks.types.d.ts` (`UploadOptions`), and `ios/FileSystemUploadTask.swift:182-225`, which streams the file by 64 KB into a multipart body, with `parameters` as text parts and the file's own name as `filename`: the queued file is named `<client_id>.<ext>`, so the photo's name never leaves.

- `sessionType: 'foreground'`, not the default `'background'`: an iOS background session waits for the network instead of failing, which would hold the replay for 330 s offline (Apple, `URLSessionConfiguration.waitsForConnectivity`: ignored by background sessions, which always wait). Seen on the simulator with the server stopped: the sending fails at once and the line says « Pas encore envoyée »; not seen in airplane mode.
- Two limits of the native side, read in the source. Its foreground session is `URLSessionConfiguration.default` (`ios/FileSystemDownloadTask.swift:205`), whose `timeoutIntervalForRequest` is 60 s without any byte exchanged, and `UploadOptions` cannot change it: on the iPhone, a server silent for 60 s once the image is received ends the sending before our 330 s, which then only bound the whole. The capture is kept and sent again, harmless by its id (RG-08). And the body is first written whole to `Library/Caches/uploads/<uuid>` (`createLocalUrl`), deleted at the end, but left by an app killed while sending: that folder is emptied at launch (D7).
- This is the second exception to « every HTTP call goes through `client.ts` », after `download.ts`; documented in conventions-app.md. Its parameters are typed from `CaptureImageRequest`, so that a change of the contract breaks the build.

Alternative rejected: openapi-fetch with a `FormData` of `{uri, name, type}`. It wraps the body in `new Request` (`openapi-fetch/dist/index.mjs:61-77`), React Native's file part is untyped, and jest cannot prove it.

### D5. « Déjà dans Hippo »: the first sending is recorded before it leaves (A4)

`attempted` is set in its own committed write before the request. Only a link answered `200` whose `attempted` was 0 is a duplicate. Killed while sending, a capture is attempted: its later `200` says nothing. « At most once, never wrong ». Comparing `created_at` with the capture's time is rejected: the clocks of the NAS and of the iPhone differ.

Alone, that rule would leave every duplicate captured offline unsaid, since the first try fails without network and still counts. So each capture also keeps `known_ms`, the newest `created_at` of the copy at the moment of the capture (null for an empty copy): an attempted link answered `200` with an item whose `created_at` is at most `known_ms` is a duplicate too. Both dates come from the server's clock, and an item synced before the capture cannot have been created by it. A duplicate of an item not synced yet at the capture stays unsaid.

The engine publishes a `CaptureNotice` through `onCaptureNotice` (`duplicate` with the item id, whether a note was sent, whether private; or `imageLost`) to `CaptureNotices`, mounted beside `ReplayRefusals`, which shows the alert. A notice given before anyone listens (the launch sweep) waits for the first listener. Several images lost at one launch, or in one replay, give one `imageLost`. « Ouvrir » is offered when the copy holds the item at that moment, and opens it in Aujourd'hui.

*As implemented:* « Ouvrir » is also left out while a sheet is above the tabs. `router.navigate` to a route of a tab would stack a second `(tabs)` over the sheet (seen in jest, expo-router 58.0.34), and dismissing the sheet first could lose what is typed in it (Annotations does not prevent its removal). The sheet that made the capture does not count: on a fast network its answer may come while it is still closing, so the alert waits 400 ms, the time of that closing, before it looks.

### D6. Leaving the block (A5)

The block reads the queue by `useCapturesToSend()` (`useCopyQuery(['captures'])`), hence again at each change the engine announces, and hides an accepted capture whose `item_id` is in the copy. `dropAccepted(startedMs)` drops the accepted captures like the accepted writes. « Envoyée » is a state the mockups did not show: it lasts the few seconds between the answer and the sync the replay asks, or longer when that sync fails. To show at the grouped QA. A private capture says « Privée » before any of its states (« Privée · envoi… »).

### D7. The image files (A6, A7, A9)

- `expo-image-picker` 58.0.10: `launchImageLibraryAsync({ mediaTypes: 'images', quality: 1, preferredAssetRepresentationMode: Current })`. With these three, iOS copies the original file without decoding it (`ios/MediaHandler.swift:131-175`); the picker runs in iOS's own process and asks no permission (`ios/ImagePickerModule.swift:65-67`, `PHPickerConfiguration`). Its config plugin, applied by Expo even when it is not listed, is listed with its three permissions `false`, so that the build declares no photo, camera nor microphone use.
- The format comes from the file's extension (`heic`/`heif`, `png`, `webp`, `jpg`/`jpeg`); the server checks the content (RG-02). Any other is refused in the sheet (Q8).
- The size is read on the file itself, never the picker's `fileSize`. The whole body is estimated with a fixed 4 KB allowance for the multipart envelope, under 21 MiB: at the limits, 20 MiB of image and 1 MiB of note do not fit together.
- The picker copies each photo to `Library/Caches/ImagePicker`. « Enregistrer » copies the file to `Library/Caches/captures/<client_id>.<ext>`, inserts the row, then deletes the picker's copy; a failed insert deletes the new file. A copy, not a move: when the capture cannot be kept, the sheet still holds its photo and can try again (iOS clones the file, no byte is written twice). Closing the sheet empties the picker's folder (`clearPickedImages`).
- The file is deleted after the row is accepted, removed or dropped, never before. At launch, once the stores are open: files without a row are deleted; rows without a file, not accepted, are dropped and said once (`imageLost`) even when a later drop fails. The picker's folder and the `uploads` folder of D4, where a killed app leaves photos, are emptied at once at launch, beside `clearExports` (`clearLeftoverPhotos`), not by this sweep: it runs once the stores are open, when a photo may already be chosen. The replay checks the file again before sending.
- Only `features/offline/queue/captureFiles.ts` and `api/upload.ts` import `expo-file-system`, beside `api/download.ts`. The engine receives both as options (`captureFiles`, `uploadImage`), as its clients.

### D8. Another token (Q9)

`openQueue` empties `captures` with `writes` when the fingerprint changes; the files then have no row and the launch sweep deletes them.

### D9. « Retirer » during a sending (A10)

The replayer holds the capture id in flight, set before its first await. The engine's `removeCapture` refuses an in-flight or accepted capture (it answers `false`); the delete and the check run in one write of the queue, and the replayer reads the row again after marking it attempted: gone, it sends nothing. An in-memory flag, not a column: nothing to repair after a kill.

### D10. The queue cannot be opened (A11)

The copy is then unavailable too (`sync.ts`). The sheet opens; « Enregistrer » says « Enregistrement impossible » and keeps what was typed. No direct sending as a fallback: one path only.

### D11. The sheet

Route `capture`, a `formSheet` of the root Stack at its full height, with « Annuler » and « Enregistrer » in its native header. Form state in one reducer (`captureForm.ts`), pure: texts of each form, image, private, and what is valid. `Enregistrer` is guarded by a ref against a second press. Closing a sheet with content is intercepted for the swipe too (`usePreventRemove`).

*Read in the source, then seen on the iPhone 18 Pro simulator (2026-12-15):* a `formSheet` can intercept the swipe, so its gesture stays enabled. `usePreventRemove` marks the route, `NativeStackView` gives its screen `preventNativeDismiss`, `RNSScreen.mm` (react-native-screens 4.30.1, lines 676 to 692) answers `NO` to `presentationControllerShouldDismiss` and tells the attempt through `onNativeDismissCancelled`, which the stack turns into a pop that the navigation refuses and hands to the hook's callback. « Annuler » takes the same path. While the capture is being kept, the attempt is ignored: the sheet is about to close; one question at a time. The whole sheet is then disabled (« Annuler » too), and any change that still arrives is dropped: what is captured was taken at the press, a « Privé » switched on after it would otherwise be lost silently. All is enabled again when the capture cannot be kept.

*As implemented:*

- « Holds something » is a text not blank in any of the three forms, or a photo given by the picker, even one that is refused; « Privé » alone is not.
- The field being typed in comes above the keyboard once it is shown, by the smallest scroll that does it, and again when the content changes size (`revealOffset`, pure; `useRevealFocused`): at the accessibility text sizes the capture note is below it, and nothing else brings it up (seen on the simulator).
- The text buttons of a native header take 30 % of its width at most, 45 % for a back button (`ui/HeaderButton`): at the same sizes iOS folded « Enregistrer » into a « … » that opened nothing, here as in the other sheets.
- The room of the keyboard: its height (`keyboardWillChangeFrame`) is added under the content of the scroll view, so that the capture note and « Privé » scroll above it; the texts of several lines are bounded in height (they scroll inside), so that « Privé » stays near. Not `automaticallyAdjustKeyboardInsets`: seen on the iPhone 18 Pro simulator, at each move of the keyboard it put the top of the content under the translucent header. `_keyboardWillChangeFrame:` (`RCTScrollViewComponentView.mm`) ends with `scrollTo:`, which bounds the offset by the scroll view's own `contentInset`, 0 here, and not by the inset iOS adjusts for the header. A taller content never moves the offset. To be confirmed on the simulator.
- A link is refused for a malformed `%` outside its query, as Go's `url.Parse` does: the server would answer `400 invalid-url`.
- « Coller » asks what the clipboard holds (`hasStringAsync`, `hasUrlAsync`: `UIPasteboard.hasStrings` and `hasURLs`, which give no content), then reads its text, or its URL without text: one read (`ClipboardModule.swift`, expo-clipboard 58.0.4), so one question of iOS at most. To be confirmed on the iPhone.
- A photo iOS gives after the sheet is closed (downloaded from iCloud) is deleted at once.
- `ChoiceSegment` (Réglages) and `FormSection` (category form) moved to `ui/`, now used by two features.
- Texts absent from the mockups, for the grouped QA: « La capture n'a pas pu être gardée sur l'iPhone. Ce que tu as saisi est toujours là. » under « Enregistrement impossible »; « Texte trop long avec cette image : 21 Mo au plus ensemble. » when the image and its note each fit but not together; « Refusée par Hippo. L'image reste dans Photos : tu peux retirer la capture de l'iPhone. » above the choices of a refused image; for VoiceOver, « Adresse du lien », « Texte de la note », « Forme de la capture » and « Copié »; « Chargement de la photo… » while iOS gives the photo; « Retrait impossible », « La capture est toujours là. Réessaie. »; the placeholder `https://`.

« Coller » uses `expo-clipboard`, already there. iOS asks its own question at each programmatic paste.

### D12. Logs (A14)

`features/capture/` and `api/upload.ts` join the folders where no `console` call is allowed; a picker, file or upload error keeps only its category.

## Risks / Trade-offs

- [The v1 → v2 migration loses pending writes] → one transaction, tested on a real v1 file with a pending pin.
- [An image upload repeats after each suspension] → accepted; bounded by the 20 MB limit, harmless by the capture id.
- [A server silent for 60 s after an image ends its sending on iOS (D4)] → kept and sent again; the server answers as soon as the image is stored, without analysis (RG-01).
- [iOS empties the caches] → said once; the original stays in Photos (RG-06).
- [A removed capture whose answer was lost exists on the server] → it arrives with the next sync, as an item the user can delete.
- [An item deleted before its lost capture is replayed comes back] → RG-08 as decided on 2026-12-02; covered by a scenario.
- [The native module] → `make build-ios-sim` and a run on the simulator before the pull request.

## Migration Plan

The queue migrates at the first launch. Going back to an older build drops the queue, its captures included; their images stay until iOS or a newer build removes them.
