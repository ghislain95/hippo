# Spec delta: edition-screen

## MODIFIED Requirements

### Requirement: The previous mornings stay readable
The edition block SHALL have a tile « Matins précédents » under the edition, in every state, when the copy holds another edition of the last seven days than the one shown. It SHALL open their list, the latest first, under the name of their month, each drawn as a dawn with its date, the title of its main event and its number of events, « Aucun événement » for an empty one. The main event is the first that was not dismissed, of the general news, then of the tech watch, then of the next steps of what is followed. The sky of a dawn SHALL come from its date, its sun SHALL be higher when there are more events, and down once the edition is read, which its text SHALL say too. Under the list SHALL be written that Hippo keeps the editions of the last seven days. Each dawn SHALL open its edition, which grows from it, shown as in Aujourd'hui, ending with « Fin de l'édition », without « J'ai terminé », whether it was read or not (RG-97, RG-124).

#### Scenario: A previous morning is read offline
- **GIVEN** a copy that holds the editions of 16, 15 and 13 December, the last one empty, and a server that does not answer
- **WHEN** « Matins précédents » is touched, then « Mardi 15 décembre », and the line of an event
- **THEN** the list held « Mardi 15 décembre » and « Dimanche 13 décembre », the first with its number of events, the screen of the event shows its sentences with their tags, and « J'ai terminé » is not in the edition

#### Scenario: Without another morning there is no line
- **GIVEN** a copy that holds the edition of the day only
- **WHEN** Aujourd'hui is shown
- **THEN** « Matins précédents » is absent

#### Scenario: Yesterday's edition shown is not a previous morning
- **GIVEN** a copy that holds the editions of 15 and 14 December, on 16 December at 07:00
- **WHEN** « Matins précédents » is touched
- **THEN** the list holds « Lundi 14 décembre » only

#### Scenario: A morning that is gone says so
- **GIVEN** the edition of 10 December opened from the list
- **WHEN** a sync of 17 December no longer lists it, and a link opens the edition `hier`
- **THEN** each screen says « Cette édition n'est plus disponible. »

#### Scenario: A dawn says what the morning was
- **GIVEN** the edition of 15 December, six events, the first « Le pont ferme », not read, and that of 14 December, read
- **WHEN** « Matins précédents » is touched
- **THEN** the dawn of the 15th shows « Le pont ferme » and « 6 événements » with its sun up, and that of the 14th says « lue » with its sun down

#### Scenario: A dismissed event is not the title of its dawn
- **GIVEN** an edition whose first event was dismissed on the iPhone, without network
- **WHEN** « Matins précédents » is touched
- **THEN** its dawn shows the title of the second event, and never that of the first

#### Scenario: The screen says how long the mornings are kept
- **WHEN** « Matins précédents » is shown, with mornings, then without any
- **THEN** « Hippo garde les éditions des 7 derniers jours. » is written both times
