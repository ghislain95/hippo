# Tasks

Tests come first in each group and carry the names of their scenarios. No contract, no migration, no `make generate`: nothing of the server changes. No simulator before the grouped look of the redesign. 13 code tasks, in groups 2 to 5.

## 1. Base and rules

- [x] 1.1 `secondary-categories` and `review-deck` merged into the branch; the five modified requirements of `item-fiche` compared (two only write down what PR 126 delivered) with `openspec/specs/`; the names of design.md (« Base and numbers ») checked against their code; the lines of D3 added for `web-supplement` and `related-items` if they are there; `graphify update .`; `openspec validate fiche-redesign --strict`
- [x] 1.2 `docs/metier.md`: RG-149 and the sentence of RG-145, word for word from design.md; the numbers checked against every open branch
- [x] 1.3 `docs/glossary.md`: « Vocabulary » of design.md (« Sommaire », « Origine d'une fiche », « Fiche (écran) »)

## 2. A scroll that redraws nothing

- [x] 2.1 The percentage of `useReadingPosition` in a store read by the progress bar and the header alone (D7); `readingPosition.test.tsx` still green
- [x] 2.2 `FicheTemplate` memoised, its callbacks stable. Scenarios: « Scrolling redraws no section », « A fiche of 40,000 characters is whole »

## 3. The layouts

- [x] 3.1 `Lead` instead of `LeadBox`, `Facts` without a box around its rows, each template in one column (D2). Scenarios: « A long essential is whole », « One section leaves no empty place », « Fifteen sections are all open »
- [x] 3.2 The order of the eight templates and the main gesture at the top; `outlineOf` in the same order, with `{ key, title }`, and the card of the review adapted. Scenarios of « The essential comes first in every fiche », « The main gesture of a fiche is at its top » (« Both buttons open the whole Pas à pas » proves that `CookingMode` lost nothing; `CookingMode.tsx` itself is not modified), « The generic template… », « The tip template… »
- [x] 3.3 The eight examples at the largest text size and from heading to heading. Scenarios: « Every title is a heading », « Nothing is cut at the largest text size »
- [x] 3.4 `originOf`, by table, its line under the header, « Noté par toi » and « L'original ». Scenarios of « The fiche says in words where each thing comes from »
- [x] 3.5 `docs/spec-v1.md` (« Fiche »: screen, templates, origin), `docs/dev/conventions-app.md` (« Fiches et templates »: one column, `Lead`, `originOf`)

## 4. The table of contents

- [x] 4.1 `Anchor`, `useAnchors`, `offsetOf` by table (top, end of the content, bars), and the test that ties the anchors drawn to `outlineOf` on every example (D5)
- [x] 4.2 The state « away » of `useReadingPosition`, `readsAgain` by table, the place to come back to. Scenarios of « Going to a section is not reading »
- [x] 4.3 `FicheFooter`: the button, the bar of the review, « Reprendre » over the content, its height no longer subtracted. Scenarios of « A fiche of three sections or more offers its table of contents », « Reopening a fiche in progress offers to resume »
- [x] 4.4 `belowOf`, the route `contents/[id]`, `ContentsSheet`, its emitter, the jump and the focus. Scenarios of « The table of contents lists what the fiche really shows », « Choosing a section takes the fiche there », « The place read before a jump can be found again »
- [x] 4.5 `docs/spec-v1.md` (« Fiche »: table of contents, reading), `docs/dev/conventions-app.md` (routes, the footer of a fiche, how a new block below gets its line), `docs/dev/testing.md` (laying out the sections of a fiche)

## 5. Movement

- [x] 5.1 `useFollowedScroll` and `useStretch` in `ui/motion`, tested with the real engine; `TrackedScrollView` untouched (D6)
- [x] 5.2 The cover edge to edge, stretched and slower, still from a card of the review; the first screen in an `EntranceScope`. Scenarios of « The cover of a fiche fills the width and follows the scroll » and « What a fiche opens on arrives once »
- [x] 5.3 `RevealScope`, `Reveal` and `useReveals`, `settle()` before every scroll by the app, on the sections of the fiche. Scenarios of « What is further down enters once, when it first comes into view ». Can be dropped alone, with its requirement
- [x] 5.4 `docs/dev/conventions-app.md` (« Mouvement »: the four bricks, visible by default)
- [x] 5.5 After the review of the group: the sections passed are at rest at the end of a gesture even if Reanimated is told nothing (`stopped`); one brick, `Entrance`, for the fiche and the last page of the review; the values of a first reading apart (`entrances.firstReading`)

## 6. End

- [x] 6.1 The inventory table of design.md checked line by line against the code; « À vérifier sur l'appareil » copied into the list of the grouped look of the redesign; nothing of it said as seen
- [x] 6.2 `make check` green; `code-reviewer`, `/web-design-guidelines` and `/review-animations` on the uncommitted diff, findings settled; `/opsx:verify`
- [x] 6.3 `/opsx:archive` and post-archive: Purpose of `fiche-contents` and `app-motion`, E10-05 in `docs/backlog.md`, graph
- [x] 6.4 Just before the merge: `main` merged into the branch, RG-145 and RG-149 settled against `main` and the open pull requests
- [x] 6.5 `/dod-check` passes (make check green, definition of done in docs/dev/workflow.md)
