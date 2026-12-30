# Design

## Context

`forgottenItem` (RG-151) draws an item each day without storing anything: a rank computed from the day and the id. The bottle has one more promise to keep, « elle ne revient pas si tu l'ignores », and the app must keep it without a list of what was ignored.

## Decisions

### D1. One Sunday for each reading

`bottleItem(db, { now, shown })` in `features/offline/queries.ts`, null on every day but Sunday, by the clock of the phone.

- The candidates: read as the user calls it (`isRead`, RG-75: opened is enough), a fiche, and `read_progress_at` more than 30 days ago (in days of the phone, as RG-151). The item of « Reprendre la lecture » is left out: it is not there twice.
- Each has **one Sunday only**: the first one 30 days are over on, plus a number of weeks from 0 to 7 drawn from its id and its `read_progress_at`. On that Sunday it may be in the bottle; on every other, never. Among those of the same Sunday, the lowest `rankOn` is drawn.
- So an item ignored never comes back, nothing is stored, two iPhones say the same, and it works offline. Read again, its date changes, and it gets a new Sunday, much later.
- Items of a Sunday that were not drawn have lost it. This is accepted: the bottle is a chance, not a list; « Bibliothèque » still has them all.
- An item opened from the bottle and read on leaves the draw, and another may take its place the same Sunday, as in RG-151.

Rejected: keeping the ids already shown in `expo-sqlite/kv-store`: a list that grows, one for each iPhone, for a decoration.

### D2. The bottle on the water

- The drawing is `app/art/bottle.svg`, one image in full colours (`make art`), glass, cork, a rolled paper, with its ink outline and, by night, the edge the mascot has.
- It floats at the left of the scene, between the middle wave and the front one, tilted, cut by the water at its lower third. It goes up and down and leans with the swell while `useAmbient` of the scene says so, by one of the movements that exist; it leaves with the scroll as the middle wave does (`Layer`).
- It never covers the date nor a text: over the water, on the side the mascot is not.
- It is a button, at least 44 points, « Une bouteille à la mer », with its state unfolded or not. VoiceOver, which reads the screen from its top, meets it where it is seen: after the date, before the sentence. The drawing itself is silent, and its place for a finger is in the view of the water, as `ScenePress`.

### D3. What it holds

- Touched, it gives a drop, and a card unfolds under the scene (`Fold`), pushing the page: « Une bouteille à la mer » as its title, then the card of the item, the one of « Remonté à la surface » with other words under it: « Lu le 14 mars, et gardé depuis » (with the year when it is another one). Not « pas rouvert depuis », as on the mockup: a fiche read to its end, then read again, may keep its first date, and the app must not say what it does not know. A second touch folds it back.
- The card is the button that opens the fiche, which grows from it (`ZoomLink`). Two gestures: nothing is opened by a touch of curiosity.
- At the accessibility text sizes nothing else changes.
- With reduced motion, the bottle is still and the card is there at once.

### D4. The phase of the moon

`ui/art/moonPhase.ts`, pure: `moonAt(ms)` gives how much of it is lit (0 to 1), whether it grows, and its name. The angle of phase is that of Meeus, *Astronomical Algorithms*, chapter 48 (formula 48.4), right to less than a degree over this century: no table, no network, no position.

- Eight names: « Nouvelle lune », « Premier croissant », « Premier quartier », « Lune gibbeuse croissante », « Pleine lune », « Lune gibbeuse décroissante », « Dernier quartier », « Dernier croissant ». The four that are an instant last the day around it: 6.1 degrees on each side of it, half of what the moon goes in a day.

### D5. The moon that is drawn

`ui/art/Moon.tsx`: a dark disc, its lit half, and an ellipse over them, lit or dark, as wide as the cosine of the angle. Plain views and `transform`, no image: every phase is exact. Lit on the right while it grows, as seen from France.

- **The night of the review**: in the sky, on the side and over the head of the mascot, its name under it. VoiceOver reads the name (« Lune : dernier quartier »). It comes with the night and does not move by itself. On a window too low for it, the texts and the mascot win: it is smaller, never over them.
- **Aujourd'hui**: where the full disc was, with its rings. Silent, as before.
- The hour it is computed at is the one of the scene, and for the review the one the night rises at.

## Risks

- **A journey**: the Sunday follows the time zone of the iPhone. A reading late in the evening may have another Sunday in Tokyo than in Paris, a week apart: an item ignored can then come back once. Accepted, rather than one zone for a rule that speaks of the days of the iPhone.
- **A bottle that never comes**: until 30 days after the first items were read, and on a Sunday that has none. The page is then as it is today.
- **A bottle taken for an action to do**: it has no count, no dot, and is not in the sentence of the scene.
