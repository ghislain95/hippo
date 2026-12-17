# Proposal

Backlog story: **E7-04** (« Images et voix d'un reel »), its first half. The images are the next change, `reel-images`.

Rules: **RG-106 (new: the voice of a reel)**; amended: **RG-12, RG-20, RG-33, RG-63, RG-81, RG-92, RG-104, RG-105**; also RG-13, RG-14, RG-24, RG-30, RG-35 to RG-37, RG-39, RG-64, RG-79, RG-80, RG-82, RG-90, RG-91, RG-95, RG-97 to RG-99 · ADRs: **a new one (a second AI provider)**, which completes ADR-0021, ADR-0023 and ADR-0045 and amends ADR-0008; also ADR-0005, ADR-0017, ADR-0018, ADR-0022, ADR-0027, ADR-0032, ADR-0035, ADR-0038, ADR-0040, ADR-0043.

## Why

The fiche of a reel must be complete when the information is only said. `reel-caption` reads the caption, and ten of the fourteen captions of the trial do not give everything. The paid trial of 2026-12-17 says what the voice adds: it completes **7 of these 10**.

## What the code does today

- A public reel is read once, after its capture, without any AI call (RG-20). Its caption is `content_text`. The address of its video is in the same page and is not kept.
- The night checks the key, the recorded costs and the budget, builds the requests, reads privacy again in the submission transaction, then sends one batch. An immediate analysis reads privacy and budget again just before its call.
- The month is one SQL text, `monthSpend`; each item keeps a running total (RG-105).
- The prompt tells the AI that it sees neither the images nor the voice of a reel.

## What Changes

- **Hippo listens to a public reel once, just before its analysis**, at night or on demand: it asks the embed page again for a fresh address, downloads the video, takes the sound out of it, has the sound transcribed by Voxtral (Mistral, EU endpoint), keeps the text, and analyses.
- **Only the sound leaves the NAS, never the images.** A small remuxer of our own, in pure Go, copies the sound track out of the video in the bounded child process, and refuses a video whose sound and images share a byte. No new dependency, no ffmpeg (design D1).
- **Never for a private item** (RG-12): privacy is read before the page, before the video, and in the transaction that lets the sound leave.
- **Guards, in this order**: a key, privacy, five minutes and 80 MiB at most, the budget with the highest cost of the call reserved first.
- **Never blocking**: whatever fails, the item is analysed at once on its caption, as today. When the analysis itself is unavailable after the voice was read, the transcript is kept and counted, and the fiche does not claim it (RG-33 amended).
- **The transcript is kept** beside the caption, never mixed with it, with how the listening ended. A reel that has its transcript never pays twice.
- **Reels already saved** are listened to when a new analysis is asked for, now or for the night (RG-63 amended).
- **Prompt, next version**: the transcript in a block of its own, with its own rules; `content_ok` judged on caption and voice together.
- **The check of a fiche** (RG-37, RG-39) compares its figures with caption and transcript, its links with the caption only: an address that is only said never becomes a link.
- **The app**: « Sources : légende, voix » above the cost, or why the voice is missing; « Lire la transcription », a sheet; one more line during « Analyser maintenant ».
- **Configuration**: `MISTRAL_API_KEY`, optional. Empty: no voice, everything else as today. The nightly update of the NAS never waits for it.

## Capabilities

### New Capabilities
- `reel-transcription`: when a reel is listened to, what leaves the NAS, the guards, the cost, the outcomes, what is kept.

### Modified Capabilities
- `item-analysis`: the transcript in the request; the month; the source a fiche is checked against.
- `item-reading`, `offline-sync`: the sources of a reel and its transcript.
- `item-fiche`: the sources line, the transcript sheet, the waiting line.
- `item-deletion`, `markdown-export`, `statistics`: the transcript deleted, never exported; its cost in the month.

## Non-goals

- The images (`reel-images`), YouTube (ADR-0037), voice notes, stories, private accounts.
- Reading again the caption of a reel already saved, even though its page is asked again: the voice only.
- Speakers, timestamps, translation, sending the caption to Mistral to help its spelling (`context_bias`).
- A local speech model (refused: not enough memory on the NAS), Qwen (compared and set aside, design « Alternatives to Voxtral »).
- Live steps during « Analyser maintenant »: the analysis is one request that answers at the end.
- The recipe template, its ingredients and « Pas à pas »: another session (`recipe-portions`).

## Impact

- **AI cost**: a reel of 60 s costs 0.0039 $ more, once: about 0.12 $ a month for 30 reels, 0.39 $ for 100, inside the 5 $ (RG-81) and counted in the cost of the fiche (RG-105). Five minutes: 0.0193 $ at most.
- **Paid runs**: 0.50 $ at most for the eval set, 0.01 $ for one check of the sound. Both need Ghislain's agreement (design D12, D13).
- **Private items**: a second path to an AI. A new mandatory test proves that a private reel sends no byte to Instagram at its analysis, to Mistral, nor to Anthropic.
- **Persisted data**: one migration, four nullable columns on `items` and one table of calls. No row rewritten, no item synced again.
- **API contract**: one nullable member on `Item`, `reel_sources`. Nothing else.
- **Prompt and schemas**: the next prompt version and one description of the envelope. No fiche schema change.
- **Dependencies**: no Go module, no npm package, no binary. One new outside service, Mistral.
- **Secret**: `MISTRAL_API_KEY`, in the `.env` of the NAS only.
- **Rollout**: the NAS listens from the night after its update, if it has the key. The app has to be installed again to show the sources and the transcript.

User QA: no checklist (daily use, agreed on 2026-12-08), although the change is visible in the app; the simulator check is done by the agent.

## Delivery

Too large for one pull request. **Two, in this order**, the change archived with the second:

1. **The NAS** (groups 1 to 9 of `tasks.md`): useful alone, the fiches become complete, the cost is right.
2. **The app** (groups 10 and 11): useful as soon as the first one runs, harmless before.

If the first is still too long to review, it can be cut after group 5: nothing calls the new code yet.

## Risks

| Risk | Answer |
| --- | --- |
| A misheard word becomes a wrong quantity in the fiche | The rules of the prompt, a doubtful quantity marked « à vérifier dans la vidéo », the transcript one tap away. RG-39 compares with the transcript, so it cannot see this error |
| Public Preview: the model may change price, name or behaviour | Model and price ship with the image. On failure, the caption alone, and the fiche says so |
| Mistral keeps the sound 30 days | Accepted by Ghislain: public reels only, nothing about him goes with the sound |
| Instagram closes the page, or sees more requests | One more page and one video per reel, once. The caption stays |
| A hostile video | Nothing is decoded: tables of numbers are read in a child bounded in memory and time, and every length is checked |
| The night gets longer | 20 reels: about 2 minutes by the trial, 20 at worst, 30 whatever happens |

## Decisions (Ghislain, 2026-12-17)

1. Mistral keeps the sound 30 days: accepted, public reels only, never a private item.
2. The mockups: sources line above the cost, « Lire la transcription », the line of « Analyser maintenant », the reason when the voice is missing.
3. Reels already saved are listened to when he asks for a new analysis.
4. No local speech model on the NAS.
5. Taken by the session and told to him: five minutes at most; when caption and voice disagree, the figure of the caption stays and the other is mentioned.

## Result of the paid trial (2026-12-17)

Twelve reels, 755 s of sound, about 0.048 $ by calculation. Nothing of them is in the repository.

- The EU endpoint serves the model and reads an M4A whose AAC was copied without re-encoding. The whole MP4 was not tried: it would send the images too.
- The 11 reels with a voice gave 11 readable texts, music in the background included. The one with music only gave an empty text.
- Answers in 0.8 to 2.8 s. English recognised alone.
- Errors: common words and product names misspelt, and one sentence that gives two different amounts for the same thing.
