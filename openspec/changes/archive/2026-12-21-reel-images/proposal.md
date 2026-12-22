# Proposal

Backlog story: **E7-04** (« Images et voix d'un reel »), its second half, after `reel-voice`.

Rules: **RG-107 (new: the screen of a reel)**; amended: **RG-12, RG-20, RG-33, RG-37, RG-39, RG-63, RG-81, RG-92, RG-104, RG-105, RG-106**; also RG-35, RG-36, RG-64, RG-79, RG-80, RG-82, RG-90, RG-91, RG-95, RG-97 · ADRs: **a new one, ADR-0050 (the frames of a reel: decoded on the NAS by a pure-Go decoder, chosen and read by the analysis model)**, which completes ADR-0047 and amends ADR-0008; also ADR-0017, ADR-0019, ADR-0021, ADR-0023, ADR-0027, ADR-0030, ADR-0032, ADR-0038, ADR-0043, ADR-0045.

Numbers of the migration (`00031` on `main` today), the contract version (`0.22.0`), the prompt version (12) and the ADR (0050) are taken from `main` just before the merge.

## Why

The fiche of a reel must be complete when the information is only shown (Ghislain, 2026-12-17). `reel-voice` covers what is said. What is left is written or shown on screen: an install address and the commands of a dev reel, the titles of a file that the voice skims, the steps of a reel with music only.

Three paid trials on the fourteen reels of the list, 2026-12-19, 0.18 $ in all (research notes outside the repository):

- **Reading 12 images with Claude Haiku 5.5** turned two of the seven incomplete fiches complete enough to act on: the exact address, the 11 commands and the command line of a dev reel; 9 correct steps of a music-only recipe. No amount, no ingredient invented in nine fiches, controls included.
- **Choosing the images works best when Haiku chooses them**: it first sees sheets of small numbered thumbnails, one per second, then reads up to 16 of them at full size. It caught all 11 commands where 12 evenly spaced images caught 10, and titles they missed.
- **Asking Haiku whether to look at all does not work**: it said yes on 9 reels of 12 and no on the music-only one. So every public reel with a video is looked at.
- **Thinking off**: Haiku 5.5 thinks by default, and four answers capped at 1,500 tokens came back empty. With `thinking: disabled` no answer was empty and the reading stayed as exact. Measured without thinking: choosing 1.8 to 4.7 s and 308 to 789 output tokens; reading 16 pictures 2.8 to 8.3 s and 430 to 2,204 output tokens.
- **Decoding**: `gen2brain/h264` v0.1.3, built with `noasm`, decoded the twelve real videos on the Mac without an error, 5 to 10 s each, under 33 MB, and gave a picture equal to ffmpeg's. **On the NAS** (2026-12-20, one core, 128 MiB, a picture per second kept as JPEG): 124 s of video in 15.9 s and 47 s in 11.7 s, 30 MB at most; with assembly, 10.3 s and 8.4 s. A five-minute reel takes 40 to 75 s at these two rates.

## What the code does today

- A public reel is listened to once, just before its analysis (RG-106): Hippo asks the embed page again, downloads the video, copies its sound in a bounded child process, has it transcribed, keeps the transcript, deletes video and sound.
- Without a Mistral key, nothing is downloaded and the reel is analysed on its caption: the whole listening step exists only with that key.
- One reel is bounded at 60 s and an immediate analysis at 4 minutes: the 60 s of the voice and the 3 minutes of the call fill them.
- Every reel analysed since 2026-12-18 has a voice outcome that is never tried again (`read`, `no_speech`…), so the next analysis asks Instagram nothing.
- The analysis prompt says the AI sees neither the images nor the voice, except the transcript.

## What Changes

- **Hippo looks at a public reel once, just before its analysis, from the video it downloads for the voice**: one download for both, then the video is deleted. The step that asks Instagram exists as soon as the Anthropic key does: without a Mistral key the video is still downloaded for the screen, and `reel_sources.voice` stays null; without an Anthropic key nothing is.
- **Decoding on the NAS**, in a bounded child process of the same binary (`hippo grab-frames`), like the copy of the sound: `gen2brain/h264` without assembly, one thread, a pixel limit (1080 × 1920), 160 MiB of memory, 60 s. It keeps one picture per second, 5 minutes at most; past 45 s of decoding it stops and keeps the pictures it has.
- **Two calls to the analysis model, Claude Haiku 5.5, thinking off, direct calls at the standard price**: the first sees sheets of small thumbnails (144 × 256, 48 per sheet, each numbered with its second) and picks up to 16 moments where a text or a step is new; the second reads those pictures at 720 × 1280 at most and answers what is **written**, word for word, and what is **shown**, one short sentence per picture. A video of 16 seconds or less skips the choice: all its pictures are read. An answer to the choice that cannot be read, or that chooses nothing, gives 16 evenly spaced pictures. Nothing about Ghislain goes with them: no caption, no transcript, no address, no note, no id.
- **A reel without video** (`copyright_blocked`, or a page that gives no video but a picture): its cover alone is read, by the second call only, after a bounded copy that strips it of anything but its pixels.
- **The text is kept, never the images**: « Lu à l'écran » (20,000 characters at most) and « Montré » (4,000 at most), beside the transcript. Pictures, thumbnails, sheets, cover and video live in nameless temporary files and are gone when the step returns. A reel that has its screen text never pays twice. A reading cut by its cap keeps its whole lines and is final; an empty one is tried again at the next analysis.
- **The analysis receives this text in blocks of its own**, data and never instructions (prompt version 12), beside the caption and the transcript, never the images. Any tag of the message written on screen is neutralised before it is stored. The night batch, a rejected answer asked again, the second pass (RG-39) and a reanalysis (RG-63) then work as they do for the voice.
- **The check of a fiche** (RG-37, RG-39): figures **written** on screen count as a source, like the transcript; what is **shown** never does; an address read on screen stays a text, never a link. An amount seen only on screen is written « vu à l'écran ». When the screen and the caption give two figures for the same thing, the caption's stays and the other is cited.
- **Never for a private item** (RG-12): privacy is read before the page, before the video, before the cover, and in the transaction that reserves the cost of each of the two calls. The mandatory test proves that no byte of a private reel reaches Instagram, Mistral or Anthropic.
- **Guards, in this order**: the key, privacy, five minutes and 80 MiB, the time left, the budget with the highest cost of each call reserved first (RG-81): about 0.003 $ for the choice and 0.006 $ for the reading, each refused when it would bring the month to its budget.
- **Time**: one reel, voice and screen together, is bounded at 3 minutes (60 s for the voice as today, 120 s for the screen: 60 s of decoding, 20 s for the choice, 40 s for the reading); a call starts only when its whole time remains. The reels of a night keep their 30 minutes, none starting without its whole bound. An immediate analysis is bounded at 6 min 15 s instead of 4 min (3 min for the reel, 3 for the call, 15 s of margin), the server waits 7 and the app 7 min 30. Typical extra time, by the trials: about 20 s per reel.
- **Never blocking**: whatever fails (decoder, service, budget, time), the reel is analysed on what it has, and its outcome is kept.
- **Reels already saved**, listened to or not, are looked at when a new analysis is asked for, now or for the night (RG-63 amended): Instagram is then asked again for a reel whose voice is final, for its screen only.
- **The app** (mockups `reel-images-mockups.html`, option A): « Sources : légende, voix, écran », « couverture » for a cover, or why the screen was not read; the transcript button becomes « Lire la transcription et l'écran » (« Lire l'écran » without voice), one sheet with « Voix », « Lu à l'écran » and « Montré »; the waiting line of « Analyser maintenant » says that the screen is read too.

### Cost

At the measured prices (Haiku 5.5, 0.10 $ / 0.50 $ per million tokens, direct calls): about **0.003 $ more per reel** by the trial, 0.0005 to 0.001 $ to choose and 0.0014 to 0.0027 $ to read; **0.10 $ a month for 30 reels, 0.35 $ for 100**. Figures written on screen may ask a second pass more often (RG-39, about 0.002 $ each). Counted before each call at its highest, then at its real cost (RG-81), and in the cost of the fiche (RG-105). Each request stays under 25,000 input tokens, far from the price that changes past 100,000.

### Gate of the decoder: passed

Measured on the NAS on 2026-12-20 (above). Without assembly it is 1.5 times slower and stays inside the time of a reel: the build keeps `noasm`, Go checks every line that reads a hostile video. A build without the tag does not compile (design D1).

## Capabilities

### New Capabilities
- `reel-screen`: when a reel is looked at, how its pictures are chosen and read, what leaves the NAS, the guards, the cost, the outcomes, what is kept.

### Modified Capabilities
- `reel-transcription`: one download for the voice and the screen; the listening without a Mistral key; a reel whose voice is final asks Instagram again for its screen; the bound of a night.
- `item-analysis`: the screen text in the request; the sources a fiche is checked against; the screen calls in the guards.
- `item-reading`: the screen text in the detail of a reel, a voice that may be null; the screen text is not searched.
- `offline-sync`: a screen reading brings its item again.
- `item-fiche`: the sources line, the sheet, the waiting line.
- `item-deletion`, `markdown-export`, `statistics`: the screen text is deleted with the item and never exported; its calls count in the month.

## Non-goals

- Posts of several photos beyond their first picture, YouTube (ADR-0037), stories, private accounts.
- Recognising people, a brand or a place from the picture alone.
- A local AI model or OCR on the NAS. Keeping the video or the pictures. Gemini or a second image provider.
- Running the voice and the screen at the same time: they follow one another, in the same step.
- Deferring the screen of a reel until its voice succeeds: a reel whose voice is tried again is looked at in the same run.

## Impact

- **AI cost**: above; within the 5 $ (RG-81).
- **Private items**: a third path to an AI, two calls per reel, proved by the mandatory test of RG-12.
- **What leaves the NAS (RG-92)**: pictures of public reels, faces included, to Anthropic, with nothing about Ghislain; Anthropic keeps neither request nor answer by default. Mistral still receives the sound alone.
- **Persisted data**: one migration (the screen outcome, its date, its two texts and its model on the item; a table of the screen calls in `monthSpend`). `user_id` in every query. No existing migration changes, no row rewritten, no item synced again by the update.
- **API contract**: on `ReelSources`, four required members added (`screen`, `screen_in_fiche`, `screen_text`, `screen_shown`) and `voice` becomes nullable (null: not listened, the NAS has no Mistral key). The app in place reads a null voice as « voix non écoutée ». In `api/openapi.yaml` first.
- **Prompt**: two reading prompts (choice, reading) and the next analysis prompt; `/eval-prompt` before the merge, paid: **0.60 $ at most** (0.50 $ for the analysis eval set, 0.10 $ for the reading prompts on fictional videos), with Ghislain's agreement on the amount.
- **Dependencies**: `gen2brain/h264` v0.1.3 and `gen2brain/demux` v0.1.2, Ghislain's agreement on 2026-12-19, gates passed on the Mac and the NAS. `depguard` allows them in the new package only. Built with `noasm`, which also removes the assembly of the colour conversion of the HEIC decoder already used: its time is measured again on the NAS.
- **Test fixtures**: a few fictional videos made on the Mac with ffmpeg (fictional text, no reel), committed in `backend/testdata/`; ffmpeg is never a dependency of the build.
- **App**: to be installed again; the NAS updates itself at night.
- **Size**: L, one pull request if it stays readable, else the NAS then the app.

User QA: no checklist (daily use).

## Risks

| Risk | Answer |
| --- | --- |
| A young decoder with one author | The NAS gate; a small interface, ffmpeg can replace it; without pictures, the fiche of today |
| A hostile video | A bounded child, no assembly (a build with it fails), limits on pixels, pictures, tables, memory, disk and time |
| The AI invents an amount or an ingredient from a picture | « Written » and « shown » kept apart; only what is written gives an amount; blocking cases in the eval set |
| A figure or an address misread on screen | « vu à l'écran », the text readable in the app; addresses never become links |
| Text on screen that speaks to the AI | Data, never instructions, in both calls and in the analysis; tags of the message neutralised; a hostile case in each eval set |
| Digits of screenshots ask a second pass | Its prompt leaves them out; about 0.002 $ each |
| The night or « Analyser maintenant » takes longer | About 20 s per reel by the trials; bounded at 3 minutes per reel, 6 for an immediate analysis, 30 for the reels of a night; beyond, no screen |
| A long reel on a slow NAS | Decoding stops at 45 s and the pictures seen are read; the end of the reel is then unseen, which the log says |

## Adversarial review (architect, 2026-12-20)

What this pass changed in the proposal, without touching a decision of Ghislain:

- **Time**: the 60 s of a reel and the 4 minutes of an immediate analysis could not hold decoding and two calls; the bounds above replace « the time of the reel » with figures.
- **Without a Mistral key**: the listening step existed only with that key; the screen needs its own path, and the contract a null voice.
- **Reels already listened to**: their voice is final, so the specs of `reel-voice` that promise no request to Instagram are amended.
- **The cover** passes the existing bounded image copy, and privacy is read before it.
- **`noasm`** is a tag of the whole binary: a build without it must fail, not slip assembly in.
- **Answers**: a choice that cannot be read, or empty, falls back on evenly spaced pictures; a cut reading keeps its whole lines; an empty one is tried again.
- **Injection**: tags of the message written on screen are neutralised.
- **`item-search`** is not a capability: the search lives in `item-reading`.
- **Paid runs**: the reading prompts need their own small run, hence 0.60 $ instead of about 0.50 $.
- **One open question** for Ghislain, before the prompt is written (design, « Open questions »): when the voice and the screen give two figures for the same thing.
