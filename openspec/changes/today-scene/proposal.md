# Proposal

Backlog: E10-03 (epic « Refonte visuelle »).

Rules: **RG-151 is new** (an item forgotten comes back up); RG-122 is made precise; RG-137 is rewritten **only if Ghislain agrees** (open question 1); RG-70, RG-73, RG-75, RG-77, RG-81, RG-97, RG-100, RG-101, RG-123, RG-124, RG-129, RG-133, RG-134, RG-147 apply unchanged · ADRs: ADR-0012, ADR-0018, ADR-0051, ADR-0054, and ADR-0056 which comes with `art-direction`; none contradicted, none added.

## Why

Aujourd'hui is the screen the app opens on, and it is a column of grey-bordered cards that all weigh the same. Ghislain approved the mock-up of the redesign on 24 December 2026: the screen opens on a sea that follows the hour, with the mascot in it, and the morning edition reads like a page of a newspaper.

Beyond the look, two things are missing today: the screen never says which one thing to do first, and an item captured months ago never comes back by itself. « À lire » shows the five newest, so everything older sinks.

## What Changes

- **A scene at the top**: sea, sky and mascot follow the hour of the phone, in six moments. The mascot is awake in the morning and in the evening, reads in the afternoon and sleeps at night. The date and **one** thing to do are written on it: the review of the night when one waits, else the reading to resume, else nothing.
- **It follows the scroll**: the mascot sinks under the wave faster than the page, then the sea stays at the top of the screen as a bar ended by the ink line, with the title in it.
- **The edition reads flat on the page**: titles in the title font, hairlines instead of boxes, the first event of « Actualités » put forward by a band of ink. Every line, mark, gesture and state it has today stays.
- **« Reprendre la lecture »** becomes a large cover.
- **« À lire »** becomes a row of covers that slides sideways. A sideways drag then moves the row: the two actions chosen in Réglages become two buttons on each card (**open question 1**).
- **An item forgotten comes back up** at the bottom of the screen: one item to read captured more than 30 days ago, drawn by the iPhone, the same all day (RG-151).
- **« À envoyer » and the budget alert** come right under the scene, before everything else that is read.

Nothing the screen does today is lost: design.md says where each thing goes (D9).

## Capabilities

### New Capabilities
- `today-scene`: the sea and the sky by hour, the mascot, the scroll, the bar, what it costs, and how it is read.

### Modified Capabilities
- `today`: what the scene says, the order of the screen, the large cover to resume, the row of « À lire », the item that comes back up.
- `edition-screen`: lines flat on the page, the leading event, how a read line looks.
- `ink-drawings`: the mascot keeps its edge on a dark sky, in the light theme too.
- `app-shell`: which titles are in the title font; the large native title is the one of the Bibliothèque.
- `item-covers`: a card of Aujourd'hui is a cover, no longer a thumbnail.
- `review-screen`: the words of the block it comes back to.
- `item-gestures`, `edition-gestures`, `settings-screen`: the swipes of « À lire » become buttons (**open question 1**).

## Non-goals

- The floating « Capturer » button, the empty states and the launch: E10-08. « Capturer » and « Réglages » stay in the native bar.
- The screen « Plonger » (E10-09): the mock-up shows a link to it under the forgotten item. It is left out until the screen exists (`app-shell`: no button without its content).
- Two sentences of the mock-up, « Une minute de lecture avant ce soir ? · Choisir pour moi » and « Deux éléments m'attendent · Voir la file »: each needs a rule and a screen that do not exist.
- The spiral that fills as the edition is read: ADR-0056 draws with prepared images, not with paths drawn on the iPhone.
- The tilt sensor, sounds, real weather, hours of sunrise by season or place.
- The Bibliothèque, the fiche, the review, the widget.

## Impact

- **AI cost**: none. The sentence of the scene is written by the app from counts of the copy, and the forgotten item is drawn by the iPhone.
- **Private items**: none leaves the iPhone. A private item may be the one to resume or the one that comes back up, shown with its lock as today; no request is added (RG-12).
- **Persisted data**: none, on the server as on the iPhone. The forgotten item is computed, not stored.
- **API contract, prompt and fiche schemas**: none. The setting of « À lire » keeps its two sides on the server; only their names in Réglages change.
- **Dependencies**: none new.
- **App**: four small images more; one new build to install, as for any change of the app.
- **Order of merge**: after `art-direction` (E10-02), whose tokens, title font, mascot, ink line and patterns it uses. Its deltas start from the text `art-direction` leaves.
- **User QA: yes**, by daily use. One grouped look on the simulator at the end, light and dark.

## Open questions for Ghislain

1. **The swipe of a card of « À lire » (RG-137).** Cards that slide sideways cannot also be swiped one by one: the same finger movement would mean two things. Recommended: keep the row of the mock-up, and turn the two actions chosen in Réglages into two buttons at the foot of each card (« Lu », « Épingler » at first). Same actions, same « Annuler », one touch instead of a drag; the long press stays. The other way: keep a column of cards that swipe, without the row. **Slice 6 waits for the answer; nothing else does.**

Decided alone, to be confirmed: the wording of RG-151 (design D8), and the precision to RG-122 (design D10).
