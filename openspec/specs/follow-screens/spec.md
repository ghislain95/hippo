# follow-screens Specification

## Purpose
What the app shows of the followed events (RG-97, RG-102, RG-128): « Suivre » and « Ne plus suivre » under « Garder », through useFollow, the list « Nouvelles suivies » and the thread of each, online and offline, with VoiceOver and at any text size.

## Requirements

### Requirement: An event is followed from its unfolded text
An unfolded event SHALL end, under « Garder », with « Suivre » and « La suite, les matins où il y a du nouveau. ». Pressing it SHALL follow that event once, through the queue of the writes, with or without network; the event SHALL then show « Suivie » and « Dès la prochaine édition », or « Sur cet iPhone. Partira au retour du réseau. » while it waits, and « Ne plus suivre ». A folded event that is followed SHALL say « Suivie ». It SHALL work for the previous mornings too, and on every iPhone of the user once the follows are refreshed (RG-97, RG-102, RG-122, RG-128).

#### Scenario: An event is followed in one gesture
- **GIVEN** an unfolded event of the edition of the day, and a server that answers
- **WHEN** « Suivre » is pressed
- **THEN** the server received one creation for that day, that made, that section and that place, and the event shows « Suivie », « Dès la prochaine édition » and « Ne plus suivre »

#### Scenario: An event is followed without network
- **GIVEN** the same event, and a server that does not answer
- **WHEN** « Suivre » is pressed, the app closed and opened again, then the server answers
- **THEN** « Suivie » and « Sur cet iPhone. Partira au retour du réseau. » were shown before and after the closing, and the server received one creation

#### Scenario: An event of a previous morning is followed
- **GIVEN** the edition of the day before, opened from « Matins précédents »
- **WHEN** one of its events is unfolded and « Suivre » pressed
- **THEN** the event shows « Suivie »

#### Scenario: An event followed on the other iPhone is followed here
- **GIVEN** an edition shown folded
- **WHEN** a refresh brings a follow whose origin is its second general event
- **THEN** that event shows « Suivie » folded, and unfolded « Depuis » its day and « Ne plus suivre »

#### Scenario: A folded event has no button to follow it
- **GIVEN** an edition all folded
- **WHEN** Aujourd'hui is shown
- **THEN** « Suivre » is absent

### Requirement: « Suivre » says when it cannot follow
An event whose articles are all `link_only` SHALL offer no « Suivre » and say « Pas de suivi possible : ses médias refusent l'IA. ». With 10 active follows, « Suivre » SHALL say « Tu suis déjà 10 nouvelles. Arrête-en une pour suivre celle-ci. » with « Voir les nouvelles suivies », and send nothing. An edition answered by a server that has no `followed` SHALL offer no « Suivre » (RG-112, RG-121, RG-128).

#### Scenario: An event of media that refuse the AI cannot be followed
- **GIVEN** an event of two articles, both `link_only`
- **WHEN** it is unfolded
- **THEN** « Pas de suivi possible : ses médias refusent l'IA. » is shown, and « Suivre » is absent

#### Scenario: Ten follows leave no room
- **GIVEN** a copy with 9 active follows and one creation waiting in the queue
- **WHEN** an event is unfolded and « Suivre » pressed, then « Voir les nouvelles suivies »
- **THEN** « Tu suis déjà 10 nouvelles. Arrête-en une pour suivre celle-ci. » was shown, nothing was sent, and the list of the followed events is open

#### Scenario: A server without follows offers nothing to follow
- **GIVEN** an edition without `followed`
- **WHEN** an event is unfolded
- **THEN** « Suivre » is absent, and « Garder » is there

### Requirement: « Ne plus suivre » stops at once, and the follow can be taken up again
« Ne plus suivre » SHALL stop the follow without confirmation, from its event or its thread, with or without network; the event SHALL offer « Suivre » again, which takes it up again. In its thread, « Suivre de nouveau » SHALL take it up again, while it is not deleted (RG-102, RG-128).

#### Scenario: A follow is stopped from its event
- **GIVEN** a followed event, unfolded, and a server that does not answer
- **WHEN** « Ne plus suivre » is pressed, then the server answers
- **THEN** no confirmation was asked, « Suivre » was offered at once, the follow is in « Arrêtées », and the server received one stop

#### Scenario: A follow stopped is taken up again from its thread
- **GIVEN** a follow stopped by itself
- **WHEN** « Suivre de nouveau » is pressed in its thread
- **THEN** it is in « Suivies », « Ne plus suivre » is offered, and the server received one taking up again

#### Scenario: A follow followed, stopped and taken up again offline is sent in order
- **GIVEN** a server that does not answer
- **WHEN** an event is followed, stopped, then followed again, and the server answers
- **THEN** the server received a creation, a stop and a taking up again, in this order, and the follow is active

### Requirement: The list of the followed events tells what moved
« Nouvelles suivies » SHALL show « N sur 10 au plus. Pas de notification. », then « Suivies »: those with a step of the edition day first, then the latest step first, each with its title and « Du nouveau ce matin », « Rien de nouveau depuis hier », or « Rien de nouveau depuis le D » with « s'arrête seule le D' » once two mornings are quiet; a follow whose only step is of the edition day, or that the copy does not hold yet, says « Dès la prochaine édition », ranked by the day of its last step; then « Arrêtées », the latest stopped first, with « Sans nouvelle pendant 14 jours » or « Arrêtée le D », and « effacée le D' », 30 days after the stop. Each row SHALL open its thread. A follow waiting in the queue SHALL be listed with « Sur cet iPhone. Partira au retour du réseau. ». Without any: « Tu ne suis aucune nouvelle. Déplie un événement de l'édition et touche « Suivre ». » (RG-97, RG-128).

#### Scenario: The list tells each state
- **GIVEN** on 17 December 2026 a follow with a step of that day, one quiet since 12 December with 5 quiet mornings, one quiet since 16 December, and one stopped by itself on 10 December
- **WHEN** the list is shown without network
- **THEN** « 3 sur 10 au plus. Pas de notification. », then « Du nouveau ce matin », « Rien de nouveau depuis hier », « Rien de nouveau depuis le 12 décembre · s'arrête seule le 26 », in this order, then « Sans nouvelle pendant 14 jours · effacée le 9 janvier »

#### Scenario: A follow made this morning waits for the next edition
- **GIVEN** on 17 December 2026 a follow with a step of that day, one made that morning from the edition of that day, and one quiet since 16 December
- **WHEN** the list is shown
- **THEN** « Du nouveau ce matin », « Dès la prochaine édition » and « Rien de nouveau depuis hier » come in this order

#### Scenario: An empty list says how to follow
- **GIVEN** a copy without follows, and one creation refused
- **WHEN** the list is shown
- **THEN** « Tu ne suis aucune nouvelle. Déplie un événement de l'édition et touche « Suivre ». » is visible

### Requirement: The thread is read without network
The thread SHALL show the title of the follow, « Suivie depuis le D » or « Arrêtée · effacée le D », its steps the latest first, each with its day, its title, its facts with their media, its disagreements under « Les médias ne disent pas la même chose », or the titles and media of its articles when it has no sentence, each opening its article; then « Textes rédigés par l'IA à partir des médias cités. » when one step has a sentence; then « Ne plus suivre » with « S'arrête seule après 14 jours sans nouveauté. », or « Suivre de nouveau » with « Tu peux la reprendre pendant 30 jours. ». A follow waiting in the queue SHALL show its one step from the edition of the copy. A follow the copy no longer holds SHALL say « Cette nouvelle suivie n'est plus disponible. » (RG-97, RG-122, RG-128).

#### Scenario: A thread of three mornings is read offline
- **GIVEN** a follow with steps of 15, 16 and 17 December 2026, the last with a disagreement, and a server that does not answer
- **WHEN** its thread is opened and a medium of its first step pressed
- **THEN** « Jeudi 17 décembre », « Mercredi 16 décembre » and « Mardi 15 décembre » come in this order with their titles and sentences, the disagreement under « Les médias ne disent pas la même chose », and the article of that medium is opened

#### Scenario: A follow deleted meanwhile says so
- **GIVEN** a thread open, of a follow stopped 30 days ago
- **WHEN** a refresh no longer lists it
- **THEN** « Cette nouvelle suivie n'est plus disponible. » is shown

#### Scenario: A follow not yet sent shows its first step
- **GIVEN** an event followed without network
- **WHEN** its thread is opened from the list
- **THEN** it shows the day, the title and the sentences of that event, and « Ne plus suivre »

### Requirement: Following is usable with VoiceOver and at any text size
« Suivre », « Ne plus suivre », « Suivre de nouveau », « Voir le fil », « Voir les nouvelles suivies », « Nouvelles suivies · N » and each row of the list SHALL be buttons at least 44 points high whose label names the event. « Suivie » SHALL be part of the label of a folded event, and the titles of « Tu suis », of the list and of its two parts SHALL be headers. Once « Suivre » is pressed the focus of VoiceOver SHALL be on « Suivie »; once « Ne plus suivre » is, on « Suivre »; a refresh SHALL not take it (RG-122, RG-128).

#### Scenario: The focus follows the gesture
- **GIVEN** an unfolded event
- **WHEN** « Suivre » is pressed, then « Ne plus suivre »
- **THEN** the focus was on « Suivie », then is on « Suivre », and the label of the event held « suivie », then no more

#### Scenario: Every control to follow is tall enough
- **GIVEN** an edition with a next step unfolded and an event followed, and the list with one follow of each part
- **WHEN** both are shown at the largest text size
- **THEN** « Suivre », « Ne plus suivre », « Voir le fil », « Nouvelles suivies · 2 » and the rows of the list are buttons at least 44 points high, and no title is cut
