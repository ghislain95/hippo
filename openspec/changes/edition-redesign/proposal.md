# Proposal

Backlog story: **E8-07 — Lire l'édition en liste, ouvrir un événement, le traiter d'un geste** (epic E8 — Veille). Framed with Ghislain on 2026-12-18 from his daily use of the edition and clickable mockups; every behaviour below is his answer or was accepted with the text of the rules.

Rules: RG-12, RG-90, RG-102, RG-113, RG-114, RG-116, RG-117, RG-118, RG-119, RG-124, RG-129 (one sentence); **RG-122 and RG-123 (rewritten)**; **RG-125 and RG-128 (one sentence each)**; **RG-133 and RG-134 (new)** · ADRs: ADR-0017, ADR-0018, ADR-0022, ADR-0027, ADR-0028, ADR-0031, ADR-0032, ADR-0033, ADR-0035, ADR-0041, ADR-0048. No new ADR (design.md, D1 and D3: no decision here is hard to undo).

## Why

Unfolding an event in place reads badly, two events are hard to tell apart, the media are a heap of large links and the « accepts the AI » marks are unclear. Ghislain wants a list he scans at a glance, an event that opens on a screen of its own with « Garder », « Suivre » and its media, and Gmail-like swipes to deal with each line. He also wants yesterday's edition to stay on screen until today's arrives (the retouch set aside on 2026-12-17).

## What Changes

- **Grouped list** (RG-122 rewritten): one card per section, one line per event, separated by a hairline: an unread dot, an overline (Majeur, Important, the topic, « Du nouveau depuis hier »), the title on 3 lines at most, the media (three initials and « N médias »), « Gardée », « Suivie », a chevron. No sentence, no unfolding in place. The edition header says how many events, how many minutes and how many are unread.
- **The screen of an event** (`StoryScreen`, pushed in the Aujourd'hui stack, never a sheet): title, who wrote the text (« Résumé rédigé par l'IA d'après N médias », it can be wrong; or « Titres des médias, sans texte de l'IA »), each sentence followed by a tag naming its first medium and how many others, which opens the list of the media with its own marked; « Garder » then « Suivre » (the existing `KeepRow` and `FollowRow`); the folded list of the articles, each saying « Lu par l'IA » or « Titre seul : son site refuse l'IA »; « Pas pour moi »; « Précédente » / « Suivante » in the order of the edition, without the dismissed ones, with « 3 sur 9 ». A next step keeps its disagreements, previous step and « Voir le fil » (RG-129, one sentence).
- **An event is read** (RG-123 rewritten) as soon as its screen opens, or by a swipe or the menu of its line, which can also make it unread again; read, it keeps its place and its title turns grey. « J'ai terminé » still alone makes the edition read, and makes its unread events read. Everything holds on both iPhones and offline; for one event, the last gesture wins.
- **« Pas pour moi »** (RG-133, new): a mask on the event, on every iPhone, that marks it read; « Annuler » for a few seconds, then « N écartée(s) · Revoir » at the bottom of its section, where each one is put back. Nothing goes to the AI; the next editions ignore it; a followed event stays followed.
- **Swipes** (RG-134, new): one action per side, done on release beyond a third of the line, chosen in Réglages among read/unread, keep/unkeep, follow/unfollow, « Pas pour moi », none; right « Lue » and left « Pas pour moi » by default. Each action says what it did with « Annuler »; an impossible one does nothing and says why. A long press gives every action (native iOS menu), and so does VoiceOver (custom actions) and the screen of the event. The setting is the user's, on the server, for both iPhones; changed online only.
- **Yesterday's edition stays** (RG-122): from midnight until today's edition is on the iPhone, at most until the end of the day, Aujourd'hui shows yesterday's; from 5:00 a line above says today's is not there yet, or, after noon, that there is none.
- **Removed**: unfolding in place, the « ✦ » mark beside each medium and its legend at the end of the edition (`AiMark`): each article now says in the media list what the AI did with it.
- **Settled by the adversarial pass** (`design.md`, « Adversarial pass »): an event is named by its own identifier, with its edition's day and making; each list of the editions carries the state of every event, so the other iPhone learns it without asking an edition again; a mark sends only the fields it changes, so that one iPhone's « read » never undoes the other's dismissal; the finish marks the unread events read on the server, once; the swipe uses React Native alone, like « Organiser », and no new dependency.

## Non-goals

- Swipes anywhere but in the list of an edition (not on « À lire », not in « Nouvelles suivies »), and more than one action per side.
- Any effect of a dismissal on the next editions, on the AI or on a follow; a reason for a dismissal.
- Marking an edition read by scrolling or automatically.
- Choosing another article to keep by a swipe (only the proposed one; « Autre média » stays on the screen of the event).
- Changing the swipe setting offline; haptics (would need a new dependency).
- Any change to the making of the edition, its prompts or its schemas.

## Capabilities

### New Capabilities

- `story-screen`: the screen of an event, its text and who wrote it, the tags of its sentences, its media, « Garder », « Suivre », « Pas pour moi », « Précédente » / « Suivante », and how it marks the event read.
- `edition-gestures`: the swipes on a line of the edition, the long-press menu and the VoiceOver actions, the toast with « Annuler », and the per-user setting of the two sides, through the API and on the iPhone.

### Modified Capabilities

- `edition-reading`: each event of an edition has an identifier; every edition, listed or read, carries the state of its events (read, dismissed); a new route marks an event read, unread, dismissed or put back; the finish marks the unread events read; the isolation, the deletion and the logs cover them.
- `edition-screen`: the grouped list replaces unfolding in place; the header counts the unread; the dismissed events and « Revoir »; yesterday's edition until today's; the AI marks removed; keeping and following move to the screen of the event.
- `follow-screens`: « Suivre » is offered on the screen of the event and by a swipe, no longer in an unfolded event.
- `settings-screen`: the section « Gestes de l'édition ».
- `offline-cache`: the copy holds the state of the events and the swipe setting; the editions held are asked again for their identifiers.
- `offline-writes`: the marks of an event wait in the queue, the last of a field winning, and go after the finishes.

## Impact

- **AI cost**: none. No call added or changed; a dismissal is never read by the making of the edition (RG-133), and a test proves it.
- **Private items**: none read or sent (RG-12). Keeping by a swipe takes the existing path of a news item kept (RG-125).
- **Data leaving the NAS**: none.
- **Persisted data**: one migration (number taken from `main` just before the merge, `00028` today): two columns on `edition_stories` (`read`, `dismissed`), the events of the editions already finished set read; a table `edition_gestures`, one row per user who changed the setting. Not synced; deleted with the edition (RG-124). On the iPhone, a new version of the copy (7 today) and of the queue (6 today).
- **API contract**: `EditionStory.id`; `EditionHead.story_states` and `Edition.story_states`; `markEditionStory` (`PATCH /api/editions/{date}/stories/{story_id}`); `getEditionGestures` and `setEditionGestures` (`/api/news/gestures`); `markEditionRead` now marks the unread events; next minor version (0.19.0 today). No new problem type.
- **Prompts and fiche schemas**: none.
- **Dependencies, environment variables, `infra/`**: none. `react-native-gesture-handler` and `react-native-reanimated` stay undeclared (design D8); if the spike of task 5.1 shows React Native alone cannot do the swipe, the change stops there and asks Ghislain (new dependency).
- **User QA: no** (Ghislain checks by daily use, then sends his feedback).
