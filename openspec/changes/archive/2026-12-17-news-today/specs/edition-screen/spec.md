# edition-screen Delta

Terms used below: an **edition**, its **events** and their **articles** are those of `edition-reading`, read from **the copy** (`offline-cache`) only; the **edition day** is the date in Paris, the day before until 5:00; an event is **folded** when it shows its title only. Every scenario runs in jest on a real SQLite copy filled by fake answers; every title is fictional. Unless a scenario says otherwise, it is 16 December 2026 at 07:00 in Paris, and the edition of that day is in the copy, not read.

## ADDED Requirements

### Requirement: The edition is scanned by its titles and has an end
Aujourd'hui SHALL show the edition of the edition day: « L'édition du matin », the number of its events and its reading time, « Actualités », « Veille tech », each with its events in the order of the edition, all folded, then « C'est tout pour ce matin » and « Prochaine édition vers 6 h 15. ». A folded event SHALL show its title and, under it, how many media tell it, or the name of the only one (RG-97, RG-114, RG-122).

#### Scenario: An edition is shown by its titles
- **GIVEN** an edition of 6 minutes with two general events, of three media and of one media named « Octet », and a tech event
- **WHEN** Aujourd'hui is shown, the server not answering
- **THEN** « 3 événements · 6 min de lecture », both sections, the three titles in order, « 3 médias », « Octet » and the end are visible, and no sentence is

#### Scenario: Two articles of one media count for one
- **GIVEN** an event of two articles of « Octet » and one of « La Dune »
- **WHEN** Aujourd'hui is shown
- **THEN** the event shows « 2 médias »

### Requirement: An event unfolds in place, each sentence with its media
Pressing an event SHALL unfold it where it is, and fold it again; several MAY be unfolded together. Unfolded, it SHALL show each sentence followed by the media it comes from, each opening its article, then « Aussi dans » the media of the articles that no sentence names. An event without a sentence SHALL show the title and the media of each of its articles, each opening it (RG-115, RG-116, RG-119, RG-122).

#### Scenario: Each sentence opens its articles
- **GIVEN** an event of three articles, of « La Croix », « Octet » and « La Dune », whose first sentence comes from the first two and the second from the second
- **WHEN** it is pressed, then « Octet » under the second sentence
- **THEN** the first sentence is followed by « La Croix » and « Octet », the second by « Octet », « Aussi dans » shows « La Dune », and the link of the article of « Octet » is opened outside the app

#### Scenario: Two articles of one media are told apart
- **GIVEN** a sentence that comes from two articles of « Octet »
- **WHEN** its event is unfolded
- **THEN** it is followed by « Octet » and « Octet (2) », each opening its own article

#### Scenario: An event without text shows its titles and links
- **GIVEN** an event without a sentence, of thirteen articles
- **WHEN** it is unfolded, and its last article is pressed
- **THEN** the thirteen titles are visible, each with its media, and the link of the last one is opened

#### Scenario: Unfolding an event leaves the others
- **GIVEN** two events, the first unfolded
- **WHEN** the second is pressed, then the first
- **THEN** both were unfolded, then the second only

### Requirement: The importance is told soberly, the topic always
An event SHALL tell its importance only when it is « Important » or « Majeur », in words. An event of the tech watch with a topic SHALL show its name, and the first one of the section « À la une » too (RG-117, RG-118, RG-122).

#### Scenario: Only the two highest levels are written
- **GIVEN** general events judged `major`, `important`, `notable`, `info`, one without importance and one of a level the app does not know
- **WHEN** Aujourd'hui is shown
- **THEN** the first shows « Majeur », the second « Important », and the four others no importance

#### Scenario: A tech event shows its topic
- **GIVEN** a tech watch of two events, of the topics « Java et JVM » and « Bases de données »
- **WHEN** Aujourd'hui is shown
- **THEN** both show the name of their topic, and the first one only « À la une »

#### Scenario: A tech watch without topics has no front page
- **GIVEN** an edition made without the AI
- **WHEN** Aujourd'hui is shown
- **THEN** « À la une » is absent

### Requirement: A surplus is folded, never thrown away
Beyond 6 general events and 4 tech events, the others SHALL be folded under « Voir les N autres », which shows them at the end of their section. One event alone SHALL never be folded so (RG-122).

#### Scenario: A busy day folds its surplus
- **GIVEN** an edition of 9 general events and 8 tech events
- **WHEN** Aujourd'hui is shown, then « Voir les 3 autres » is pressed
- **THEN** 6 general and 4 tech events were shown, with « Voir les 3 autres » and « Voir les 4 autres », then the 9 general ones and still 4 tech ones, and the focus of VoiceOver is on the seventh

#### Scenario: One event more is shown
- **GIVEN** an edition of 7 general events
- **WHEN** Aujourd'hui is shown
- **THEN** the 7 are visible, without « Voir »

### Requirement: What is missing is said without filling
An empty section SHALL say « Rien de marquant. » or « Rien d'utile à tes sujets. »; a section whose events have no sentence at all, « Les titres seuls, sans texte rédigé. ». An edition without any event SHALL say « Un jour calme : rien à raconter. », or « Les sources n'ont pas pu être lues. » when they could not, without section, end nor « J'ai terminé » (RG-114, RG-116, RG-122).

#### Scenario: A poor day is short and says so
- **GIVEN** an edition of one general event and no tech event
- **WHEN** Aujourd'hui is shown
- **THEN** « 1 événement · 1 min de lecture » is visible, and « Veille tech » says « Rien d'utile à tes sujets. »

#### Scenario: An edition of titles says so
- **GIVEN** an edition whose general events have sentences, and whose tech events have none
- **WHEN** Aujourd'hui is shown
- **THEN** « Les titres seuls, sans texte rédigé. » is under « Veille tech » only

#### Scenario: An empty edition has nothing to finish
- **GIVEN** an edition without event, then one without event whose sources could not be read
- **WHEN** Aujourd'hui is shown on each
- **THEN** the first says « Un jour calme : rien à raconter. », the second « Les sources n'ont pas pu être lues. », and neither has « J'ai terminé »

### Requirement: Only web links are opened
A link SHALL be opened outside the app, and only when it starts with `http://` or `https://`. An article with any other link SHALL be shown as plain text. A link that cannot be opened SHALL say « Impossible d'ouvrir l'article. » (RG-02, RG-122).

#### Scenario: Another kind of link is not a link
- **GIVEN** an event whose three articles have the links `javascript:alert(1)`, `tel:15` and `HTTPS://octet.example.com/a`
- **WHEN** it is unfolded and each article is pressed
- **THEN** only the third is a link, and only its link was opened

#### Scenario: A link that cannot be opened says so
- **GIVEN** a phone that refuses to open a link
- **WHEN** an article is pressed
- **THEN** « Impossible d'ouvrir l'article. » is shown as an alert in its event

### Requirement: « J'ai terminé » alone makes the edition read
An edition to read SHALL end with « J'ai terminé ». Pressing it SHALL fold the edition into one line, « Édition du matin lue », bring the screen back to its top and record it (`offline-writes`). Nothing else SHALL make an edition read. An edition read SHALL be one line wherever it was read; pressing that line SHALL show it again in place, without « J'ai terminé », and fold it again (RG-97, RG-123).

#### Scenario: The readings move up once the edition is finished
- **GIVEN** an edition to read, an item to read, and a server that does not answer
- **WHEN** « J'ai terminé » is pressed
- **THEN** « Édition du matin lue » is visible, no event is, « À lire » comes next, and the screen is back at its top

#### Scenario: Reaching the end does not make the edition read
- **GIVEN** an edition to read
- **WHEN** every event is unfolded and the screen scrolled to its end, then left and shown again
- **THEN** the edition is still to read, and nothing was sent about it

#### Scenario: An edition read on the other iPhone is one line
- **GIVEN** an edition shown to read
- **WHEN** a sync gives it as read
- **THEN** « Édition du matin lue » is visible, no event is, and the screen is back at its top without animation

#### Scenario: An edition read can be opened again
- **GIVEN** an edition read
- **WHEN** its line is pressed, then pressed again
- **THEN** its titles were visible without « J'ai terminé », then are not, and nothing was sent

### Requirement: Another edition brings the screen back to its top
When the edition shown gives way to the one of another day or to none, is made again, or becomes read on another iPhone, the screen SHALL go back to its top, without animation. It SHALL stay where it is while the edition shown is the same, at midnight included, and when an edition arrives where there was none (RG-122, RG-123).

#### Scenario: An edition made again starts folded, at the top
- **GIVEN** the edition of the day with an event unfolded
- **WHEN** a sync brings the one made again for the same day
- **THEN** its events are folded, and the screen is back at its top without animation

#### Scenario: The edition of the next day takes the place of the one shown
- **GIVEN** a copy that holds the editions of 15 and 16 December, shown at 04:30 on 16 December
- **WHEN** the app comes back at 05:30
- **THEN** the edition of 16 December is shown, and the screen is back at its top without animation

#### Scenario: The same edition leaves the screen where it is
- **GIVEN** a copy that holds the edition of 15 December only
- **WHEN** a sync brings the one of 16 December, then another sync brings an item
- **THEN** the screen was never moved

### Requirement: An edition that cannot be read does not break the screens
An edition of the copy that is not one SHALL be « Cette édition n'est plus disponible. », in Aujourd'hui and on its own screen, the rest of Aujourd'hui unchanged (RG-122, RG-124).

#### Scenario: A malformed edition of the copy is not available
- **GIVEN** a copy whose edition of the day holds an event that is `null`, and an item to read
- **WHEN** Aujourd'hui is shown, then the screen of that edition
- **THEN** both say « Cette édition n'est plus disponible. », and « À lire » is shown in Aujourd'hui

### Requirement: The screen says what it knows of the edition of the day
Until 5:00 in Paris, Aujourd'hui SHALL keep the edition of the day before, under « L'édition d'hier » or « Édition d'hier lue », ending with « Fin de l'édition ». Without the edition of the edition day, it SHALL show one line: « Prochaine édition vers 6 h 15. » until 6:15; « Pas d'édition aujourd'hui. » once the server answered after noon that there is none; otherwise « L'édition de ce matin n'est pas encore arrivée. ». Before the editions were ever received, and when the copy holds none, it SHALL show nothing of the editions (RG-100, RG-114, RG-122).

#### Scenario: Midnight does not take the edition away
- **GIVEN** the edition of 16 December with an event unfolded, at 23:59 on that day
- **WHEN** one minute passes, then « J'ai terminé » is pressed
- **THEN** « L'édition d'hier » was shown with the event still unfolded, then « Édition d'hier lue », and the edition of 16 December is the one recorded

#### Scenario: From five o'clock the new edition is awaited
- **GIVEN** a copy that holds the edition of 15 December, not read, and not the one of 16 December
- **WHEN** Aujourd'hui is shown at 04:59, then at 05:00, then at 06:15
- **THEN** it shows « L'édition d'hier », then « Prochaine édition vers 6 h 15. », then « L'édition de ce matin n'est pas encore arrivée. », with « Matins précédents » each time

#### Scenario: An unreachable server does not say there is no edition
- **GIVEN** a copy that holds the edition of 14 December, last refreshed on that day, and a server that does not answer
- **WHEN** Aujourd'hui is shown on 16 December at 15:00
- **THEN** « L'édition de ce matin n'est pas encore arrivée. » is visible, and the sync line starts with « Hors ligne »

#### Scenario: A day without edition says so after noon
- **GIVEN** a copy that holds the edition of 15 December, and a server that lists no other
- **WHEN** a sync ends at 11:50, then another at 12:10
- **THEN** « L'édition de ce matin n'est pas encore arrivée. » is shown, then « Pas d'édition aujourd'hui. »

#### Scenario: The day of the edition is the one of Paris
- **GIVEN** a phone set to Tokyo time, at 08:00 there on 17 December, and a copy that holds the edition of 16 December
- **WHEN** Aujourd'hui is shown
- **THEN** « L'édition d'hier » is shown

#### Scenario: Without any edition nothing is shown
- **GIVEN** a copy never refreshed for the editions, then one refreshed from a server that lists none
- **WHEN** Aujourd'hui is shown on each
- **THEN** nothing about an edition is visible

### Requirement: The previous mornings stay readable
The edition block SHALL end with a discreet line « Matins précédents », in every state, when the copy holds another edition of the last seven days. It SHALL open their list, the latest first, each with its date and its number of events, « Aucun événement » for an empty one, and each SHALL open its edition, shown as in Aujourd'hui, ending with « Fin de l'édition », without « J'ai terminé », whether it was read or not (RG-97, RG-124).

#### Scenario: A previous morning is read offline
- **GIVEN** a copy that holds the editions of 16, 15 and 13 December, the last one empty, and a server that does not answer
- **WHEN** « Matins précédents » is pressed, then « Mardi 15 décembre », and an event is unfolded
- **THEN** the list held « Mardi 15 décembre » and « Dimanche 13 décembre », the first with its number of events, the second with « Aucun événement », the sentences of the event are visible with their media, and « J'ai terminé » is not

#### Scenario: Without another morning there is no line
- **GIVEN** a copy that holds the edition of the day only
- **WHEN** Aujourd'hui is shown
- **THEN** « Matins précédents » is absent

#### Scenario: A morning that is gone says so
- **GIVEN** the edition of 10 December opened from the list
- **WHEN** a sync of 17 December no longer lists it, and a link opens the edition `hier`
- **THEN** each screen says « Cette édition n'est plus disponible. »

### Requirement: The edition is usable with VoiceOver and at any text size
The titles of the block and of its sections SHALL be headers. An event SHALL be one button whose label holds its whole title and all it shows, and which tells whether it is unfolded. The link of an article SHALL be a link whose label holds its media and its title. Every control SHALL be at least 44 points high. A title SHALL be cut after four lines only while its event is folded at a standard text size. Once the edition is finished, the focus of VoiceOver SHALL be on the line that says so; once the others of a section are shown, on the first of them (RG-122).

#### Scenario: An event is one button that tells its state
- **GIVEN** an important event of five media with a title of 300 characters
- **WHEN** it is shown, then pressed
- **THEN** it is one button, labelled with its whole title, « important » and « 5 médias », collapsed, then expanded

#### Scenario: A link says where it goes
- **GIVEN** an unfolded event with an article of « Octet » titled « Le marais gagne du terrain »
- **WHEN** its link is read by its role
- **THEN** it is a link labelled « Octet, Le marais gagne du terrain »

#### Scenario: A long title is whole where it is read
- **GIVEN** an event with a title of 300 characters
- **WHEN** it is shown folded at the standard text size, unfolded, then folded at an accessibility size
- **THEN** its title is limited to four lines, then not limited, then not limited

#### Scenario: Every control of the edition is tall enough
- **GIVEN** an edition with a surplus, an event unfolded and another morning
- **WHEN** Aujourd'hui is shown
- **THEN** the events, the links of the articles, « Voir les N autres », « J'ai terminé » and « Matins précédents » are at least 44 points high

#### Scenario: The end of the reading is told once
- **WHEN** « J'ai terminé » is pressed
- **THEN** the focus of VoiceOver is on « Édition du matin lue », and nothing is announced beside it
