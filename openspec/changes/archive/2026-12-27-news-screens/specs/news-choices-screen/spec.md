# news-choices-screen Delta

## ADDED Requirements

### Requirement: The topics are cards in their colour
Each topic followed SHALL be a card filled with its colour, the same in both themes, with its curves of ink, its symbol, its name whole, how many sources it has and the start of its words; touching it SHALL open its page. « Actualité générale » SHALL be the first card, without a weight, and SHALL say in words when one of its sources no longer answers. Each topic proposed SHALL be a pale card edged in its colour, which opens its sheet. Every text of a card SHALL read at 4.5:1 at least on it. The cards SHALL be raised above the page and answer the finger with a drop of ink (RG-126, RG-127).

#### Scenario: A topic is a card in its colour
- **GIVEN** « Java et JVM » followed with three sources
- **WHEN** the page is shown, then its card touched
- **THEN** the card was filled with the colour of that topic under its curves, with « Java et JVM », « 3 sources » and its words, and the page of the topic is open

#### Scenario: Every colour of the topics is read
- **WHEN** the cards of the sixteen topics of the catalogue and the one of a topic created are drawn, in both themes
- **THEN** every text and the ink of every gauge read at 4.5:1 at least on the ground of their card

#### Scenario: A failing source of the news is told on its card
- **GIVEN** a general source that no longer answers
- **WHEN** the page is shown
- **THEN** the card « Actualité générale » says « 1 ne répond plus », and so does its label

#### Scenario: A topic proposed opens its sheet
- **GIVEN** a topic proposed with four sources
- **WHEN** its card is touched
- **THEN** it named three of them, and its sheet is open

### Requirement: The weight of a topic is set by the finger on its card
The card of a topic followed SHALL show its weight as a gauge of three places, inked over one for « Moins », two for « Normal » and three for « Plus », with the name of the weight and how many events it gives at most. A finger that goes sideways on the gauge SHALL take its ink along, with a light tap as it crosses from one weight to another, and the words of the weight under it; let go, one change SHALL be sent, none when the weight is the same. A touch on a place SHALL set that weight. For VoiceOver the gauge SHALL be one adjustable element, that says its topic and its weight. Refused, not answered, or taken by iOS, the ink SHALL go back to the weight before, and a refusal SHALL be said. Offline, the gauge SHALL show the weight and not move. A swipe back SHALL start from the left edge of the screen only (RG-126, RG-127, RG-141, ADR-0051).

#### Scenario: The finger sets a weight in one change
- **GIVEN** the card of « Java et JVM » at Normal
- **WHEN** a finger takes its gauge from Normal over Moins, then to Plus, and lets go
- **THEN** « Moins », then « Plus » were shown with one light tap each, `{"weight":"more"}` was sent once, after the finger let go, and the gauge is inked over three places

#### Scenario: A weight let go where it was sends nothing
- **GIVEN** the card of a topic at Normal
- **WHEN** a finger takes its gauge to Plus, comes back to Normal and lets go
- **THEN** nothing is sent

#### Scenario: A touch on a place sets that weight
- **GIVEN** the card of a topic at Normal
- **WHEN** the first place of its gauge is touched
- **THEN** `{"weight":"less"}` is sent once, and the page of the topic is not opened

#### Scenario: VoiceOver adjusts a weight
- **GIVEN** VoiceOver on, and a topic at Moins
- **WHEN** its gauge is incremented, then incremented again once the server answered, then once more
- **THEN** its value was « Moins, 1 événement au plus », then « Normal, 2 événements au plus », then « Plus, 3 événements au plus », and two changes were sent

#### Scenario: A weight that is not answered goes back on its card
- **GIVEN** the card of a topic at Normal, and a server that does not answer
- **WHEN** a finger takes its gauge to Plus and lets go
- **THEN** « Normal » is shown again, the failure is said, and nothing is sent later

#### Scenario: Two weights are not sent together
- **GIVEN** the weight of a topic sent and not answered yet
- **WHEN** the gauge of another topic is set
- **THEN** one change was sent, « Un changement était déjà en cours. Refais ce geste. » is said, and the second gauge is back at its weight

#### Scenario: Offline, a gauge shows its weight and does not move
- **GIVEN** the choices read with a topic at Moins, then a server that does not answer
- **WHEN** the page is opened again and that gauge touched
- **THEN** « Moins » is shown, the gauge is off, and nothing is sent

#### Scenario: A gauge taken away by iOS goes back
- **GIVEN** a finger that took the gauge of a topic from Normal to Plus
- **WHEN** iOS takes the touch away
- **THEN** « Normal » is shown again, and nothing is sent

#### Scenario: A gauge is usable at the largest text size
- **WHEN** the page is shown at the largest text size
- **THEN** each gauge is at least 44 points high, and neither the name of a topic nor the one of its weight is cut

#### Scenario: Only the left edge goes back
- **WHEN** the page « Ta veille » is opened
- **THEN** its screen does not go back on a swipe from anywhere

## MODIFIED Requirements

### Requirement: The page shows the same links from two sides
The page SHALL have two sides, « Thèmes » and « Sources ». Thèmes SHALL show « Actualité générale », then the topics followed, each a card in its colour with its weight, then those Hippo proposes, then what the editions cost this month and their cap. Sources SHALL show, each group only when it holds something: « À regarder » for the failing sources, « Actualités » in one row, « Utilisées par tes thèmes » with the names of the topics under each source, « Sans thème », and « Coupées ». Both sides SHALL say « Un changement compte dès la prochaine édition. » (RG-121, RG-126, RG-127).

#### Scenario: The topics come before those proposed
- **GIVEN** five topics followed, and a catalogue of sixteen
- **WHEN** the page is shown
- **THEN** « Actualité générale » is followed by the five, then « Proposés par Hippo » by the eleven others, and « 0,41 $ sur 1,50 $ » is visible with what happens at the cap

#### Scenario: The sources tell who uses them
- **GIVEN** a source of two topics, one without any, one cut, one failing for three days and a silent one of a topic
- **WHEN** « Sources » is pressed
- **THEN** the first shows the names of its two topics, the second is under « Sans thème », the third under « Coupées », the fourth under « À regarder » with « Ne répond plus depuis 3 jours », and the silent one is not under « À regarder »

#### Scenario: A source used by every topic is told shortly
- **GIVEN** a source tied to the five topics followed
- **WHEN** « Sources » is pressed
- **THEN** it shows « Tes 5 thèmes »

### Requirement: A failure and a silence are told apart
The page of a failing source SHALL say since when it does not answer, why in words, that Hippo tries again by itself once a day, the last answer and the last attempt, and offer « Réessayer maintenant », « Changer l'adresse » and « Couper cette source ». The page of a silent one SHALL say that its site answers but published nothing since a date, that this is not a failure, and offer to cut it only. What a failure says SHALL be on a card edged in the warning colour, seen on the page in both themes; what a silence says SHALL not (RG-111, RG-127).

#### Scenario: A failing source is tried again
- **GIVEN** a source failing for three days, whose site answers again
- **WHEN** « Réessayer maintenant » is pressed
- **THEN** « Ne répond plus depuis 3 jours » gives way to the page of a source that is read

#### Scenario: A failing source still fails
- **WHEN** « Réessayer maintenant » is pressed and the server answers `site-unreachable`
- **THEN** « Le site ne répond toujours pas. » is visible, and the three gestures are still there

#### Scenario: A silent source is not an alert
- **GIVEN** a silent source whose last article is 99 days old
- **WHEN** it is opened
- **THEN** « Rien de neuf depuis 99 jours » and « Ce n'est pas une panne. » are visible, and neither « Réessayer maintenant » nor « Changer l'adresse » is

#### Scenario: The card of a failure is seen on the page
- **GIVEN** a failing source, then a silent one
- **WHEN** each is opened in the light theme, then in the dark one
- **THEN** the card of the failure has an edge at 1.5:1 at least of the page, its texts read at 4.5:1 at least on its ground, and the card of the silence has no edge
