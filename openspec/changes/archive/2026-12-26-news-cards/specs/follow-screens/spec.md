## MODIFIED Requirements

### Requirement: « Suivre » says when it cannot follow
The card of an event whose articles are all `link_only` SHALL say « Pas de suivi possible : ses médias refusent l'IA. », and « Suivre », in its bar, SHALL be muted, say the same when touched, and send nothing. With 10 active follows, « Suivre » SHALL say « Tu suis déjà 10 nouvelles. Arrête-en une pour suivre celle-ci. » and send nothing, and the card SHALL then say it too, with « Voir les nouvelles suivies », as long as it holds. An edition answered by a server that has no `followed` SHALL offer no « Suivre » (RG-112, RG-121, RG-128).

#### Scenario: An event of media that refuse the AI cannot be followed
- **GIVEN** an event of two articles, both `link_only`
- **WHEN** its screen is opened, then « Suivre » touched
- **THEN** « Pas de suivi possible : ses médias refusent l'IA. » was in the card, then said, and nothing was sent

#### Scenario: Ten follows leave no room
- **GIVEN** a copy with 9 active follows and one creation waiting in the queue
- **WHEN** the screen of an event is opened and « Suivre » touched, then « Voir les nouvelles suivies »
- **THEN** « Tu suis déjà 10 nouvelles. Arrête-en une pour suivre celle-ci. » was shown, nothing was sent, and the list of the followed events is open

#### Scenario: A server without follows offers nothing to follow
- **GIVEN** an edition without `followed`
- **WHEN** the screen of an event is opened
- **THEN** « Suivre » is absent, and « Garder » is there

### Requirement: « Ne plus suivre » stops at once, and the follow can be taken up again
The follow SHALL be stopped without confirmation, by « Suivie » in the bar of its event or by « Ne plus suivre » in its thread, with or without network; the bar SHALL offer « Suivre » again, which takes it up again. In its thread, « Suivre de nouveau » SHALL take it up again, while it is not deleted (RG-102, RG-128).

#### Scenario: A follow is stopped from its event
- **GIVEN** the screen of a followed event, and a server that does not answer
- **WHEN** « Suivie » is touched in its bar, then the server answers
- **THEN** no confirmation was asked, « Suivre » was offered at once, the follow is in « Arrêtées », and the server received one stop

#### Scenario: A follow stopped is taken up again from its thread
- **GIVEN** a follow stopped by itself
- **WHEN** « Suivre de nouveau » is pressed in its thread
- **THEN** it is in « Suivies », « Ne plus suivre » is offered, and the server received one taking up again

#### Scenario: A follow followed, stopped and taken up again offline is sent in order
- **GIVEN** a server that does not answer
- **WHEN** an event is followed, stopped, then followed again, and the server answers
- **THEN** the server received a creation, a stop and a taking up again, in this order, and the follow is active

### Requirement: Following is usable with VoiceOver and at any text size
« Suivre », which becomes « Suivie », in the bar of an event, « Ne plus suivre », « Suivre de nouveau », « Voir le fil », « Voir les nouvelles suivies », « Nouvelles suivies · N » and each row of the list SHALL be buttons at least 44 points high whose label names the event. « Suivie » SHALL be part of the label of the line of a followed event, and the titles of « Tu suis », of the list and of its two parts SHALL be headers. The focus of VoiceOver SHALL stay on the button of the bar once it is touched, which then reads what it has become; a refresh SHALL not take it (RG-122, RG-128).

#### Scenario: The focus follows the gesture
- **GIVEN** the screen of an event
- **WHEN** « Suivre » is touched, then « Suivie »
- **THEN** the focus was on « Suivie », then is on « Suivre », and the label of its line held « suivie », then no more

#### Scenario: Every control to follow is tall enough
- **GIVEN** the screen of a next step and the one of an event followed, and the list with one follow of each part
- **WHEN** they are shown at the largest text size
- **THEN** « Suivre », « Suivie », « Voir le fil », « Nouvelles suivies · 2 » and the rows of the list are buttons at least 44 points high, and no title is cut

### Requirement: An event is followed from its screen
The bar of the card of an event SHALL give « Suivre », which VoiceOver explains by « La suite, les matins où il y a du nouveau. ». Touching it SHALL follow that event once, through the queue of the writes, with or without network; the bar and the card SHALL then show « Suivie », the card with « Dès la prochaine édition », or « Sur cet iPhone. Partira au retour du réseau. » while it waits. The line of a followed event SHALL say « Suivie ». It SHALL work for the previous mornings too, and on every iPhone of the user once the follows are refreshed (RG-97, RG-102, RG-122, RG-128).

#### Scenario: An event is followed in one gesture
- **GIVEN** the screen of an event of the edition of the day, and a server that answers
- **WHEN** « Suivre » is touched
- **THEN** the server received one creation for that day, that made, that section and that place, and the screen shows « Suivie » and « Dès la prochaine édition »

#### Scenario: An event is followed without network
- **GIVEN** the same screen, and a server that does not answer
- **WHEN** « Suivre » is touched, the app closed and opened again, then the server answers
- **THEN** « Suivie » and « Sur cet iPhone. Partira au retour du réseau. » were shown before and after the closing, and the server received one creation

#### Scenario: An event of a previous morning is followed
- **GIVEN** the edition of the day before, opened from « Matins précédents »
- **WHEN** the screen of one of its events is opened and « Suivre » touched
- **THEN** the screen shows « Suivie », and so does its line

#### Scenario: An event followed on the other iPhone is followed here
- **GIVEN** an edition shown
- **WHEN** a refresh brings a follow whose origin is its second general event
- **THEN** that line shows « Suivie », its card « Depuis » its day, and its bar « Suivie »
