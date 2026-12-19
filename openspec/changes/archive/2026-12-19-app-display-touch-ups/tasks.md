## 1. Library large title

- [x] 1.1 On the iPhone 18 Pro simulator, against a local backend with fictional notes: a list scrolled until its title folds, then a filter changed; write what is seen in `design.md` D1.
- [x] 1.2 `BackToTop` goes back to the tallest header height, the height of now while a search is typed (D1). The scenarios « The large title unfolds again after a change of the filters » and « A search goes back to the top of the bar iOS shows while it is typed »; « A change of the filters or of the search goes back to the top » and « A sync does not move the list » still green.

## 2. Screen of an event

- [x] 2.1 `readItem` as an icon of the native bar, from the action of `storyActions` (D2). The three scenarios of « Opening the screen marks the event read », « Every control of the screen is tall enough ».
- [x] 2.2 `docs/spec-v1.md` (« L'écran de l'événement »).

## 3. Haptic tap of a swipe

- [x] 3.1 `npx expo install expo-haptics`; `ui/haptics`; `useSwipe` ticks at the third (D3). The three new scenarios of « A swipe beyond a third of the line does the action of its side ».
- [x] 3.2 `docs/spec-v1.md` (« Gestes sur une ligne »), `docs/dev/conventions-app.md` (« Glisser une ligne », « Dépendances »), `docs/backlog.md` (E5-10, « Après la V1 »).

## 4. Checks

- [x] 4.1 `make check` green.
- [x] 4.2 On the simulator: the title unfolds after a filter change, the envelope in the bar of an event, the swipes still do their action.
- [x] 4.3 `code-reviewer` on the whole diff, findings settled, then `/opsx:verify`.
- [x] 4.4 `/dod-check` passes.
