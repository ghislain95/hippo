# review-screen Specification Delta

## ADDED Requirements

### Requirement: Plus tard sends the card of an item to the bottom of the pile
Under the card of an item, « Plus tard » SHALL put it at the bottom of the pile and show the next one: the place shown and the number of cards do not change, and the row of categories neither. Come back in front, the card SHALL say « Remise à plus tard », and VoiceOver SHALL read it. The message « Remise en bas de la pile. » SHALL offer « Annuler », which does what « Précédente » does; it SHALL leave as soon as anything else is done to a card. « Plus tard », « Corriger » and « Bien rangé » SHALL stand at the bottom of the screen in this order, the first two with an icon over their word in one pill. Putting a card off MUST NOT send, queue nor keep anything. No swipe does it. The card of a proposal keeps its own « Plus tard », which passes it (RG-71, RG-73, RG-148, ADR-0057).

#### Scenario: A card put off comes back after the others
- **GIVEN** a review of Helm, Tarte tatin and Vélo
- **WHEN** « Plus tard » is pressed on Helm, then « Bien rangé » on the two others
- **THEN** Tarte tatin was shown with « 1 sur 3 », then Vélo with « 2 sur 3 », then Helm with « 3 sur 3 » and « Remise à plus tard », and the server received nothing but the review and its sync

#### Scenario: Annuler of the message brings the card put off back
- **GIVEN** Helm just put off, Tarte tatin being shown
- **WHEN** « Annuler » is pressed in « Remise en bas de la pile. »
- **THEN** Helm is shown again with « 1 sur 3 », without « Remise à plus tard »

#### Scenario: The message of a card put off leaves with the next gesture
- **GIVEN** Helm just put off, and its message shown
- **WHEN** « Bien rangé » is pressed on Tarte tatin
- **THEN** « Remise en bas de la pile. » is no longer shown

#### Scenario: A card put off is passed as any other
- **GIVEN** Helm, in Tech, put off, then in front again
- **WHEN** « Bien rangé » is pressed
- **THEN** its card goes to Tech, and « Tout est vu » is shown after the last card

#### Scenario: The three gestures stand under the card of an item
- **WHEN** the card of an item is shown, then the one of an untreated proposal
- **THEN** « Plus tard », « Corriger » and « Bien rangé » are under the first, in this order, each with its icon, and « Plus tard » alone under the second

### Requirement: The pile steps aside to let a card go under it
As a card is put off, the pile SHALL step aside to the right, smaller, its first four cards seen one behind the other, each with an edge in the colour of its category; the card SHALL be drawn out on the left, whole and marked « Remise à plus tard », then go in under the others, which move up by one place, and the pile SHALL come back to its place: in about one second, and in about two thirds of it when another card was put off less than four seconds before. « Précédente » SHALL play it the other way round. The buttons SHALL answer from the start, whatever moves; the cards take no finger until the pile is back. Whatever stops the movement, the cards SHALL end at their place (RG-148, ADR-0051).

#### Scenario: The card is drawn out, then goes under the others
- **GIVEN** a review of five items, with the real engine of the movements
- **WHEN** « Plus tard » is pressed
- **THEN** the first card is over the others and on the left of the pile half-way, under them at the end, the second is in front at its full size and place, and nothing is left drawn of the first one

#### Scenario: A pile of two exchanges its cards
- **GIVEN** a review of two items
- **WHEN** « Plus tard » is pressed
- **THEN** at the end the second card is in front, and the first one behind it, at the place of the next card

#### Scenario: The buttons answer while the pile moves
- **GIVEN** a card just put off, the pile being aside
- **WHEN** « Bien rangé » is pressed
- **THEN** the card in front is passed at once, « 2 sur 5 », and every card ends at its place

#### Scenario: A second card put off soon after goes faster
- **GIVEN** a card put off, and the pile back at its place
- **WHEN** another card is put off two seconds later, then another one five seconds after that
- **THEN** the second movement is shorter than the first, and the third as long as the first

### Requirement: What was put off twice waits for the last page, which offers to keep it
A card put off again once it came back, or put off when no other card is left in the pile, SHALL be laid aside: it leaves by the top, « Mise de côté jusqu'à la fin. » is said when other cards are left, and it comes back no more by itself. After the last card, when at least one was laid aside, the last page SHALL say « Une fiche t'attend » or « 2 fiches t'attendent » in place of « Tout est vu », that they stay in the review and will be found tomorrow with those of the night, and how many proposals are left untreated; it SHALL offer « Garder pour demain », first, which closes the review and sends nothing, and « Terminer quand même », which completes it as « Terminer » does, everything counted as right. It is the last page in everything else (RG-71, RG-73, RG-148).

#### Scenario: A card put off twice is laid aside
- **GIVEN** a review of Helm and Tarte tatin, Helm put off, then Tarte tatin passed
- **WHEN** « Plus tard » is pressed on Helm
- **THEN** « Une fiche t'attend » is shown, with « Garder pour demain » and « Terminer quand même », and neither « Tout est vu » nor « Terminer la revue »

#### Scenario: The only card left is laid aside at once
- **GIVEN** a review of one item
- **WHEN** « Plus tard » is pressed
- **THEN** « Une fiche t'attend » is shown

#### Scenario: Two cards laid aside are counted
- **GIVEN** a review of Helm, Tarte tatin and Vélo, and one untreated proposal passed
- **WHEN** Vélo is passed, and the two others put off twice
- **THEN** « Mise de côté jusqu'à la fin. » was said for the first one only, and « 2 fiches t'attendent » is shown with « 1 proposition non traitée reviendra à la prochaine revue. »

#### Scenario: Garder pour demain leaves the review as it is
- **GIVEN** a review of three items, two passed and one laid aside
- **WHEN** « Garder pour demain » is pressed, then the review opened again
- **THEN** Aujourd'hui was shown with « Faire la revue », the server received no completion, and « 3 sur 3 » is shown on the item laid aside

#### Scenario: Terminer quand même completes the review
- **GIVEN** the last page saying « Une fiche t'attend »
- **WHEN** « Terminer quand même » is pressed
- **THEN** the server received one completion with the `reviewed_until` it had answered, and Aujourd'hui is shown

#### Scenario: The list holds what was laid aside
- **GIVEN** the last page saying « Une fiche t'attend »
- **WHEN** « Liste » is pressed, then « Cartes »
- **THEN** the item was in the list, and « Une fiche t'attend » is shown again

### Requirement: An item that leaves the review while it is open takes its card away
An item deleted while the review is open SHALL leave it: no card, no row of the list, and one less in the number of cards and in the count of items filed. So SHALL an item asked to be analysed again tonight, which the next review brings back. Done from the fiche of its card, its card SHALL still be the one shown until the fiche is closed, with what it said, then leave by itself: deleted, it dissolves where it is; to be analysed again, it rises and leaves by the top, and « Analyse cette nuit. Elle reviendra demain. » is said. A card already passed, put off or laid aside SHALL leave in the same way, unseen. A deletion or an analysis the server did not accept MUST NOT take anything away. When nothing is left, the last page SHALL be shown (RG-33, RG-70, RG-148).

#### Scenario: An item deleted from its fiche has no card any more
- **GIVEN** a review of Helm, Tarte tatin and Vélo, and the fiche of Helm opened from its card
- **WHEN** « Supprimer » is chosen and confirmed, and the server answers `204`
- **THEN** the review is shown on Tarte tatin with « 1 sur 2 », « 2 éléments rangés » is said, « Précédente » is disabled, and Helm is not in the list

#### Scenario: The card of a deleted item stays until its fiche is closed
- **GIVEN** the fiche of Helm opened from its card, and « Supprimer » just answered
- **WHEN** the fiche starts to close
- **THEN** the card of Helm is still shown with the essential of its fiche, then leaves once the fiche is closed, or within a second when iOS does not tell it

#### Scenario: An item deleted from the list leaves the list and the cards
- **GIVEN** the list of a review of three items, the first two passed
- **WHEN** the first one is opened, deleted, and « Cartes » pressed
- **THEN** its row was gone, and « 2 sur 2 » is shown on the third item

#### Scenario: An item laid aside then deleted no longer waits
- **GIVEN** a review of one item, laid aside, opened from the list
- **WHEN** it is deleted, and « Cartes » pressed
- **THEN** « Tout est vu » is shown, and « fiche t'attend » nowhere

#### Scenario: A deletion refused keeps the card
- **GIVEN** the fiche of Helm opened from its card
- **WHEN** « Supprimer » is confirmed, the server answers `500`, and the user goes back
- **THEN** the card of Helm is shown with « 1 sur 3 »

#### Scenario: Réanalyser cette nuit takes the card out of the review
- **GIVEN** a review of three items, and the fiche of Helm opened from its card
- **WHEN** « Réanalyser cette nuit » is chosen and the server accepts it
- **THEN** the review is shown on the next card with « 1 sur 2 », « Analyse cette nuit. Elle reviendra demain. » is said, and the server received one retry and no completion

#### Scenario: The only item of a review deleted leaves the last page
- **GIVEN** a review of one item, and its fiche opened from its card
- **WHEN** it is deleted
- **THEN** « Tout est vu » is shown, and « Terminer la revue » completes the review

## MODIFIED Requirements

### Requirement: The review opens card by card, what asks for a look first
A review that holds something SHALL open on one card, under the count and the date of the last review: the proposals first, then every item of the review, first those that ask for a look (À trier, a proposed category or type, « Contenu partiel », a failed or waiting analysis), then the others, each group in the order answered. The place of the card SHALL be said (« 3 sur 12 ») between « Précédente » and « Liste ». The number of cards SHALL count those put off and laid aside, and no longer those that left the review. The order MUST NOT change while the screen stays open, but for a card put off by « Plus tard », which goes to the bottom of the pile (RG-70, RG-71, RG-148).

#### Scenario: The first card is shown alone with its place
- **GIVEN** a review answering the proposed category Kubernetes and three items
- **WHEN** the review screen is shown
- **THEN** the card of Kubernetes is shown with « 1 sur 4 », « Précédente » is disabled, and no item is read by VoiceOver yet

#### Scenario: What asks for a look comes before the rest
- **GIVEN** a review answering, in this order, Helm in Dev, a note in À trier, Tarte tatin in Cuisine, an item in a proposed category, one whose content is partial and one whose last analysis failed
- **WHEN** the cards are passed one by one
- **THEN** they are the note, the item in a proposed category, the partial one, the failed one, then Helm, then Tarte tatin

#### Scenario: No item of the review is left out of the cards
- **GIVEN** a review answering two proposals and sixty items
- **WHEN** the cards are passed one by one
- **THEN** each proposal and each item was shown once, and the last place was « 62 sur 62 »

#### Scenario: A correction does not move the cards
- **GIVEN** the card of an item in À trier, « 1 sur 3 »
- **WHEN** it is given the category Cuisine from its card
- **THEN** the same card is shown, « 1 sur 3 », with « Cuisine », then it passes by itself, and « Précédente » brings it back as « 1 sur 3 »

#### Scenario: A review of a single item has one card then the last page
- **GIVEN** a review answering one item
- **WHEN** the review screen is shown, then « Bien rangé » pressed
- **THEN** « 1 sur 1 » was shown, then the last page

### Requirement: The card before comes back
« Précédente » SHALL bring back the card before, item or proposal, as it is now; it is disabled when nothing was done yet. A card that came back is no longer passed. When the last thing done was « Plus tard », it SHALL undo that instead: the card put off, or laid aside, is in front again, with the place and the mark it had before. An item that left the review MUST NOT come back (RG-70, RG-71, RG-148).

#### Scenario: Précédente undoes a card passed by mistake
- **GIVEN** a review showing Helm, then Tarte tatin, and Helm just passed
- **WHEN** « Précédente » is pressed
- **THEN** Helm is shown with « 1 sur 2 », and nothing was sent

#### Scenario: A treated proposal comes back treated
- **GIVEN** the proposed category Kubernetes accepted, then passed
- **WHEN** « Précédente » is pressed
- **THEN** its card shows « ✓ Acceptée » without the three buttons

#### Scenario: Précédente brings back a card put off
- **GIVEN** a review of Helm, Tarte tatin and Vélo, Helm just put off
- **WHEN** « Précédente » is pressed
- **THEN** Helm is shown with « 1 sur 3 », without « Remise à plus tard », Tarte tatin is next, and « Précédente » is disabled

#### Scenario: Précédente brings back a card laid aside
- **GIVEN** a review of Helm alone, put off, and the last page saying « Une fiche t'attend »
- **WHEN** « Précédente » is pressed
- **THEN** Helm is shown with « 1 sur 1 », and the night goes down

### Requirement: The last page says what is left and completes the review
After the last card, when none was laid aside, a page SHALL say « Tout est vu », how many proposals are left untreated (« 2 propositions non traitées reviendront à la prochaine revue. »), nothing when there is none, and « Tout est juste par défaut : corrige seulement ce qui est faux. », with « Terminer la revue », « Précédente » and « Liste ». At the standard text sizes « Terminer la revue », once in place, MUST NOT be where « Bien rangé » was, but on a last page longer than the screen, which scrolls. Reached by a card, for the first time since the review was opened, its texts SHALL enter in a cascade, with a single vibration of success; passing a card SHALL give no other vibration than the one of the threshold under the finger. Reaching it MUST NOT complete the review by itself (RG-71, RG-73, RG-148).

#### Scenario: Reaching the last page completes nothing
- **GIVEN** a review of two items
- **WHEN** both cards are passed
- **THEN** « Tout est vu » and « Terminer la revue » are visible, and the server received no completion

#### Scenario: The last page enters once a review, with one vibration
- **GIVEN** a review of two items
- **WHEN** both cards are passed by their button, then « Précédente », « Bien rangé », « Liste » and « Cartes » pressed
- **THEN** the iPhone vibrated once in all, when the last page was first shown

#### Scenario: A review opened again on its last page does not vibrate
- **GIVEN** a review whose cards were all passed, then left
- **WHEN** it is opened again
- **THEN** « Tout est vu » is shown without any vibration

#### Scenario: The proposals left are counted
- **GIVEN** a review answering three proposals, one accepted and two passed with « Plus tard »
- **WHEN** the last page is shown, then one of the two accepted in the list and the last page shown again
- **THEN** « 2 propositions non traitées reviendront à la prochaine revue. » was visible, then « 1 proposition non traitée reviendra à la prochaine revue. »

#### Scenario: The last card comes back from the last page
- **GIVEN** the last page of a review of two items
- **WHEN** « Précédente » is pressed
- **THEN** the second card is shown, « 2 sur 2 »

#### Scenario: Terminer la revue is not where Bien rangé was
- **GIVEN** the last card of a review
- **WHEN** it is passed, and the last page shown
- **THEN** the room « Bien rangé » had at the bottom of the screen is left empty under « Terminer la revue », but for the message of an action

### Requirement: A review left before Terminer loses nothing and starts again where it was
Going back from the review SHALL send nothing. The iPhone SHALL keep, in its copy, which cards were passed since the last review completed (`last_review_at`, a first review included), an item with the date of the analysis its card showed; a card SHALL be passed at once on the screen, whatever the copy can write; the review SHALL wait two seconds at most for what the copy kept, then start at its first card, nothing kept being erased. Opened again before another completion, the review SHALL hold all its cards, those passed first, and show the first one not passed, or the last page when all were. An item new in the review, analysed again since its card was passed, or held by the copy in an older state than the one the review answers, SHALL be a card to see; the others stay passed. After « Terminer », with another `last_review_at`, or without what was kept, the review SHALL start at its first card, without any message. A card put off or laid aside is not passed: it SHALL be a card to see, without its mark. An item asked to be analysed again tonight SHALL be kept as passed. What is kept MUST hold the cards of the review read only, by identifiers and dates, without any content (RG-70, RG-71, RG-73, RG-92, RG-148, ADR-0027).

#### Scenario: A review left halfway starts again at the card not passed
- **GIVEN** a review of five items, two passed, left by going back, the app then closed
- **WHEN** the app is launched, the review opened, and the server answers the same review
- **THEN** « 3 sur 5 » is shown, « Précédente » brings back the second card, and the server received no completion

#### Scenario: A first review left halfway starts again where it was
- **GIVEN** a first review, `last_review_at` null, of five items, two passed, then left
- **WHEN** it is opened again and the server still answers `last_review_at` null
- **THEN** « 3 sur 5 » is shown

#### Scenario: A new analysis keeps the cards already passed
- **GIVEN** a review of twenty-two items, fifteen passed, then left
- **WHEN** a link captured since is analysed, and the review is opened again, answering twenty-three items, a later `reviewed_until` and the same `last_review_at`
- **THEN** « 16 sur 23 » is shown, the new item is one of the eight cards to see, and « Terminer » sends the later `reviewed_until`

#### Scenario: An item analysed again comes back as a card to see
- **GIVEN** a review of five items, Helm and two others passed, then left
- **WHEN** Helm is analysed again, a sync brings it, and the review is opened again with the same `last_review_at`
- **THEN** « 3 sur 5 » is shown, Helm is one of the three cards to see, and « Précédente » brings back one of the two others

#### Scenario: A card passed before a new analysis comes back at the next opening
- **GIVEN** a review of three items, Helm passed first
- **WHEN** Helm is analysed again and a sync brings it while the review stays open, the second card is passed, then the review left and opened again
- **THEN** the cards had not moved while it was open, and at the second opening « 2 sur 3 » is shown and Helm is one of the two cards to see

#### Scenario: An item the copy holds in an older state is a card to see
- **GIVEN** a review of three items, Helm and another passed, then left, and Helm analysed again since
- **WHEN** the review is opened again before any sync brought the new analysis
- **THEN** « 2 sur 3 » is shown, and Helm is one of the two cards to see

#### Scenario: A corrected item keeps the cards passed
- **GIVEN** a review of three items, the first in À trier, given Cuisine then passed, the correction sent and synced, and the review left
- **WHEN** it is opened again, the server answering the same `last_review_at` and that item in Cuisine
- **THEN** « 2 sur 3 » is shown, and « Précédente » brings back that item

#### Scenario: A review completed elsewhere starts at its first card
- **GIVEN** a review of five items, two passed, then left
- **WHEN** it is opened again and the server answers another `last_review_at` and three items, one of them already passed
- **THEN** « 1 sur 3 » is shown

#### Scenario: A completed review leaves nothing behind
- **GIVEN** a review holding only an untreated proposal, passed, then completed with `200`
- **WHEN** the review is opened again and answers that proposal with the same `last_review_at`
- **THEN** the proposal is shown, « 1 sur 1 »

#### Scenario: A review completed without any date leaves nothing behind
- **GIVEN** a first review holding only an untreated proposal, `reviewed_until` null, passed, then left by « Terminer », which sends nothing
- **WHEN** the review is opened again and answers the same
- **THEN** the proposal is shown, « 1 sur 1 »

#### Scenario: What left the review is forgotten
- **GIVEN** a review of five items, two passed, then left, and one of the two deleted since
- **WHEN** it is opened again and one card is passed
- **THEN** what the iPhone keeps names two cards, neither being the item deleted

#### Scenario: A place that is gone is no place
- **GIVEN** a review of five items, two passed, then left, and the copy erased since, then synced again
- **WHEN** the review is opened again
- **THEN** « 1 sur 5 » is shown, without any message

#### Scenario: A copy that cannot be opened keeps no place and stops nothing
- **GIVEN** a review of five items, and a copy that cannot be opened
- **WHEN** two cards are passed, then « Terminer » pressed
- **THEN** « 1 sur 5 », then « 3 sur 5 » were shown without any message, and the server received the completion

#### Scenario: A busy copy holds no card back, and what was passed follows
- **GIVEN** a review of five items, and a copy busy with another write
- **WHEN** two cards are passed, the review left and opened again, then the copy freed
- **THEN** each card was passed at once, and « 3 sur 5 » is shown again

#### Scenario: A copy that stays busy holds the review back two seconds at most
- **GIVEN** a review with cards passed, left, and a copy busy with a write that does not end
- **WHEN** the review is opened again and two seconds go by, then the copy is freed and the review opened once more
- **THEN** the first card was shown after two seconds, and what was passed is still passed at the last opening

#### Scenario: A card the copy could not keep is passed all the same
- **GIVEN** a review of five items, and a copy that refuses a write
- **WHEN** the first card is passed, then the second one once the copy writes again, and the review left and opened again
- **THEN** the first card was passed without any message, and at the second opening « 2 sur 5 » is shown, the first card being one of the four to see

#### Scenario: What is kept holds no content
- **GIVEN** a review with the item « Tarte tatin » and the proposed category « Pâtisserie », both passed
- **WHEN** the review is left
- **THEN** what the iPhone kept is the two keys, the analysis date of the item and the date of the last review, and holds neither `Tarte tatin` nor `Pâtisserie`

#### Scenario: What was put off is to see again when the review is opened again
- **GIVEN** a review of four items, the first passed, the second put off, the third passed
- **WHEN** the review is left, then opened again, the server answering the same
- **THEN** « 3 sur 4 » is shown on the second item, without « Remise à plus tard », then the fourth comes

#### Scenario: An item to be analysed again tonight does not ask for a look the same day
- **GIVEN** a review of three items, the first asked to be analysed again tonight from its fiche
- **WHEN** the review is left, then opened again before that analysis, the server still answering the three
- **THEN** « 2 sur 3 » is shown on the second item

### Requirement: The whole review can be seen as a list
« Liste » SHALL show the whole review as a list: the count, « Propositions » with their gestures, « Rangés cette nuit » with every item that has not left the review, those put off included, « Tout est juste par défaut : corrige seulement ce qui est faux. » and « Terminer la revue »; « Cartes » SHALL come back to the card left. What is done in one SHALL show in the other. The review SHALL always open on the cards (RG-70, RG-71, RG-73, RG-148).

#### Scenario: Tout voir shows everything and En cartes comes back to the card
- **GIVEN** a review of two proposals and sixty items, on its card « 5 sur 62 »
- **WHEN** « Liste » is pressed, then « Cartes »
- **THEN** the list held the two proposals and the sixty items, in the order answered, and « 5 sur 62 » is shown again

#### Scenario: What is done in the list shows on the cards
- **GIVEN** the list of a review with the proposed category Kubernetes
- **WHEN** « Accepter » is pressed on it, the server answers `200`, and « Cartes » is pressed
- **THEN** the card of Kubernetes shows « ✓ Acceptée »

#### Scenario: The review opens on the cards again
- **GIVEN** a review left while its list was shown
- **WHEN** it is opened again
- **THEN** a card is shown

### Requirement: The cards are usable with large texts, VoiceOver and reduced motion
At the accessibility text sizes, a card SHALL grow with its text, nothing being cut, and scroll with its buttons after it. VoiceOver SHALL read the card shown only, with its place (« 3 sur 12 »), offer « Bien rangé », « Plus tard », « Corriger… » and « Précédente » as its actions, and go to the new card, or to the title of the last page, each time it changes. With reduced motion, a card SHALL follow the finger flat and fade once passed, put off or gone, without flying (RG-148, ADR-0051).

#### Scenario: Nothing is cut at the largest text size
- **GIVEN** the largest accessibility text size, and an item with a long title and a long essential
- **WHEN** its card is shown
- **THEN** neither is limited in lines, there is no image, and « Plus tard », « Corriger » and « Bien rangé » come after the card, in the scroll

#### Scenario: VoiceOver has every gesture as an action
- **GIVEN** VoiceOver on, and the second card of a review, an item
- **WHEN** its actions « Corriger… », « Bien rangé », « Précédente », « Plus tard » and « Précédente » are used in turn, the sheet being closed with « Annuler » after the first
- **THEN** its sheet opened, then the third card was shown, the second again, the third, then the second

#### Scenario: VoiceOver says the place of the card
- **GIVEN** VoiceOver on, and a review of a proposed category, then an item
- **WHEN** the first card is read, then the second
- **THEN** « 1 sur 2 », then « 2 sur 2 » are read with them

#### Scenario: VoiceOver follows the card shown
- **GIVEN** VoiceOver on, and a review of two items
- **WHEN** both cards are passed
- **THEN** the focus went to the second card, then to « Tout est vu », and the card behind was never read

#### Scenario: With reduced motion a card fades in place
- **GIVEN** iOS set to reduce motion
- **WHEN** a card is passed, by its button then by the finger
- **THEN** the next card is there at once, and the one passed fades without turning, shrinking nor flying

#### Scenario: With reduced motion a card put off fades in place
- **GIVEN** iOS set to reduce motion, and a review of three items
- **WHEN** « Plus tard » is pressed
- **THEN** the second card is there at once, the first one fades without moving, and the pile does not step aside

### Requirement: Few cards are drawn whatever the number of items
The cards SHALL draw the one shown, the next one and the one leaving or going to the bottom of the pile, and nothing more, whatever the number of items; the one after the next, when there is one, SHALL show by its edge alone, an empty sheet behind the next card, which moves up with the pile as the finger takes the card in front to the right, and back with it. Without a card after the next, with reduced motion and at the accessibility text sizes, there SHALL be no such edge; the list SHALL be drawn only when it is shown (RG-148).

#### Scenario: A thousand items draw three cards at most
- **GIVEN** a review answering a thousand items
- **WHEN** it is opened, three cards are passed without waiting, then three put off
- **THEN** no more than three cards were ever drawn at once, and the list never

#### Scenario: The rest of the pile shows by its edge
- **GIVEN** a review of three items on its first card
- **WHEN** the card is taken to the right up to a third of the width, brought back and let go, then passed
- **THEN** two edges showed under the first card, the pile moved up by one place with the finger, then back, and only one edge shows under the second card

#### Scenario: The edge of the pile is silent and leaves its room to large texts
- **GIVEN** a review of three items
- **WHEN** it is shown with VoiceOver, then with reduced motion, then at an accessibility text size
- **THEN** the edge holds nothing to read nor to touch, then is not there, both times

### Requirement: The night rises at the end of the review
Once the last card has landed, the last page SHALL rise over the whole screen as a sea at night, from its lower edge: the sky, stars, three waves and the mascot, with what the last page says written on the water, readable at 4.5:1 at least. The native bar, the clock, the count and « Précédente » and « Liste » SHALL stay where they are, and turn to the colours of the night as it passes under them. « Précédente », « Liste » and « Terminer » SHALL answer all along: « Précédente », pressed at any time, SHALL bring the last card back, the night going down. The night itself MUST NOT take a touch while it moves, nor, with reduced motion, in the half second after the last card was passed: its button may be where « Bien rangé » was. VoiceOver, which touches only what it has reached, does not wait. Reached for the first time since the review was opened, the mascot SHALL be awake, stretch, then fall asleep; any other time it SHALL be asleep. The night SHALL be there at once when the review opens on its last page or comes back from the list, with VoiceOver on, which goes to « Tout est vu », and with reduced motion, still. It moves for a minute at most, only while it is shown. At the accessibility text sizes the last page SHALL stay a page, without the night. Left by « Liste », the bar and the clock SHALL be those of the theme again (RG-71, RG-148, ADR-0051, ADR-0056).

#### Scenario: The night rises once the last card has landed
- **GIVEN** a review of two items, on its last card
- **WHEN** it is passed
- **THEN** the night is below the screen until the card has landed, then it rises to the top of the screen, and the count and the two actions, then the bar and the clock, are in the colours of the night as its edge passes them

#### Scenario: A press while the night rises completes nothing
- **GIVEN** a finger that goes on pressing where « Bien rangé » was, as the last card is passed
- **WHEN** « Terminer la revue » passes under it, the night on its way up, then on its way down
- **THEN** the server received no completion, and « Terminer la revue » answers once the night is in place

#### Scenario: With reduced motion a second tap on Bien rangé completes nothing
- **GIVEN** iOS set to reduce motion, and a last page longer than the screen
- **WHEN** the last card is passed, and « Terminer la revue » pressed at once where « Bien rangé » was
- **THEN** the server received no completion, and « Terminer la revue » answers half a second later

#### Scenario: The actions of the top answer while the night rises
- **GIVEN** the night on its way up
- **WHEN** « Liste » is pressed; another time, « Terminer »
- **THEN** the list is shown in the colours of the theme, without the night; the review is completed

#### Scenario: With VoiceOver on the night is there at once
- **GIVEN** VoiceOver on
- **WHEN** the last card is passed
- **THEN** the night is at its place without rising, and « Tout est vu » has the focus

#### Scenario: Précédente brings the night down
- **GIVEN** the night on its way up, then a second time once it is there
- **WHEN** « Précédente » is pressed
- **THEN** each time the last card is shown, the night goes down and is gone, and the bar and the clock are those of the theme

#### Scenario: The mascot stretches, then falls asleep
- **GIVEN** a review of two items
- **WHEN** both cards are passed, then « Précédente » and « Bien rangé » pressed
- **THEN** the mascot was awake, stretched, then asleep the first time, and asleep from the start the second time

#### Scenario: A review opened on its last page shows the night at once
- **GIVEN** a review whose cards were all passed, then left
- **WHEN** it is opened again
- **THEN** the night is at its place without rising, and the mascot asleep

#### Scenario: The list takes the colours of the night away
- **GIVEN** the night, in the light theme
- **WHEN** « Liste » is pressed, then « Cartes »
- **THEN** the bar and the clock are those of the theme over the list, then those of the night, which did not rise again

#### Scenario: With reduced motion the night is there at once
- **GIVEN** iOS set to reduce motion
- **WHEN** the last card is passed
- **THEN** the night fades in at its place, the mascot is asleep, and nothing moves

#### Scenario: What is written on the night is readable
- **WHEN** the texts of the last page, the count, « Envoi au serveur… » and the actions are compared to what is under them, in both themes
- **THEN** each keeps 4.5:1 at least

#### Scenario: A last page longer than the screen scrolls
- **GIVEN** the largest standard text size and proposals left
- **WHEN** the last page is shown on a small screen
- **THEN** the whole of it can be scrolled to, « Terminer la revue » included, and what goes under the native bar is kept apart from its title

#### Scenario: The night moves for a minute at most
- **GIVEN** the night at its place
- **WHEN** a minute goes by, or a fiche or a sheet covers the review
- **THEN** nothing of it moves by itself any more

#### Scenario: Large texts keep a plain last page
- **WHEN** the last page is shown at an accessibility text size
- **THEN** its texts and buttons are whole on the page, without the night nor the mascot

### Requirement: An empty review says there is nothing new and can still be completed
A review with no item and no proposal SHALL show « Rien de neuf » and « Aucun élément rangé depuis ta dernière revue. », or « Aucun élément rangé pour l'instant. » when the review date is null, with « Terminer » in the header, and neither card nor « Liste ». A review with proposals and no item SHALL show the proposals, then, on the last page as in place of the items of the list, « Aucun élément rangé depuis ta dernière revue. », or « Aucun élément rangé pour l'instant. » when the review date is null (RG-70, RG-73).

#### Scenario: Nothing new is said and Terminer stays
- **GIVEN** a review answering no item and no proposal, with `last_review_at` and `reviewed_until` set
- **WHEN** the review screen is shown
- **THEN** « Rien de neuf » and « Aucun élément rangé depuis ta dernière revue. » are visible, « Liste » is absent, and « Terminer » is offered in the header

#### Scenario: Proposals without item are shown alone
- **GIVEN** a review answering the proposed category Kubernetes and no item
- **WHEN** its card is passed, then the list is shown
- **THEN** the last page says « Aucun élément rangé depuis ta dernière revue. », the list shows Kubernetes in « Propositions » followed by the same sentence, and « Rien de neuf » is absent

#### Scenario: Proposals without item at a first review are shown alone
- **GIVEN** a review answering the proposed category Kubernetes, no item, and `last_review_at` null
- **WHEN** its card is passed, then the list is shown
- **THEN** the last page and the list say « Aucun élément rangé pour l'instant. », and « Aucun élément rangé depuis ta dernière revue. » is absent

### Requirement: Bien rangé or a filing goes to the next card and records nothing
Under the card of an item, « Bien rangé » SHALL pass it and show the next one, and « Corriger » SHALL open its sheet « Ranger » above the review (`filing-sheet`). Closed by « Annuler » or by pulling it down, the same card SHALL be shown. Closed by its button, even without a change, the card SHALL show its new filing, then pass by itself once the sheet is gone, within a second, unless something else is done meanwhile: a finger laid on the card SHALL keep it. « Annuler » of its message SHALL bring it back when it is the last one passed. An item filed from its fiche or from the list MUST NOT pass its card, and « Annuler » of that filing MUST NOT bring a card back. Under the card of a proposal, « Plus tard », then « Suivante » once it is treated, SHALL pass it; a treated proposal stays in place and MUST NOT pass by itself. Passing a card MUST NOT send nor queue anything: only « Terminer » records the review (RG-60, RG-71, RG-73, RG-102, RG-148).

#### Scenario: Bien rangé shows the next card and sends nothing
- **GIVEN** a review showing Helm, then Tarte tatin
- **WHEN** « Bien rangé » is pressed
- **THEN** Tarte tatin is shown with « 2 sur 2 », the server received nothing but the review and its sync, and nothing waits in the queue

#### Scenario: A card filed in the sheet goes to its new category by itself
- **GIVEN** a review showing Helm in Kubernetes, then Tarte tatin, and a server that accepts writes
- **WHEN** « Corriger » is pressed, Cuisine touched, and « Ranger dans Cuisine » pressed
- **THEN** the card of Helm shows « Cuisine » once the sheet is gone, then Tarte tatin is shown with « 2 sur 2 », and the server received no `POST /api/review/done`

#### Scenario: Annuler of the message brings the card back
- **GIVEN** the card of Helm just filed in Cuisine and passed, Tarte tatin being shown
- **WHEN** « Annuler » is pressed in « Rangé dans Cuisine. »
- **THEN** the card of Helm is shown again, with « Kubernetes »

#### Scenario: Annuler of the message brings back no other card
- **GIVEN** the card of Helm just filed in Cuisine and passed, then the one of Tarte tatin passed
- **WHEN** « Annuler » is pressed in « Rangé dans Cuisine. »
- **THEN** Helm is in Kubernetes again, and the card shown has not changed

#### Scenario: The sheet closed without its button keeps the card
- **GIVEN** the card of Helm, its sheet opened and Cuisine touched
- **WHEN** the sheet is closed by « Annuler », then opened again and pulled down
- **THEN** the card of Helm is still shown each time, with « Kubernetes »

#### Scenario: An item filed from its fiche keeps its card
- **GIVEN** the fiche of Helm opened from its card
- **WHEN** it is filed in Cuisine from « Corriger », then the user goes back
- **THEN** the card of Helm is shown, with « Cuisine »

#### Scenario: Annuler of a filing made from the list moves no card
- **GIVEN** the card of Helm passed by « Bien rangé », then Helm filed in Cuisine from the list
- **WHEN** « Annuler » is pressed in « Rangé dans Cuisine. », then « Cartes »
- **THEN** the card shown is still the one after Helm, « 2 sur 2 »

#### Scenario: A finger on the card keeps it
- **GIVEN** the card of Helm just filed in Cuisine from « Corriger », and not passed yet
- **WHEN** a finger is laid on it, held, then let go
- **THEN** Helm is still shown, « 1 sur 3 »

#### Scenario: Corriger works without network
- **GIVEN** the card of Helm, and a server that no longer answers
- **WHEN** its type is changed to Article technique from « Corriger », and the button of the sheet pressed
- **THEN** the card showed « Article technique », the next card is shown, and the queue holds one pending write

#### Scenario: Plus tard leaves the proposal untreated
- **GIVEN** the card of the proposed category Kubernetes, then an item
- **WHEN** « Plus tard » is pressed
- **THEN** the item is shown, and nothing was sent on Kubernetes

#### Scenario: A treated proposal stays until Suivante
- **GIVEN** the card of the proposed category Kubernetes, then an item
- **WHEN** « Accepter » is pressed and the server answers `200`, then « Suivante » is pressed
- **THEN** the card showed « ✓ Acceptée » with « Suivante » in place of « Plus tard », then the item is shown

#### Scenario: A quick second press passes a second card
- **GIVEN** a review of four items on its first card
- **WHEN** « Bien rangé » is pressed twice, the second time while the first card is still leaving
- **THEN** the third card is shown, « 3 sur 4 »
