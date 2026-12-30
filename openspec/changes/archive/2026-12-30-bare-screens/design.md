# Design

Folder: `app/`. No migration, no contract, no prompt. Conventions: `docs/dev/conventions-app.md`, « Interface », « Mouvement ». Source of the looks: the mockup Ghislain chose on.

## Decisions

### D1. `WaitWave`: the sign of a wait

`ui/art/WaitWave.tsx`, over two new masks, one for each size, `wait-wave.png` and `wait-wave-small.png` (ADR-0056). The whole swell is drawn faint; over it, a frame narrower than it runs from one side to the other while its content goes back by as much, so that a stroke of ink seems to run along a swell that is still. Two linear CSS animations of the same time, made in `movements.ts` (`runOf`), on `transform` alone.

- `size`: `small` in a line or a button, `large` on a whole screen. It has no more height than the wheel it replaces: no text moves.
- `colour`: that of the text it is with.
- `label`: with one, VoiceOver reads it as a progress; without, it is a decoration, what is beside it saying the wait.
- With reduced motion nothing runs: the swell is whole and only breathes in opacity, as iOS keeps its own wheel turning.
- It does not rest after a minute as a decoration does (`useAmbient`): it says something. It is on the screen only while something runs. Nor does it rest on a screen that is mounted and not shown: a wait is short, and what would tell it apart needs a navigation the bricks of `ui/` may not have.

`ActivityIndicator` is then imported by nobody; ESLint forbids it.

### D2. `ShoppingSea`: the sea of the shopping list

`features/shopping/ShoppingSea.tsx`, under a transparent bar as the scene of Aujourd'hui (`headerTransparent`, `scrollEdgeEffects`). It uses `Wave`, `Mascot`, `useAmbient` and the looks of the hour that are already there (`lookAt`): the same sky as Aujourd'hui at the same minute.

- Its level is the share of the rows that are ticked. It moves by `transform`, in one movement, `swell` (900 ms, the curve of the swell), taken back from where it is by the next tick.
- What is written is always on the near water, even at its lowest: contrast 4.5:1 whatever the level and the hour. The text gives the water its height, so that a large text size never leaves it.
- It says what is left, with `RollingNumber`; all taken, « Tout est pris »; nothing in it, « Rien à acheter »; never received, « Liste pas encore reçue ». The last two were a message in the page: their explanation and their button stay under the sea.
- The mascot is behind the near wave, out of sight, until all is taken. It is hidden from VoiceOver; the text says it.
- A list opened with things already ticked has its level at once.
- With reduced motion, the level changes at once.

### D3. The name struck with ink

A stroke drawn from the left over each line of the name (`onTextLayout`), in the time of `trace`. A row already ticked when it is drawn is simply struck. With reduced motion, at once. VoiceOver reads the state of the box, as before. In the sheet of a recipe, nothing is struck, as before.

### D4. The looks of the aisles

`aisleLooks.ts`: a symbol and a colour of `categoryPalette` for each aisle, the title in `ui/Title`. The icon is hidden from VoiceOver.

### D5. Réglages

- `LogCard`: the state of the sync said by a title and a line, from what `useSyncState` already knows. It is on deep water in both themes. What is wrong is said by its words, never by a colour alone.
- `Tank`: a number, what it counts, and a level of water (`Wave`). The cost has the share of the budget. The night has no most: its level is `n / (n + 10)`, which is never full and says « more » or « less ». Read by VoiceOver as one element, the cost with its value as a progress.
- A row of settings gets an icon on a colour (`SettingsIcon`).
- « Le serveur » and the gestures unfold in their group (`Fold`), with `FoldArrow`: no new route. Folded, « Le serveur » already says « Joignable » or « Injoignable ».
- Réglages is a sheet: its surfaces stay flat (`ink-relief`).
- The statistics are read as before, once at each opening.

### D6. The dawns

`features/edition/Dawn.tsx`, drawn from `dawnLook(date, events, read)`, pure: the sky by the number of the day among four, the height of the sun by the number of events (nine and more: the highest), down and faded once the edition is read.

- `useMornings` keeps its shape for Aujourd'hui. A second hook, `usePastMornings`, reads each morning whole through the engine, as « Écartés ces 7 jours » does: at most seven, and the marks that wait are laid over.
- The main event is the first one that was not dismissed: general, then tech, then the next steps of what is followed. Not the order of the page, where « Tu suis » comes first: a next step says less of what the morning was. A title dismissed MUST NOT come back here.
- The mornings are under the name of their month, as in the mockup: a dawn says « Mardi 15 », which it has the room for, and VoiceOver reads the whole date.
- It opens with `ZoomLink`: the page grows from it.
- The sentence about the seven days is under the list, and under the message when there is none.

## Risks

- **Two seas on one screen cost more**: the drawings are the ones of Aujourd'hui, moved and never drawn again, and they rest after a minute.
- **A bar without ground over a list that scrolls**: as in Aujourd'hui, the colour of the bar follows what is under it.
