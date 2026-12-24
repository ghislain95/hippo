# Tasks

Tests first: each scenario of the deltas is one test that bears its name. D1 to D12 are the decisions of `design.md`. No contract, no migration, no `make generate`: nothing of the server changes, nor the tables of the copy.

Order: 1 first, once `art-direction` is merged. Then **2 and 5 in parallel**; 3 after 2; **4 and 6.1 to 6.3 in parallel** after 3; 7 after 6.2; **6.4 to 6.7 only once Ghislain has answered question 1**. 8 last. Groups that go together share a few lines of `TodayScreen.tsx`, `docs/spec-v1.md`, `docs/dev/conventions-app.md` and `docs/glossary.md`, nothing else. Each group is a PR of its own, `make check` green. No simulator before 8.3.

## 1. Base

- [ ] 1.1 `art-direction` merged into the branch and archived; its texts of « Titles are in the title font », « The app shows the cover, or the pattern of the item, in one place » and « The mascot has four poses and says nothing » compared with those modified here; the names of components of `design.md` checked against its code; `graphify update .`; `openspec validate today-scene --strict`
- [ ] 1.2 `docs/backlog.md`: E10-03 names the change `today-scene`; RG-151 still free on every open branch

## 2. Drawings and colours of the scene (beside 5)

- [ ] 2.1 `app/art/wave.svg` and the edge `ink-line-above` in `build.mjs` (D2, D5); `make art`; images and manifest committed; the test of the manifest green. `app/art/README.md`
- [ ] 2.2 Failing test, then `scene/moments.ts` (D1): the six moments, their colours, the place of the sun. Scenarios: « The scene has the look of the hour », « The mascot sleeps, wakes and reads » (the table alone), « Every hour is readable in both themes »
- [ ] 2.3 Failing test, then the ground of `Mascot` (dark or light, the theme's by default). Scenario: « The mascot keeps its edge under a night sky »
- [ ] 2.4 Failing tests on the real engine, then `driftOf` and `Wave` (D3). Scenarios: « The waves drift », « The waves are still with reduced motion »
- [ ] 2.5 `docs/dev/conventions-app.md` (« Mouvement »: `driftOf`; « Interface »: colours of a drawing, by moment), `docs/glossary.md` (**Moment**)

## 3. The scene on Aujourd'hui, still

- [ ] 3.1 Failing tests, then `sceneText.ts` (D6), `blockLine` and `blockLabel` split. Scenarios of « The scene says the date and one thing to do » and « The scene tells what the AI filed since the last review »
- [ ] 3.2 Failing tests, then `sceneSizes.ts` and `TodayScene` (D4): sky, sun, waves, mascot, panel, ink line, bleeding under the bar. Scenarios of « The scene leaves room for what follows, at any text size », « What the scene says is never cut », « VoiceOver reads the scene in words », and « Night falls while the scene is shown », « The dark theme keeps a dark sky in the morning », « The scene follows the phone, the edition follows Paris »
- [ ] 3.3 Failing tests, then the bar of the index of Aujourd'hui (D5): transparent, no large title, the title in its colour, the tint of `headerIcon`, the status bar and its place in the root layout. Scenarios: « The status bar and the buttons follow the sky », « Another screen takes the status bar back », « The title is there at the top too », and « The large title of a tab follows the text size », now on the Bibliothèque
- [ ] 3.4 Failing tests, then `TodayScreen` in the order of D9; `ReviewBlock` removed. Scenarios: « « Faire la revue » opens the review », « The captures to send come right under the scene » (two), « Aujourd'hui alerts when the budget is reached » (four), « Aujourd'hui is in order » but for the forgotten item, and in `review-screen` « The block disappears once the sync brings the new review date » and « An item analysed during the review keeps the block »
- [ ] 3.5 `docs/metier.md`: the precision of RG-122, word for word from D10, dated. `docs/glossary.md`: **Scène d'Aujourd'hui**, **Revue de la nuit** (bloc), **Aujourd'hui**. `docs/spec-v1.md`: the row « Aujourd'hui » of the screens, « Le bloc d'Aujourd'hui » (its place). `docs/dev/conventions-app.md`: `features/today/scene/`, the status bar

## 4. The scene moves (beside 5, 6 and 7)

- [ ] 4.1 Failing tests on the real engine, then the dive (D3). Scenarios of « The mascot dives as the page is scrolled »
- [ ] 4.2 Failing tests, then the strip (D5). Scenarios: « The strip comes when the scene is passed », « The strip has the colour of the water it follows », « « J'ai terminé » brings the scene back »
- [ ] 4.3 Failing tests, then one `useAmbient` for the scene. Scenarios: « The waves rest when they are not seen », « The waves rest after a minute »
- [ ] 4.4 Failing tests, then the hop and the entrances of the blocks. Scenarios of « The mascot greets the end of the edition » and « The blocks under the scene enter once »
- [ ] 4.5 `docs/dev/conventions-app.md` (« Mouvement »: what follows the scroll of Aujourd'hui), `docs/dev/testing.md` if a new helper is needed

## 5. The edition, flat (beside 2, 3, 4, 6 and 7)

- [ ] 5.1 Failing tests, then `EditionSection`, `FollowedSection` and the background of `SwipeRow` for a line (D10). The four former scenarios of « The edition is scanned by its titles and has an end », and « A previous morning is laid out the same »
- [ ] 5.2 Failing tests, then `StoryRow`: title font, dot, grey when read. Scenarios of « A line tells whether its event is read », « Titles and texts have each their font »; those of `edition-gestures` stay green
- [ ] 5.3 Failing tests, then the leading event. Scenarios: « The first event of Actualités leads », « The leading event has no band at the largest texts »
- [ ] 5.4 `docs/spec-v1.md` (« L'édition dans l'appli »: lines, leading event, dot), `docs/metier.md` (« liste » in RG-122, with 3.5 if it is not merged yet)

## 6. Covers

- [ ] 6.1 Failing tests, then the ink under a title (D7), pure. Scenario: « A title is readable on a white picture »
- [ ] 6.2 Failing tests, then `CoverCard` and its places in `CoverImage`; `ResumeCard` drawn with it, `ZoomLink`. Scenarios of « « Reprendre la lecture » shows the item read last », « The cards leave their pictures at the largest texts » for the card to resume; those of « A card tells what the item is », « A card tells where the item stands » and « A card is one accessible button » stay green
- [ ] 6.3 `docs/spec-v1.md` (« Couverture d'un lien dans l'appli »: « Reprendre la lecture »), `docs/dev/conventions-app.md` (a title on a picture)
- [ ] 6.4 **Waits for question 1.** `docs/metier.md`: RG-137 from D11, dated with the day of the answer. If the answer is no: the deltas named in D11 dropped, each card of « À lire » a `CoverCard` inside `SwipeRow`, and 6.5 and 6.6 fall
- [ ] 6.5 Failing tests, then the row of « À lire » and the two buttons of a card (D11); `SwipeRow` keeps its line shape only. Scenarios of `item-gestures`, « The cards of À lire slide sideways », « A card shows the cover of its item », and « À lire does not use the setting of the edition »; the three former scenarios of « « À lire » shows the newest items ready to read » stay green
- [ ] 6.6 Failing tests, then the labels of Réglages and of the sheet of a side. Scenarios of `settings-screen`
- [ ] 6.7 `docs/glossary.md` (**Gestes de « À lire »**), `docs/spec-v1.md` (« Gestes sur une carte d'« À lire » », Réglages), `docs/dev/conventions-app.md` (shapes of `SwipeRow`)

## 7. The item that comes back up (beside 4 and 5)

- [ ] 7.1 `docs/metier.md`: RG-151, word for word from D8 or as Ghislain corrects it; `docs/glossary.md`: **Élément oublié**
- [ ] 7.2 Failing tests on a real copy, then `forgottenItem` and `hashOf` in a module of its own, the patterns unchanged. Scenarios: « The same item stays all day », « Another day draws again », « What À lire shows does not come back up », « Neither recent, pending nor read items come back up »
- [ ] 7.3 Failing tests, then `ForgottenBlock` and « il y a 2 mois » in `ui/dates.ts` (days, months, years; one and several). Scenarios: « An old item comes back up », « An item read gives its place », « A private item may come back up », « Aujourd'hui is in order » whole, « Reprendre la lecture has no button of its own »
- [ ] 7.4 `docs/spec-v1.md` (screen Aujourd'hui, « Hors ligne »: what the copy is asked for)

## 8. Integration checks

- [ ] 8.1 `make check` is green
- [ ] 8.2 `code-reviewer` on the uncommitted diff and `/web-design-guidelines`, findings settled
- [ ] 8.3 The grouped look of `design.md` (« To check on a device »), once, light and dark, then the simulator shut down
- [ ] 8.4 `/opsx:verify`: every scenario of the deltas named by a test
- [ ] 8.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)
