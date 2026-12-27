# Proposal

Backlog: E10-16 (epic « Refonte visuelle »), its second half; the first, Aujourd'hui, is `today-pile`.

Rules: RG-72, RG-126, RG-127, RG-128, RG-129, which do not change; RG-141, made precise by where a weight is chosen · ADRs: ADR-0051, ADR-0056. No new rule, no new ADR.

## Why

Ghislain agreed on 25 December 2026 to the mock-up of the cards and its table « Le reste de l'appli ». Three screens still look like settings, or like nothing: « Nouvelles suivies » is a page almost empty, « Ta veille » looks like the settings of the iPhone, and the card of a category proposed by the AI is three quarters empty, with a name one can only change after accepting it in a prompt. Two warnings, a source that no longer answers and a disagreement between media, cannot be seen on the light page: their ground is at 1.00:1 of it.

## What Changes

- **« Nouvelles suivies »: a thread of ink for each story**, one step a morning, with a dot for each morning that brought something new. This morning's dot stands out. The ink is drawn once, as the page opens. A story opens as today.
- **« Ta veille »: the topics are cards in their colour**, with their curves of ink. The weight of a topic shows as ink that fills a third, two thirds or the whole of a gauge, and is set by the finger there. The topics proposed are pale cards. Everything that can be set today still can.
- **The card of a proposal shows the items it is about**, their covers in a fan and their titles, and its name is changed in place, on the card, before it is accepted.
- **The two warnings have an edge**, as those of a fiche since the last fix.

**What stays alive, unchanged**: the thread of a story and its dots, the drop of ink and the shadows of what opens, the cards of the review that lean, fly and pile up, its night and its mascot, the thread of ink and the scene of Aujourd'hui. Their tests are kept.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `follow-screens`: the list shows the thread of each story; its rows are cards.
- `news-choices-screen`: the topics are cards; a weight is set on them; the edge of a failure.
- `review-screen`: the items of a proposal in a fan; its name changed on its card.
- `story-screen`: the edge of a disagreement.
- `ink-drawings`: one more drawing, the thread of a story.

## Non-goals

- The screen of a thread, the page of a topic but its weight, which stays, the side « Sources », the forms.
- Setting the weight from Aujourd'hui, or a finer weight than three.
- Touching a cover of the fan to open its item.
- Changing the name in place in the list « Tout voir » of the review, or at the accessibility text sizes: the native prompt stays there (`design.md`, D6).

## Impact

- **AI cost, API contract, migration, persisted data, prompt and fiche schemas**: none. The mornings of a story and the weight of a topic are already read by the app; the items of a proposal are read in the copy.
- **Private items**: a private item of a proposed category is in its fan, on the iPhone only, as it is in the review. Nothing more is sent (RG-12).
- **Dependencies**: none. One image is added, drawn by `make art`.
- **User QA: yes**, after a pass on the simulator.

## Decided by Ghislain

On 25 December 2026, on the mock-up of the cards: « Un fil à l'encre par histoire, un point par matin où il y a eu du nouveau. », « Tes sujets en cartes de couleur, avec leur poids visible, réglable au doigt. », « Les éléments concernés montrés en éventail, et le nom modifiable avant d'accepter. »

## Decided here, to confirm by use

- A thread shows the last fifteen mornings, the time after which a quiet story stops by itself.
- The gauge of a weight fills with the places it gives: 1, 2 or 3.
- RG-141 says that a weight is also set on the card of its topic.
