## ADDED Requirements

### Requirement: The page of a topic sets its weight
The page of a topic SHALL show, under its words, « Place dans Ta veille » with « Plus », « Normal » and « Moins », the weight of the topic chosen, and « Plus : 3 événements au plus. Normal : 2. Moins : 1. ». A choice SHALL be sent at once, as every change of the page: online only, one at a time, undone on the screen and said when refused or not answered (RG-127, RG-141).

#### Scenario: The weight is chosen on the page of a topic
- **GIVEN** the page of « Java et JVM » at Normal
- **WHEN** « Plus » is touched
- **THEN** `{"weight":"more"}` is sent for that topic, and « Plus » is chosen once the server answered

#### Scenario: A weight without answer is undone
- **GIVEN** the page of a topic at Normal, and a server that does not answer
- **WHEN** « Moins » is touched
- **THEN** « Normal » is chosen again, the failure is said, and nothing is sent later

#### Scenario: Offline, the weight is shown and not changed
- **GIVEN** the choices read with a topic at Moins, then a server that does not answer
- **WHEN** the page of that topic is opened again
- **THEN** « Moins » is chosen, the three choices are off, and nothing is sent

### Requirement: The page Ta veille lists the dismissed events of the last seven days
The page « Ta veille » SHALL show « Écartés ces 7 jours », the events dismissed in the editions the iPhone holds, the latest edition first, then in the order of the edition, each with its title, the name of its section or of its topic, and « Remettre », which puts it back through the queue, offline too. Without any, the section SHALL not be shown (RG-102, RG-124, RG-133).

#### Scenario: The dismissed events of the week are listed
- **GIVEN** a copy with the editions of 16 and 17 December 2026, one event dismissed in each, and an event dismissed without network on 17 December
- **WHEN** the page « Ta veille » is opened without network
- **THEN** « Écartés ces 7 jours » lists the two events of 17 December, then the one of 16 December, each with « Remettre »

#### Scenario: An event is put back from the page
- **GIVEN** the page « Ta veille » listing one dismissed event
- **WHEN** « Remettre » is touched
- **THEN** a mark `{"dismissed":false}` is queued for that event, the section is no longer shown, and the event is back in the list of its edition, still read

#### Scenario: Without a dismissed event the section is absent
- **GIVEN** a copy whose editions have no dismissed event
- **WHEN** the page « Ta veille » is opened
- **THEN** « Écartés ces 7 jours » is not shown

#### Scenario: The dismissed events are usable with VoiceOver
- **GIVEN** the page « Ta veille » listing a dismissed event
- **WHEN** VoiceOver reaches it
- **THEN** its title and section are read as one element, and « Remettre » is a button named with the title of the event
