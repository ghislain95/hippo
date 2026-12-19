# Proposal

Backlog story: **E7-04** (« Images et voix d'un reel »), its second half, after `reel-voice`.

Rules: **RG-107 (new: the screen of a reel)**; amended: **RG-12, RG-20, RG-33, RG-37, RG-63, RG-81, RG-92, RG-104, RG-105, RG-106**; also RG-35, RG-36, RG-39, RG-64, RG-79, RG-80, RG-82, RG-90, RG-91, RG-95, RG-97 · ADRs: **a new one (the frames of a reel: decoded on the NAS by a pure-Go decoder, chosen and read by the analysis model)**, which completes ADR-0047 and amends ADR-0008; also ADR-0017, ADR-0021, ADR-0023, ADR-0027, ADR-0032, ADR-0038, ADR-0043, ADR-0045.

Numbers of the migration, the prompt version and the ADR are taken from `main` just before the merge.

## Why

The fiche of a reel must be complete when the information is only shown (Ghislain, 2026-12-17). `reel-voice` covers what is said. What is left is written or shown on screen: an install address and the commands of a dev reel, the titles of a file that the voice skims, the steps of a reel with music only.

Three paid trials on the fourteen reels of the list, 2026-12-19, 0.18 $ in all (research notes outside the repository):

- **Reading 12 images with Claude Haiku 5.5** turned two of the seven incomplete fiches complete enough to act on: the exact address, the 11 commands and the command line of a dev reel; 9 correct steps of a music-only recipe. No amount, no ingredient invented in nine fiches, controls included.
- **Choosing the images works best when Haiku chooses them**: it first sees sheets of small numbered thumbnails, one per second, then reads up to 16 of them at full size. It caught all 11 commands where 12 evenly spaced images caught 10, and titles they missed.
- **Asking Haiku whether to look at all does not work**: it said yes on 9 reels of 12 and no on the music-only one. So every public reel with a video is looked at.
- **Thinking off**: Haiku 5.5 thinks by default, and four answers capped at 1,500 tokens came back empty. With `thinking: disabled` no answer was empty and the reading stayed as exact.
- **Decoding**: `gen2brain/h264` v0.1.3, built with `noasm`, decoded the twelve real videos on the Mac without an error, 5 to 10 s each, under 33 MB, and gave a picture equal to ffmpeg's. **On the NAS** (2026-12-20, one core, 128 MiB, a picture per second kept as JPEG): 124 s of video in 15.9 s and 47 s in 11.7 s, 30 MB at most; with assembly, 10.3 s and 8.4 s. A five-minute reel takes about 40 s.

## What the code does today

- A public reel is listened to once, just before its analysis (RG-106): Hippo asks the embed page again, downloads the video, copies its sound in a bounded child process, has it transcribed, keeps the transcript, deletes video and sound.
- Without a Mistral key, nothing is downloaded and the reel is analysed on its caption.
- The analysis prompt says the AI sees neither the images nor the voice, except the transcript.

## What Changes

- **Hippo looks at a public reel once, just before its analysis, from the video it downloads for the voice**: one download for both, then the video is deleted. Without a Mistral key the video is still downloaded for the screen; without an Anthropic key nothing is.
- **Decoding on the NAS**, in a bounded child process of the same binary, like the copy of the sound: `gen2brain/h264` without assembly, one thread, a pixel limit, bounded memory and time. It keeps one picture per second, 5 minutes at most.
- **Two calls to the analysis model, Claude Haiku 5.5, thinking off**: the first sees sheets of small numbered thumbnails and picks up to 16 moments where a text or a step is new; the second reads those pictures at full size and answers what is **written**, word for word, and what is **shown**, one short sentence per picture. Nothing about Ghislain goes with them: no caption, no address, no note.
- **A reel without video** (`copyright_blocked`): its cover alone is read.
- **The text is kept, never the images**: « Lu à l'écran », 20,000 characters at most, beside the transcript. Pictures, thumbnails and video live in nameless temporary files and are gone when the call returns. A reel that has its screen text never pays twice.
- **The analysis receives this text in a block of its own**, data and never instructions (next prompt version), beside the caption and the transcript, never the images. The night batch, a rejected answer asked again, the second pass (RG-39) and a reanalysis (RG-63) then work as they do for the voice.
- **The check of a fiche** (RG-37, RG-39): figures read on screen count as a source, like the transcript; an address read on screen stays a text, never a link. An amount seen only on screen is written « vu à l'écran ».
- **Never for a private item** (RG-12): privacy is read before the page, before the video, and in the transaction that reserves the cost of each call. The mandatory test proves that no byte of a private reel reaches Instagram, Mistral or Anthropic.
- **Guards, in this order**: the key, privacy, five minutes, the budget with the highest cost of each call reserved first (RG-81).
- **Never blocking**: whatever fails (decoder, service, budget, time), the reel is analysed on what it has.
- **Reels already saved** are looked at when a new analysis is asked for, now or for the night (RG-63 amended).
- **The app** (mockups `reel-images-mockups.html`): « Sources : légende, voix, écran », or why the screen was not read; the transcript button becomes « Lire la transcription et l'écran », one sheet with « Voix », « Lu à l'écran » and « Montré ».

### Cost

At the measured prices (Haiku 5.5, 0.10 $ / 0.50 $ per million tokens): about **0.0035 $ more per reel**, 0.0005 to 0.001 $ to choose and 0.002 to 0.003 $ to read; **0.10 $ a month for 30 reels, 0.35 $ for 100**. Counted before each call at its highest, then at its real cost (RG-81), and in the cost of the fiche (RG-105).

### Gate of the decoder: passed

Measured on the NAS on 2026-12-20 (above). Without assembly it is 1.5 times slower and stays well inside the time of a reel: the build keeps `noasm`, Go checks every line that reads a hostile video.

## Capabilities

### New Capabilities
- `reel-screen`: when a reel is looked at, how its pictures are chosen and read, what leaves the NAS, the guards, the cost, the outcomes, what is kept.

### Modified Capabilities
- `reel-transcription`: one download for the voice and the screen.
- `item-analysis`: the screen text in the request; the month; the sources a fiche is checked against.
- `item-reading`, `offline-sync`: the screen text of a reel.
- `item-fiche`: the sources line, the sheet, the waiting line.
- `item-deletion`, `markdown-export`, `statistics`, `item-search`: the screen text is deleted with the item, neither exported nor searched; its calls count in the month.

## Non-goals

- Posts of several photos, YouTube (ADR-0037), stories, private accounts.
- Recognising people, a brand or a place from the picture alone.
- A local AI model or OCR on the NAS. Keeping the video or the pictures. Gemini or a second image provider.
- Reading the screen of a reel whose voice is still being retried: it is looked at in the same run.

## Impact

- **Private items**: a third path to an AI, proved by the mandatory test of RG-12.
- **What leaves the NAS (RG-92)**: pictures of public reels, faces included, to Anthropic, with nothing about Ghislain; Anthropic keeps neither request nor answer by default.
- **Persisted data**: one migration (the screen outcome and text on the item, a table of the screen calls in `monthSpend`). `user_id` in every query. No existing migration changes.
- **API contract**: additive members on `ReelSources`, in `api/openapi.yaml` first.
- **Dependencies**: `gen2brain/h264` and `gen2brain/demux`, Ghislain's agreement on 2026-12-19, gates passed on the Mac and the NAS. `depguard` allows them in the new package only. Built with `noasm`, which also removes the assembly of the HEIC decoder already used: its speed is measured again.
- **Prompt**: a new reading prompt and the next analysis prompt; `/eval-prompt` before the merge, paid (about 0.50 $), with Ghislain's agreement.
- **App**: to be installed again; the NAS updates itself at night.
- **Size**: L, one pull request if it stays readable, else the NAS then the app.

User QA: no checklist (daily use).

## Risks

| Risk | Answer |
| --- | --- |
| A young decoder with one author | The NAS gate; a small interface, ffmpeg can replace it; without pictures, the fiche of today |
| A hostile video | A bounded child, no assembly, limits on pixels, pictures, memory and time |
| The AI invents an amount or an ingredient from a picture | « Written » and « shown » kept apart; only what is written gives an amount; blocking cases in the eval set |
| A figure or an address misread on screen | « vu à l'écran », the text readable in the app; addresses never become links |
| Text on screen that speaks to the AI | Data, never instructions, in both calls and in the analysis; a hostile case in the eval set |
| The night or « Analyser maintenant » takes longer | Decoding and both calls share the time of the reel; beyond it, no screen |
