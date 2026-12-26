## ADDED Requirements

### Requirement: The events of an edition are cards side by side
The screen SHALL show the events of the edition that are not dismissed as cards side by side, in the order of the edition, « Tu suis », « Actualités », then « Ta veille », those under « Voir les autres » included, and the event asked for even when it is dismissed, then a last card (below). A swipe to the left SHALL bring the next card in front and a swipe to the right the one before, one at most for each swipe; it MUST NOT keep, follow nor dismiss anything. The edge of the neighbours SHALL show on each side, but at the accessibility text sizes. Each card SHALL scroll by itself, and be at its top when it comes back in front. At most the card in front and its two neighbours SHALL be drawn whole, the neighbours once the screen has opened or a finger is on it, the others keeping their place. The cards and their order MUST stay the same until the screen is left, whatever a sync brings, unless the edition is made again (RG-122, RG-133).

#### Scenario: A swipe brings the next event, then the one before
- **GIVEN** an edition of a next step, a general event and a tech event
- **WHEN** the line of the general event is touched, a swipe to the left made, then two to the right
- **THEN** the tech event « 3 sur 3 », the general one « 2 sur 3 », then the next step « 1 sur 3 » came in front

#### Scenario: A swipe files nothing
- **GIVEN** the cards of three events
- **WHEN** they are swiped to the last card, then back to the first
- **THEN** the queue holds the reading of the three events and nothing else, and « Garder », « Suivre » and « Pas pour moi » are buttons of each

#### Scenario: Three cards are drawn whole at most
- **GIVEN** an edition of twenty events
- **WHEN** the tenth is opened, « Suivante » touched three times without waiting, then the cards come to rest
- **THEN** at each step three cards at most hold a text, among them those on the screen, and the place of every other is kept

#### Scenario: The neighbours wait for the screen to be open
- **GIVEN** an edition of three events
- **WHEN** the second is touched, then iOS tells that its screen is open; and again without iOS telling anything
- **THEN** the second alone holds its text while the screen opens, its neighbours do once it is open, and after 1.5 s the other time

#### Scenario: A card left is at its top when it comes back
- **GIVEN** a card scrolled to « Pas pour moi »
- **WHEN** the next card is brought in front, then this one again
- **THEN** it is at its top

#### Scenario: The cards stay the same while the screen is open
- **GIVEN** the cards of four events, open on the second
- **WHEN** a sync brings the dismissal of the third, made on the other iPhone, then the screen is left and the second touched again
- **THEN** « 2 sur 4 » stayed and « Suivante » led to the third; then the bar shows « 2 sur 3 », and « Suivante » leads to the fourth

#### Scenario: A link to a dismissed event shows its card
- **GIVEN** an edition of three events, the second dismissed
- **WHEN** a link opens the second
- **THEN** its card is in front, with « 2 sur 3 » and both neighbours

#### Scenario: An edition made again closes the cards
- **GIVEN** the cards of an edition, open on its second event
- **WHEN** a sync brings the edition made again for the same day, without that event
- **THEN** the screen says « Cette édition n'est plus disponible. », without bar nor envelope

### Requirement: The bar leads to the neighbouring cards, then to the end
The floating bar SHALL show « Précédente », the place of the event in front among the cards, « 3 sur 9 », and « Suivante », their arrows alone at the accessibility text sizes, where VoiceOver still names them. They SHALL bring in front the neighbouring card, as a swipe does, in the order of the edition, « Tu suis », then « Actualités », then « Ta veille », those under « Voir les autres » included; going back SHALL show the edition. The first event SHALL have no « Précédente »; the last SHALL have « Fin » in the place of « Suivante », which brings the last card, where « Précédente » is alone (RG-122, RG-133).

#### Scenario: Suivante skips a dismissed event
- **GIVEN** an edition of a next step and three general events, the second general dismissed
- **WHEN** the screen of the next step is opened, then « Suivante » touched twice, then « Aujourd'hui »
- **THEN** the screens were the next step « 1 sur 3 », the first general « 2 sur 3 », the third general « 3 sur 3 » with « Fin » in the place of « Suivante », and the edition is shown

#### Scenario: Suivante crosses the folded events
- **GIVEN** an edition of 8 general events and 1 tech event, the seventh and the eighth folded under « Voir les 2 autres »
- **WHEN** the screen of the sixth is opened, then « Suivante » touched three times
- **THEN** the seventh, the eighth, then the tech event were shown, all marked read

#### Scenario: The only event of an edition leads to its end
- **GIVEN** an edition of one event
- **WHEN** its line is touched, then « Fin », then « Précédente »
- **THEN** the bar showed « 1 sur 1 » without « Précédente », then « Précédente » alone, then « 1 sur 1 » again

### Requirement: A card wears the colour of its section
The head of a card SHALL have the colour of its section, the same in both themes: teal for « Tu suis », ink for « Actualités », slate for « Ta veille »; the curves of its event, the same as on the band of its line when it leads, above its overline and its title, both in ivory, with a contrast of 4.5:1 at least and no curve under them; and an ink line at its end. No picture SHALL be asked of the network. At its foot, under what is written, a small sea SHALL end the card, the mascot reading on it (`ink-drawings`). At the accessibility text sizes the head SHALL have no curves, and the foot neither sea nor mascot (RG-122, RG-129, ADR-0056).

#### Scenario: Each section has its colour, and its title is readable
- **GIVEN** an edition with a next step, a general event and a tech event
- **WHEN** each card is shown, in the light theme then in the dark one
- **THEN** the heads are teal, ink, then slate, their texts ivory with 4.5:1 at least, and no image was asked

#### Scenario: The event that leads keeps its curves
- **GIVEN** the first general event, with its band in the list
- **WHEN** its line is touched
- **THEN** the head of its card draws the same curves

#### Scenario: At the largest texts the card is its text
- **WHEN** a card is shown at an accessibility text size
- **THEN** its head has no curves, its foot neither sea nor mascot, and its title is whole

### Requirement: The last card is the end of the edition
After the last event, a card SHALL say the end of the edition in the words of its list, « C'est tout pour ce matin » and « Prochaine édition vers 6 h 15. », or « Fin de l'édition » for another day, with « J'ai terminé » when it is the edition of Aujourd'hui and is to read, « Revenir à la liste » otherwise. Reaching it MUST NOT mark anything read. « J'ai terminé » there SHALL do what it does at the end of the list (`edition-screen`), and close the screen; « Revenir à la liste » SHALL close it. The card is a sea, which rises as it comes in front, and nothing on it SHALL be told by the drawing alone (RG-122, RG-123, RG-124).

#### Scenario: Reaching the last card marks nothing
- **GIVEN** an edition of three unread events
- **WHEN** the third is opened, then « Fin » touched, then the screen left
- **THEN** « C'est tout pour ce matin », « Prochaine édition vers 6 h 15. » and « J'ai terminé » were shown, the first two events are unread, and nothing was sent about the edition

#### Scenario: The edition is finished from its last card
- **GIVEN** the last card of an edition with two unread events, and a server that does not answer
- **WHEN** « J'ai terminé » is touched
- **THEN** Aujourd'hui is shown at its top with « Édition du matin lue », its events are read, the reading of the edition is queued once, and the focus of VoiceOver is on that line

#### Scenario: An edition that could not be kept as read is still to read
- **GIVEN** the last card of an edition to read, and an iPhone that can write nothing more
- **WHEN** « J'ai terminé » is touched
- **THEN** Aujourd'hui shows the edition with its events and « J'ai terminé »

#### Scenario: A previous morning ends without « J'ai terminé »
- **GIVEN** the edition of the day before, opened from « Matins précédents »
- **WHEN** its last card is reached, then « Revenir à la liste » touched
- **THEN** « Fin de l'édition » was shown without « J'ai terminé », then that edition is shown

#### Scenario: An edition already read ends without « J'ai terminé »
- **GIVEN** the edition of the day read, opened again in place
- **WHEN** the last card is reached
- **THEN** « C'est tout pour ce matin » and « Revenir à la liste » are shown, without « J'ai terminé »

### Requirement: The cards move with the finger
A neighbour SHALL be at 95 % of its size and reach its own as it comes in front, and the curves of its head SHALL glide by a small share of the way, both following the finger, stopping with it and going back the same way. One light vibration SHALL tell that another card has come in front under the finger, never for a button. The parts of an unread event opened from its line SHALL enter in turn, as a text opened for the first time (`app-motion`); a card brought in front later SHALL be simply there. With reduced motion a card SHALL keep its size and its curves their place, and a button SHALL show its card at once; the finger still slides the cards (RG-122, ADR-0051).

#### Scenario: A neighbour grows as it comes in front
- **GIVEN** the cards of two events, open on the first
- **WHEN** the finger brings the second half way, then in front, then back
- **THEN** the second is at 95 %, at 97.5 %, whole, then at 95 % again, and its curves moved with it and are back at their place

#### Scenario: One vibration for each card under the finger
- **GIVEN** the cards of three events
- **WHEN** a swipe brings the second, « Suivante » the third, then a card is brought less than half way and let back
- **THEN** the iPhone vibrated once

#### Scenario: A text brought in front is simply there
- **GIVEN** an edition of two unread events
- **WHEN** the line of the first is touched, then a swipe made
- **THEN** the parts of the first entered in turn, and those of the second were at their place, whole, from their first drawing

#### Scenario: With reduced motion a button shows its card at once
- **GIVEN** iOS set to reduce motion
- **WHEN** « Suivante » is touched, then a swipe made
- **THEN** the second card is in front without animation, then the third, each at its size all along

## MODIFIED Requirements

### Requirement: Touching a line opens the screen of its event
Touching the line of an event SHALL open the screen of the events of its edition, on that one, in the stack of the tab, the line growing into its card (`card-opening`), with « Aujourd'hui » to go back, whatever the network; « Ouvrir » of its menu and a link SHALL open the same screen. It SHALL work for the previous mornings too, going back to their edition. An event or an edition the copy no longer holds SHALL say « Cette édition n'est plus disponible. » (RG-122, RG-124, RG-136).

#### Scenario: An event opens on its own screen
- **GIVEN** an edition of three events, and a server that does not answer
- **WHEN** the second line is touched, then « Aujourd'hui »
- **THEN** the screen of the second event was shown with its title, then Aujourd'hui at the same place in the list

#### Scenario: An event of an edition gone says so
- **GIVEN** the screen of an event of 10 December open
- **WHEN** a refresh of 17 December no longer lists that edition
- **THEN** the screen says « Cette édition n'est plus disponible. »

### Requirement: Opening the screen marks the event read
An unread event SHALL be marked read when its card comes to rest in front, as the screen opens, by a swipe, by « Précédente » or by « Suivante », through the queue, with or without network, once. A card only seen at the edge, or that goes by without stopping in front, MUST NOT be marked. An envelope at the right of the navigation bar SHALL change the state of the event in front, as in Mail: « Marquer non lue » (`envelope.badge`) on a read event, « Marquer lue » (`envelope.open`) on an unread one, the icons and words of the menu of its line, without a message; an event made unread there SHALL stay unread until its card comes to rest in front again. The last card has no envelope (RG-102, RG-123).

#### Scenario: An event opened is read
- **GIVEN** an unread event, and a server that does not answer
- **WHEN** its line is touched, then « Aujourd'hui »
- **THEN** the bar showed « Marquer non lue », the line has no dot and a grey title, and the queue holds `{"read":true}` for it

#### Scenario: An event made unread on its screen stays unread
- **GIVEN** the screen of an event just opened
- **WHEN** « Marquer non lue » is touched, then « Aujourd'hui »
- **THEN** the bar showed « Marquer lue », no message was shown, and the line has its dot

#### Scenario: A read event opened again sends nothing
- **GIVEN** a read event
- **WHEN** its line is touched
- **THEN** the bar shows « Marquer non lue », and nothing was queued

#### Scenario: A card let back stays unread
- **GIVEN** the cards of two unread events, open on the first
- **WHEN** the second is brought half way by the finger, then let back
- **THEN** the first alone is read

#### Scenario: A card that goes by without stopping stays unread
- **GIVEN** the cards of three unread events, open on the first
- **WHEN** a swipe brings the second, taken again by the finger before it stops, and a second swipe brings the third
- **THEN** the first and the third are read, and the second is not

#### Scenario: An event made unread is read when its card comes back
- **GIVEN** the card of an event just made unread by « Marquer non lue »
- **WHEN** the next card is brought in front, then this one again
- **THEN** the event is read, and the bar shows « Marquer non lue »

### Requirement: The screen is usable with VoiceOver and at any text size
The title SHALL be a header, whole at any text size, and give VoiceOver the actions « Suivante » and « Précédente », « Fin » on the last event. The card in front alone SHALL be read. A tag SHALL be a button whose label starts with what it shows, then names its other media, « La Croix +1, avec Octet »; an article, a link labelled with its medium, its title and what the AI did of it. « Précédente », « Suivante », « Fin », the envelope, « Garder », « Suivre », « Pas pour moi », the list of the media, and the button of the last card SHALL be controls at least 44 points high; those of an event SHALL name it. Once another card has come in front, whatever brought it, the focus SHALL be on its title (RG-122).

#### Scenario: A tag and an article say where they go
- **GIVEN** a sentence of « La Croix » and « Octet », and an article of « Octet » titled « Le marais gagne du terrain » read by the AI
- **WHEN** they are read by their roles
- **THEN** the tag is a button labelled « La Croix +1, avec Octet », and the article a link labelled « Octet, Le marais gagne du terrain, lu par l'IA »

#### Scenario: Every control of the screen is tall enough
- **GIVEN** the screen of an event with sentences, several media and a neighbour on each side, at the largest text size
- **WHEN** it is shown
- **THEN** « Précédente », « Suivante », the envelope, the tags, « Garder », « Suivre », « Pas pour moi » and the list of the media are at least 44 points high, and the title is not cut

#### Scenario: The focus follows Suivante
- **WHEN** « Suivante » is touched
- **THEN** the focus of VoiceOver is on the title of the next event

#### Scenario: The title gives the way to the neighbours
- **GIVEN** VoiceOver on the title of the second of three events
- **WHEN** its action « Suivante » is chosen, then « Fin » on the title of the third
- **THEN** the focus is on the title of the third, then on the one of the last card

#### Scenario: VoiceOver reads the card in front alone
- **GIVEN** the cards of three events, open on the second
- **WHEN** what VoiceOver can reach is listed, then again after a swipe
- **THEN** it holds the texts and the buttons of the second alone, then of the third alone, and the bar each time

## REMOVED Requirements

### Requirement: « Précédente » and « Suivante » follow the edition without the dismissed events

**Reason**: the bar always has the end of the edition to lead to, and the cards stay the same while the screen is open: an event without a neighbour, and a bar that goes down once the last neighbour is dismissed elsewhere, no longer exist.

**Migration**: « The bar leads to the neighbouring cards, then to the end » takes over the order of the edition, the dismissed events left out and the folded ones crossed; « The events of an edition are cards side by side » says what a dismissal made elsewhere does. The tests of its two last scenarios go with them.
