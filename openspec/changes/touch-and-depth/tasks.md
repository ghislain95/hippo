# Tasks

Ghislain chose on the mock-up on 25 December 2026 (`proposal.md`, « Decided by Ghislain »). No contract, no migration, nothing to generate but one drawing. Before each group: `graphify affected` on the brick it changes. Each group leaves `make check` green and is a commit of its own.

## 1. The drop of ink

- [ ] 1.1 Failing tests on the brick, with the real engine (`ui/motion/InkDrop.test.tsx`; a touch that has a target and a place in `src/testing/press.ts`): « A drop spreads from the finger », « Without a place, the drop starts from the middle », « A drop stays in what is touched », « A scroll that starts on a control leaves no drop », « Nothing of a drop is left at rest », « A second touch takes the place of the first drop », « VoiceOver does not meet the drop ». As they are: those of « What is pressed gives way under the finger », « An action does not wait for the movement », « A pressed control keeps its size with reduced motion », « The setting is followed while the app runs », « Content fades in without moving with reduced motion ».
- [ ] 1.2 `dropOf` in `ui/motion/movements.ts`, `InkDrop`, the `drop` of `Pressable` (D1).
- [ ] 1.3 Failing tests on the callers: « What has no surface has no drop », over the whole list of D1; « A drop leaves what is under it readable », computed over the tokens and the palette, pressed colours and opacities included.
- [ ] 1.4 `drop={null}` and the colours of their own, at the callers of D1.
- [ ] 1.5 Documentation: `docs/glossary.md` (« Goutte d'encre »), `docs/dev/conventions-app.md` (« Mouvement »: which control has a drop, which none), `docs/dev/testing.md` (« Doigt posé »: the place of a touch).

## 2. Three levels of relief

- [ ] 2.1 Failing tests, pure: « The three levels are told apart in both themes »; `tokens.test.ts` as it is (the extension and the widget get no shadow).
- [ ] 2.2 `shadows` in `tokens.json` and `theme.ts`, `ui/relief.ts` without its light, `raised` of `Pressable`, the level of a card in `SwipeRow` (D2).
- [ ] 2.3 Failing tests on the brick: « A held card goes down one level », « A shadow is never animated », « A swiped card keeps its shadow ». As they are: the tests of `SwipeRow`.
- [ ] 2.4 Failing tests on the screens: « What opens on a page is raised at its level », « What is flat stays flat », « Each surface casts one shadow », « A long list casts one shadow a band ».
- [ ] 2.5 The surfaces of Aujourd'hui: `ItemCard`, `ResumeCard`, `ForgottenBlock`, the line of a read edition, `ToSendBlock`, `BudgetAlert` (D6).
- [ ] 2.6 The surfaces of the Bibliothèque: `CategoryTile`, `Shortcuts`, `ShelfSection`, the last row of a band in `ItemRow`; the groups of `FollowsScreen` and `PastEditionsScreen` (D6).
- [ ] 2.7 « The copy that is dragged is held », failing, then `DragCopy` on the level of the theme, its own shadow removed.
- [ ] 2.8 « The thread passes under the shadows », failing, then the rooms behind their neighbours (D8). As they are: the tests of `today-thread`.
- [ ] 2.9 « What is written under a card is readable », computed over the tokens.
- [ ] 2.10 Documentation: `docs/glossary.md` (« Relief »), `docs/dev/conventions-app.md` (« Interface »: the levels, one layer, what clips, the limit in a list), `docs/spec-v1.md` (Aujourd'hui, Bibliothèque).

## 3. The sun on the page

- [ ] 3.1 Failing tests, pure: « The shadows point away from the sun », « The shadows change from one minute to the next without a jump », over 1,440 minutes.
- [ ] 3.2 `castBy` and `LightScope` in `ui/relief.ts`, given by `SceneClock` (D3).
- [ ] 3.3 Failing tests on the screen: « A minute draws only the shadows again », « Other screens do not follow the sun ».
- [ ] 3.4 Documentation: `docs/dev/conventions-app.md` (« La scène d'Aujourd'hui »: its light goes to the page), `docs/spec-v1.md` (Aujourd'hui).

## 4. Titles that rise

- [ ] 4.1 Failing tests on the brick, with the real engine (`ui/Title.test.tsx`): « A title is one text, there before it has risen », « A title whose movement does not start is at its place », « A title that rises keeps its accents and its place ».
- [ ] 4.2 `titleRiseOf` and the share of the part in `ui/motion/movements.ts`, the context of `Reveal`, `rises` of `Title` (D4). As they are: the tests of `Reveal`.
- [ ] 4.3 Failing tests on Aujourd'hui: « The title of a part rises as the part enters », « The title of the edition rises when it is first shown », « « À lire » enters when the scroll reaches it » (its title too); « The return to the top hides nothing » as it is.
- [ ] 4.4 The heads of « Ce matin » and « À lire » as parts; `rises` in `EditionView`, `EditionSection`, `FollowedSection`, `ReadingBlock`, `ForgottenBlock`.
- [ ] 4.5 Failing tests on the fiche: « The titles of a fiche rise at its first reading », « The titles of a fiche already read are simply there », « The « Sommaire » finds titles at their place ». As they are: those of « What a fiche opens on arrives once » and « A scroll does not redraw the fiche ».
- [ ] 4.6 `rises` in `ItemTitle` and `SectionTitle`.
- [ ] 4.7 Documentation: `docs/dev/conventions-app.md` (« Mouvement »: a title that rises), `docs/dev/testing.md` (reading one), `docs/spec-v1.md` (Aujourd'hui, the fiche).

## 5. The stroke under a title

- [ ] 5.1 Failing tests: on `strokeTipOf`, « Every stroke is whole at the end of the page »; `app/art/stroke.test.js`, the size of the drawing against the one of the app.
- [ ] 5.2 `app/art/ink-stroke.svg`, `make art` (a Mac), `ui/motion/stroke.ts`, `InkStroke` and `StrokeScope` in `ui/art/InkStroke.tsx` (D5).
- [ ] 5.3 Failing tests on the screens: « The stroke is drawn as its title goes up the screen », « Where nothing enters, the stroke is whole and still », « VoiceOver does not meet the stroke », « The scroll draws no stroke again », « With reduced motion no ink spreads, rises nor is drawn ». As they are: « A drawing follows the scroll by its share », « Under a native bar, a drawing is at rest at the top of the screen », « A drawing that follows the scroll stays still with reduced motion ».
- [ ] 5.4 The strokes of Aujourd'hui (`usePageScroll`, the three heads) and of the fiche (`FicheScreen`, `SectionTitle`).
- [ ] 5.5 « Nothing that lived has left Aujourd'hui », with the answer, the glitter, the thread and its swimmer; « Nothing more moves by itself », against the lists of `living.test.tsx`, which do not change.
- [ ] 5.6 Documentation: `docs/glossary.md` (« Trait d'encre »; « Fil d'encre » made precise), `app/art/README.md`, `docs/dev/conventions-app.md` (« Interface »: drawings), `docs/spec-v1.md` (Aujourd'hui, the fiche), `docs/backlog.md` (E10-13, E10-17, and `cards-that-open` next).

## 6. Integration checks

- [ ] 6.1 `make check` is green.
- [ ] 6.2 `code-reviewer` on the uncommitted diff, `/web-design-guidelines` and `/review-animations`, findings settled.
- [ ] 6.3 One pass on the simulator, iPhone 18 Pro, over the five points of `design.md` (« To look at on the simulator »); then it is shut down.
- [ ] 6.4 `/opsx:verify`: every scenario of the deltas named by a test.
- [ ] 6.5 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)
