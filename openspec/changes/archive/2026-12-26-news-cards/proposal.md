# Proposal

Backlog: E10-15 (epic « Refonte visuelle »).

Rules: RG-122, RG-123, RG-125, RG-128 and RG-133 (reworded, `design.md`, « Rules to write »), RG-97, RG-102, RG-114, RG-124, RG-129, RG-134, RG-136 · ADRs: ADR-0018, ADR-0051, ADR-0056, ADR-0057. No new ADR.

## Why

On 25 December 2026 Ghislain said of the news and the watch: « j'aimerais un peu la même chose que t'as fait pour la revue avec les cartes », the list first, then the news touched opening as a card, and « vraiment y aller à fond » on the movements.

Today a line of the edition slides in a flat page from the right. « Précédente » and « Suivante » replace that page at once, without a movement, and after the last event there is nothing: the end of the edition is only in the list.

On 26 December Ghislain added what the gesture is for: « on ouvre la 1ère carte, on la slide vers la gauche pour passer à la suivante (comme un livre qu'on passe les pages), et donc la nouvelle 1 est lue », and « parfois y a des nouvelles dont le titre suffit ». The actions then need no place in the text: « un truc propre » at the bottom.

## What Changes

- **The line touched grows into a card**, by the zoom of iOS the other cards already use.
- **The events are cards side by side, turned as the pages of a book.** A swipe brings the next or the one before, one at a time; the edge of the neighbours shows. « Précédente » and « Suivante » leave the bar.
- **A card that stops in front is read, and so is every card passed**, even fast. One only seen at the edge, or brought half way then let go, stays unread.
- **The bar at the bottom carries the actions**: « Garder », « Suivre », « Pas pour moi », « Non lue », in one pill of glass, each an icon and a word. Each shows that it is done, is felt under the finger, and is undone by the same touch. The envelope and the buttons of the page leave.
- **The card says what a button cannot**: the medium that would be kept, with « Autre média »; where the item is, with « Ouvrir »; why an event cannot be followed.
- **« Pas pour moi » turns the page.** The event leaves the list at once; its card stays at its place, marked « Écartée », until the cards are closed.
- **« 3 sur 9 » in the bar at the top**, which opens a small menu, « Suivante » and « Précédente », for who cannot swipe.
- **A head in the colour of the section** (« Tu suis », « Actualités », « Ta veille »), with the ink curves of the event above its title.
- **A last card, the end of the edition**: the sea rises with the finger, the mascot reads on it and falls asleep once the edition is read. « J'ai terminé » is there too, and stays at the end of the list.
- **The list follows.** Left on another event than the one touched, the cards close to the middle of the screen, over the line of the event read last, which settles. Never into the line of another.
- **The sea rises at the end of the list too**, as Ghislain chose for the end of the edition.

**What stays alive, unchanged**: the scene of Aujourd'hui, the ink thread and its swimmer, the strokes and titles that rise, the band of the first event of « Actualités », the swipe and the menu of a line, the bar of glass, « Écartée. » with « Annuler ». Tests that exist hold them, and stay as they are.

No sideways gesture files or dismisses anything: a swipe turns a page.

**What is lost**:

- An event dismissed on the other iPhone while the cards are open keeps its card until they are closed: the cards do not move under the finger. Today it leaves the walk at once.
- « Suivante » under the thumb: the finger turns the page, or the menu of the place, in two touches.
- « Garder le lien » written on the button: the bar has room for « Garder »; the card says before that there will be no fiche, and VoiceOver still reads the whole.
- « La suite, les matins où il y a du nouveau. » under « Suivre »: VoiceOver alone reads it, and « Suivie » says « Dès la prochaine édition » after.
- A title in grey no longer means that the event was read through: it may only have been passed.
- The page of an event no longer stretches when it is pulled: opened from its line, it closes.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `story-screen`: the cards side by side, what makes an event read, the place and its menu, the bar of actions, keeping and its undoing from the bar, « Pas pour moi » and « Annuler », the head of a card, the last card, the movements, VoiceOver.
- `follow-screens`: « Suivre » and « Suivie » in the bar, what the card says of them.
- `edition-gestures`: without network too, the message of a keeping names its medium and says whether there will be a fiche.
- `card-opening`: a line of the edition grows, goes back into itself or into none, and settles.
- `edition-screen`: the list follows the card in front, « J'ai terminé » on the last card, the sea at the end.
- `floating-bars`: the tabs come back as an event closes; its bar holds four actions in one glass, goes down on the last card, and is not there at the accessibility sizes.
- `ink-drawings`: two more places for the mascot.

## Non-goals

- **E10-16**: « Nouvelles suivies » and « Ta veille » made again, the links under the edition as tiles, « À lire » as a pile, « À jour » only when something waits. Nothing of them is touched.
- The list itself: its lines stay flat, its sections, its folds and its gestures as they are.
- The deck of the review reused: it files with a sideways gesture, here a gesture only turns a page (`design.md`, D2).
- A picture for an event: an edition has none, and none is asked for.
- The swipes and the menu of a line (RG-134), and its « Ne plus suivre »: as they are. Its « Annuler » only becomes surer.
- A fifth action, a menu « ⋯ » in the bar, an order of the actions to choose.
- A new gesture setting, a time to stay on a card before it is read, a card kept between two openings.

## Impact

- **AI cost, private items, persisted data, API contract, migration, prompt and fiche schemas**: none. Nothing new is read, sent nor kept; an edition holds public articles only.
- **`user_id`** (RG-90): no query is added or changed, on the server or in the copy.
- **Dependencies**: none, npm or native. The app is not rebuilt natively.
- **Data**: more events are marked read than today, by the rule Ghislain chose; « Non lue » and the line put one back. Nothing is deleted that « Annuler » did not already delete, with the same refusals (RG-125).
- **Memory and battery**: three cards drawn at most, whatever the edition. Nothing moves by itself but the mascot and the water under it, on the card in front, for a minute.
- **Way back**: `grows` false in `ui/zoom.ts` makes the opening a push again; the cards do not depend on it.
- **Order of merges**: `filing-sheet` is merged. No other change is open on these capabilities.
- **User QA: yes**, by daily use. No measure on the iPhone.

## Decided by Ghislain

On 25 December 2026:

1. The list first; the event touched grows into a card.
2. Cards side by side; a swipe brings the next.
3. The tabs leave while one reads.
4. « J'ai terminé » stays at the end of the edition, and RG-123 does not change on it. The sea rises at the end of the edition.
5. Nothing alive leaves.

On 26 December 2026, which closes the two questions of the first framing:

6. **A card one passes is read.** One swipes to the next « et donc la nouvelle 1 est lue »; a title is sometimes enough. RG-123 changes (`design.md`, D5).
7. **The next and the one before are reached by swiping**, « avec les gestes gauche droite », no longer by buttons.
8. **« Garder », « Suivre », « Pas pour moi », « Non lue » are buttons at the bottom**, « un truc propre », native or not. RG-122, RG-125 and RG-128 change with it (D7).

Chosen here, under these decisions, and shown to Ghislain by daily use: the menu of the place (D6); « Pas pour moi » that brings the next card, which RG-133 allows (D4); the same touch that undoes; the words of the rules.

## Open questions

None.
