## MODIFIED Requirements

### Requirement: The page shows the same links from two sides
The page SHALL have two sides, « Thèmes » and « Sources ». Thèmes SHALL show « Actualité générale », then the topics followed, each a card in its colour with its weight, then those Hippo proposes, then what the editions cost this month and their cap. Sources SHALL show, each group only when it holds something: « À regarder » for the failing sources, « Actualités » in one row, « Utilisées par tes thèmes » with the names of the topics under each source, « Sans thème », and « Coupées ». Each side SHALL have a plus beside a title: « Créer un thème », as VoiceOver reads it, beside « Ce que tu suis »; « Ajouter une source » beside « Tes sources », the first line of its side. No row of the page SHALL say it again, and « Capturer » SHALL stay the only plus of its bar. Without a topic followed, or without a source, the side SHALL say so and what the plus does. While the choices cannot be changed, the plus SHALL be greyed and do nothing. Both sides SHALL say « Un changement compte dès la prochaine édition. » (RG-121, RG-126, RG-127).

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

#### Scenario: Each side has its plus beside its title
- **GIVEN** five topics followed, and their sources
- **WHEN** the plus read « Créer un thème » is pressed, its sheet closed, then « Sources » and the plus read « Ajouter une source »
- **THEN** the first is on the line of « Ce que tu suis », before the five topics, the second on the line of « Tes sources », before every group; each is a target of 44 points at least and opens its sheet, and no row has these words

#### Scenario: A side with nothing says what to do
- **GIVEN** no topic followed, and no source
- **WHEN** each side is shown
- **THEN** « Tu ne suis aucun thème. Touche + pour en créer un. », then « Tu n'as aucune source. Touche + pour en ajouter une. », is visible under the title that has the plus

#### Scenario: Offline the plus is greyed
- **GIVEN** the choices read, then a server that does not answer
- **WHEN** the page is opened again, and the plus of each side pressed
- **THEN** each is said disabled, and no sheet is opened
