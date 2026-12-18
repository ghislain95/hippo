# Proposal

Backlog story: **E8-06 — Suivre une actualité dans le temps** (epic E8 — Veille). Last change of the watch. Framed with Ghislain on 2026-12-17 with mockups; his answers came on 2026-12-18.

Rules: RG-12, RG-81, RG-90, RG-102, RG-110 to RG-113, RG-116, RG-117, RG-119, RG-120, RG-123, RG-125 to RG-127; **RG-92, RG-114, RG-115, RG-118, RG-121, RG-122 and RG-124 (completed)**; **RG-128 and RG-129 (new)** · ADRs: ADR-0021, ADR-0022, ADR-0027, ADR-0032, ADR-0041, ADR-0044, ADR-0046; **a new ADR**: a followed event keeps its own copy of what the editions told of it, beyond the 30 days of the editions.

## Why

The edition tells an event once, then again only with a new fact, and forgets it after two days. Some events last: a strike, a trial, a vote in several steps, a security flaw and its fixes. Ghislain wants to follow one of them from one morning to the next: to read what changed since he last read about it, and what the media disagree on, without notifications.

## What Changes

- **Decisions taken with Ghislain on 2026-12-18** (all six recommendations):
  - Q1: « Suivre » is a button on its own line under « Garder », with its own text beside it.
  - Q2: on the morning of a new fact, a followed event comes in a section « Tu suis » at the top of the edition. It takes neither one of the 10 places of a section nor one of the 2 places of a topic. A line says when the other followed events have nothing new.
  - Q3: the AI recognises the next step of a followed event in the sorting it already does each morning: the sorting prompt and its schemas change. Titles alone found 4 of the 11 clear next steps of the busiest event of 15 to 16 December 2026, and missed the ones in another language.
  - Q4: a followed event keeps its thread, a copy of each morning it moved, for as long as it is followed, then 30 days after it stopped. This is an exception to « nothing remains of an edition » (RG-124).
  - Q5: what the media disagree on is said for followed events only: the writing prompt and its schema change.
  - Q6: a paid trial of the two prompts, 0.20 $ at most, inside the 0.50 $ already agreed for all trials (0.30 $ spent).
- **Told to Ghislain in the mockups and not contested**: a follow stops by itself after 14 mornings without anything new, and can be taken up again for 30 days; 10 followed events at most; one medium is enough for a next step to enter; no « Suivre » when every medium of the event refuses the AI; a morning without the AI links nothing to the followed events, says so, and does not count among the 14; following, stopping and reading the thread work offline; « Nouvelles suivies » is a line under the edition, beside « Matins précédents ».
- **What changed since yesterday** is the text of the step itself: the writing prompt already tells what is new first. What the reader knew before is the previous step of the thread, read from Hippo's own copy, never written again by the AI.
- **The prefilter of the framing note**: there is none before the AI; every article goes to the sorting unless the request is too long. « Always passes the prefilter » becomes: the groups whose titles look like a followed event are kept first when the request is too long, and a next step does not need 2 media.
- **Settled by the adversarial pass of 2026-12-18** (`design.md`, « Adversarial pass »): a follow is named by a ULID chosen by the app, so that it can be stopped offline before its creation is answered; an event is named by its edition's day and making, its section and its place; what goes to the AI of a step without any written text is the titles of its articles that the AI may still read that morning, never the title of a link-only one; a morning counts among the 14 only when every sorting answered; the next steps are answered apart from the two sections.

## Non-goals

- Notifications, now or later in this change.
- Following a theme, a person or a company: one follow is one event.
- Disagreements for the events that are not followed.
- Following an event whose media all refuse the AI, or linking a step on a morning without the AI.
- The redesign of the screen « Aujourd'hui » framed on 2026-12-18 in another session: « Suivre » is drawn beside « Garder » in today's unfolded event, as a component the redesign moves with it.
- Editing the title of a followed event, merging two follows, choosing which step is the right one.

## Capabilities

### New Capabilities

- `news-following`: what a follow is, how a next step is recognised and added to its thread, when it stops and when it is deleted, and what of it goes to the AI.
- `follow-screens`: the gesture « Suivre » and its states, the list « Nouvelles suivies » and the thread of a followed event, online and offline.

### Modified Capabilities

- `news-writing`: the sorting is told the followed events and names their next step, which enters without 2 media and outside the places of its section; the request keeps its likely articles first; the writing of a followed event is told the previous step and says what the media disagree on; the checks of a disagreement; the next steps are shortened last.
- `news-edition`: the steps and the quiet mornings an edition decides are saved with it, or not at all; its log line counts the follows.
- `edition-reading`: the next steps are answered apart, each with the follow it continues and its previous step; a sentence says whether it is a disagreement; an edition says how many followed events had nothing new.
- `edition-screen`: the section « Tu suis », the quiet line, the disagreement, the previous step and the line « Nouvelles suivies ».
- `offline-cache`: the copy holds the follows and their threads.
- `offline-writes`: the gestures wait in the queue of writes, and what the server refuses is said once.

## Impact

- **AI cost**: a few hundred tokens more per followed event in three of the four calls of a morning, and the next steps that a single medium tells. By calculation: about 0.02 $ a month for 3 followed events that move every other morning; 0.20 $ at most for 10 that all move every morning. With the busiest month of 16 topics (1.15 $), 1.35 $ at most, under the 1.50 $ cap of the editions (RG-121). Paid trial: 0.20 $ at most, agreed on 2026-12-18.
- **Private items**: none read (RG-12). What goes to the AI of a follow is what the AI wrote of it, from articles that accept it; no title of a link-only article.
- **Data leaving the NAS**: the text of the steps of the followed events goes to Anthropic each morning (RG-92, RG-121 completed): which events Ghislain follows is told to the AI. For a step without any written text, the `robots.txt` of the sites of its articles is asked again that morning, as for any article of an edition.
- **Persisted data**: one migration, which touches no row: the tables `follows`, `follow_steps` (the thread, one JSON copy per step) and `edition_story_follows` (the link of a next step to its follow), `edition_sentences.kind`, `editions.followed_quiet`. A thread lives beyond its editions (ADR-0048, to write). A stopped follow is deleted 30 days later, after its editions. On the iPhone, a new version of the copy and of the queue.
- **API contract**: `listFollows`, `getFollow`, `followEvent` and `changeFollow` (follow, stop, follow again); `Edition.followed` (the next steps, apart from the two sections) and `followed_quiet`, `EditionStory.follow`, `EditionSentence.kind`; no new problem type: `news-limit` and `ai-refused` gain the follows; next minor version.
- **Prompts**: sorting version 2, writing version 4, their schemas, the fixed parts still under 8,000 bytes; the trial before anything ships.
- **Dependencies, environment variables, `infra/`**: none.
- **Parallel work**: PR 107 (voice of the reels) takes migration 00026, contract 0.17.0, ADR-0047 and the analysis prompt version 11: this change takes the next numbers from `main` just before the merge. The redesign of « Aujourd'hui » (other session) is told of the files of `features/edition` touched here.

## Questions for Ghislain

One, raised by the adversarial pass of 2026-12-18 (`design.md`, « Open Questions »): may an event of one of the 7 previous mornings be followed, as it may be kept (RG-125)? Recommendation: yes, its thread starting on that morning. The deltas are written that way.

User QA: no checklist. Ghislain judges by using the app each morning; the merge needs a clean CI and a clean review.
