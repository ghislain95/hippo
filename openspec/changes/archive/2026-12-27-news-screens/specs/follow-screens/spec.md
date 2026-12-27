# follow-screens Delta

## ADDED Requirements

### Requirement: Each story shows its mornings on a thread of ink
Under its title, each card of « Nouvelles suivies » SHALL draw a thread of fifteen mornings: inked from the first morning of the story to the last edition day, or to the day it stopped, pale after it, with a dot on each morning that brought a step. A story older than fourteen days SHALL have its last morning at the right end, and keep the dot of its last step. The dot of a step of this morning SHALL stand out. The thread SHALL be silent for VoiceOver, and the label of the card SHALL say how many mornings brought something new once there are two. The ink SHALL be drawn once, as the page opens, and be there at once with reduced motion. It SHALL be read in the copy, without network (RG-97, RG-128).

#### Scenario: A story has a dot for each morning that moved
- **GIVEN** on 17 December 2026 a story with steps of 12, 13, 16 and 17 December
- **WHEN** the list is shown without network
- **THEN** its thread is inked over five days and has four dots, on its first, second, fifth and sixth mornings, the last one standing out, and its label says « 4 matins avec du nouveau »

#### Scenario: A quiet story keeps its last dot
- **GIVEN** on 31 December 2026 a story whose steps are of 1 and 14 December
- **WHEN** the list is shown
- **THEN** its thread is inked to its right end, with one dot at its left end

#### Scenario: A stopped story ends on the day it stopped
- **GIVEN** a story with steps of 1 and 3 December 2026, stopped on 6 December
- **WHEN** the list is shown on 17 December
- **THEN** its thread is inked over five days, in the muted colour, with two dots

#### Scenario: The ink is drawn once
- **GIVEN** the list opened, its threads drawn
- **WHEN** a story is opened, then left
- **THEN** the threads were drawn from their left end at the opening, and are whole at the return

#### Scenario: The threads are there with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** the list is shown
- **THEN** each thread is whole from the first image

### Requirement: Nothing that lived has left the followed events
A card of the list SHALL be raised above the page and answer the finger with a drop of ink, and the thread it opens SHALL keep its line and its dots, the latest in the accent (RG-128, ADR-0051).

#### Scenario: Nothing that lived has left the followed events
- **GIVEN** the list with a story of three mornings
- **WHEN** a finger is laid on its card, then lifted
- **THEN** the card had a shadow and a drop of ink, and its thread is open, with three steps on their line, the latest dot in the accent

## MODIFIED Requirements

### Requirement: The list of the followed events tells what moved
« Nouvelles suivies » SHALL show « N sur 10 au plus. Pas de notification. », then « Suivies »: those with a step of the edition day first, then the latest step first, each a card with its title, its thread of ink and « Du nouveau ce matin », « Rien de nouveau depuis hier », or « Rien de nouveau depuis le D » with « s'arrête seule le D' » once two mornings are quiet; a follow whose only step is of the edition day, or that the copy does not hold yet, says « Dès la prochaine édition », ranked by the day of its last step; then « Arrêtées », the latest stopped first, with « Sans nouvelle pendant 14 jours » or « Arrêtée le D », and « effacée le D' », 30 days after the stop. Each card SHALL open its thread. A follow waiting in the queue SHALL be listed with « Sur cet iPhone. Partira au retour du réseau. ». Without any: « Aucune nouvelle suivie » and « Ouvre un événement de l'édition et touche « Suivre ». » (RG-97, RG-128).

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
- **THEN** « Aucune nouvelle suivie » and « Ouvre un événement de l'édition et touche « Suivre ». » are visible

### Requirement: Following is usable with VoiceOver and at any text size
« Suivre », which becomes « Suivie », in the bar of an event, « Ne plus suivre », « Suivre de nouveau », « Voir le fil », « Voir les nouvelles suivies », « Nouvelles suivies · N » and each card of the list SHALL be buttons at least 44 points high whose label names the event. « Suivie » SHALL be part of the label of the line of a followed event, and the titles of « Tu suis », of the list and of its two parts SHALL be headers. The focus of VoiceOver SHALL stay on the button of the bar once it is touched, which then reads what it has become; a refresh SHALL not take it (RG-122, RG-128).

#### Scenario: The focus follows the gesture
- **GIVEN** the screen of an event
- **WHEN** « Suivre » is touched, then « Suivie »
- **THEN** the focus was on « Suivie », then is on « Suivre », and the label of its line held « suivie », then no more

#### Scenario: Every control to follow is tall enough
- **GIVEN** the screen of a next step and the one of an event followed, and the list with one follow of each part
- **WHEN** they are shown at the largest text size
- **THEN** « Suivre », « Suivie », « Voir le fil », « Nouvelles suivies · 2 » and the cards of the list are buttons at least 44 points high, and no title is cut
