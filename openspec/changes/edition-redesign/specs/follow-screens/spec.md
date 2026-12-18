# Spec Delta

## ADDED Requirements

### Requirement: An event is followed from its screen
The screen of an event SHALL give, under « Garder », « Suivre » and « La suite, les matins où il y a du nouveau. ». Touching it SHALL follow that event once, through the queue of the writes, with or without network; the screen SHALL then show « Suivie » and « Dès la prochaine édition », or « Sur cet iPhone. Partira au retour du réseau. » while it waits, and « Ne plus suivre ». The line of a followed event SHALL say « Suivie ». It SHALL work for the previous mornings too, and on every iPhone of the user once the follows are refreshed (RG-97, RG-102, RG-122, RG-128).

#### Scenario: An event is followed in one gesture
- **GIVEN** the screen of an event of the edition of the day, and a server that answers
- **WHEN** « Suivre » is touched
- **THEN** the server received one creation for that day, that made, that section and that place, and the screen shows « Suivie », « Dès la prochaine édition » and « Ne plus suivre »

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
- **THEN** that line shows « Suivie », and its screen « Depuis » its day and « Ne plus suivre »

## MODIFIED Requirements

### Requirement: « Suivre » says when it cannot follow
An event whose articles are all `link_only` SHALL offer no « Suivre » on its screen and say « Pas de suivi possible : ses médias refusent l'IA. ». With 10 active follows, « Suivre » SHALL say « Tu suis déjà 10 nouvelles. Arrête-en une pour suivre celle-ci. » with « Voir les nouvelles suivies », and send nothing. An edition answered by a server that has no `followed` SHALL offer no « Suivre » (RG-112, RG-121, RG-128).

#### Scenario: An event of media that refuse the AI cannot be followed
- **GIVEN** an event of two articles, both `link_only`
- **WHEN** its screen is opened
- **THEN** « Pas de suivi possible : ses médias refusent l'IA. » is shown, and « Suivre » is absent

#### Scenario: Ten follows leave no room
- **GIVEN** a copy with 9 active follows and one creation waiting in the queue
- **WHEN** the screen of an event is opened and « Suivre » touched, then « Voir les nouvelles suivies »
- **THEN** « Tu suis déjà 10 nouvelles. Arrête-en une pour suivre celle-ci. » was shown, nothing was sent, and the list of the followed events is open

#### Scenario: A server without follows offers nothing to follow
- **GIVEN** an edition without `followed`
- **WHEN** the screen of an event is opened
- **THEN** « Suivre » is absent, and « Garder » is there

### Requirement: Following is usable with VoiceOver and at any text size
« Suivre », « Ne plus suivre », « Suivre de nouveau », « Voir le fil », « Voir les nouvelles suivies », « Nouvelles suivies · N » and each row of the list SHALL be buttons at least 44 points high whose label names the event. « Suivie » SHALL be part of the label of the line of a followed event, and the titles of « Tu suis », of the list and of its two parts SHALL be headers. Once « Suivre » is touched the focus of VoiceOver SHALL be on « Suivie »; once « Ne plus suivre » is, on « Suivre »; a refresh SHALL not take it (RG-122, RG-128).

#### Scenario: The focus follows the gesture
- **GIVEN** the screen of an event
- **WHEN** « Suivre » is touched, then « Ne plus suivre »
- **THEN** the focus was on « Suivie », then is on « Suivre », and the label of its line held « suivie », then no more

#### Scenario: Every control to follow is tall enough
- **GIVEN** the screen of a next step and the one of an event followed, and the list with one follow of each part
- **WHEN** they are shown at the largest text size
- **THEN** « Suivre », « Ne plus suivre », « Voir le fil », « Nouvelles suivies · 2 » and the rows of the list are buttons at least 44 points high, and no title is cut

## REMOVED Requirements

### Requirement: An event is followed from its unfolded text
**Reason**: There is no unfolded event any more (RG-122 rewritten, RG-128 retouched).
**Migration**: « An event is followed from its screen » in this capability; the swipe and the menu in `edition-gestures`.
