# edition-screen Specification

## Purpose
The morning edition as the app shows it (RG-114 to RG-125): in Aujourd'hui, by titles that unfold in place, with the media of each sentence, until « J'ai terminé »; what the screen says when the edition is missing, empty or made without the AI; the previous mornings; and how a news item is kept from its event, or its keeping undone (RG-125).

## Requirements

### Requirement: The edition is scanned by its titles and has an end
Aujourd'hui SHALL show the edition of the edition day: « L'édition du matin », the number of its events, next steps included, and its reading time, then « Tu suis » when it has one (below), « Actualités », « Ta veille », each with its events in the order of the edition, all folded, then « C'est tout pour ce matin » and « Prochaine édition vers 6 h 15. ». A folded event SHALL show its title and, under it, how many media tell it, or the name of the only one (RG-97, RG-114, RG-122, RG-129).

#### Scenario: An edition is shown by its titles
- **GIVEN** an edition of 6 minutes with two general events, of three media and of one media named « Octet », and a tech event
- **WHEN** Aujourd'hui is shown, the server not answering
- **THEN** « 3 événements · 6 min de lecture », both sections, the three titles in order, « 3 médias », « Octet » and the end are visible, and no sentence is

#### Scenario: Two articles of one media count for one
- **GIVEN** an event of two articles of « Octet » and one of « La Dune »
- **WHEN** Aujourd'hui is shown
- **THEN** the event shows « 2 médias »

#### Scenario: The next steps come first and are counted
- **GIVEN** an edition with two general events, one tech event and one next step
- **WHEN** Aujourd'hui is shown
- **THEN** « 4 événements » is visible, and « Tu suis » with the next step comes before « Actualités »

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
An empty section SHALL say « Rien de marquant. » or « Rien d'utile à tes thèmes. »; a section whose events have no sentence at all, « Les titres seuls, sans texte rédigé. ». An edition without any event SHALL say « Un jour calme : rien à raconter. », or « Les sources n'ont pas pu être lues. » when they could not, without section, end nor « J'ai terminé » (RG-114, RG-116, RG-122).

#### Scenario: A poor day is short and says so
- **GIVEN** an edition of one general event and no tech event
- **WHEN** Aujourd'hui is shown
- **THEN** « 1 événement · 1 min de lecture » is visible, and « Ta veille » says « Rien d'utile à tes thèmes. »

#### Scenario: An edition of titles says so
- **GIVEN** an edition whose general events have sentences, and whose tech events have none
- **WHEN** Aujourd'hui is shown
- **THEN** « Les titres seuls, sans texte rédigé. » is under « Ta veille » only

#### Scenario: An empty edition has nothing to finish
- **GIVEN** an edition without event, then one without event whose sources could not be read
- **WHEN** Aujourd'hui is shown on each
- **THEN** the first says « Un jour calme : rien à raconter. », the second « Les sources n'ont pas pu être lues. », and neither has « J'ai terminé »

#### Scenario: A past edition has the new name of the section
- **GIVEN** a copy that holds an edition received by an earlier version of the app
- **WHEN** it is opened from « Matins précédents », without network
- **THEN** its second section is « Ta veille », and « Veille tech » is nowhere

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

### Requirement: A news item is kept from its unfolded event
An unfolded event SHALL end with « Garder » and « <medium>, avec sa fiche la nuit prochaine. ». Pressing it SHALL capture the link of that article once, public, without a note, with the source `rss`, through the queue of the captures, with or without network; the event SHALL then show « Gardée » in place of the button. A folded event SHALL have no such button. It SHALL work for the previous mornings too (RG-06, RG-08, RG-97, RG-125).

#### Scenario: A news item is kept in one gesture
- **GIVEN** an event of one article of « Octet », unfolded, and a server that answers
- **WHEN** « Garder » is pressed
- **THEN** the server received one capture, of the link of that article, with the source `rss`, not private and without a note, and the event shows « Gardée » and « Octet · fiche la nuit prochaine »

#### Scenario: A news item is kept without network
- **GIVEN** the same event, and a server that does not answer
- **WHEN** « Garder » is pressed, the app closed and opened again, then the server answers
- **THEN** « Gardée » and « Sur cet iPhone. Partira au retour du réseau. » were shown before and after the closing, and the server received one capture

#### Scenario: A news item of a previous morning is kept
- **GIVEN** the edition of the day before, opened from « Matins précédents »
- **WHEN** one of its events is unfolded and « Garder » pressed
- **THEN** the event shows « Gardée »

#### Scenario: A folded event has no button to keep it
- **GIVEN** an edition all folded
- **WHEN** Aujourd'hui is shown
- **THEN** « Garder » is absent

### Requirement: The article kept is named before the gesture
The article proposed SHALL be, among those whose medium accepts the AI, the one that the most sentences of the event name; between equals, the first of the event. With several articles, « Autre média » SHALL list them all, those that refuse the AI said « sans fiche », and the one chosen there SHALL be the one named and kept (RG-125).

#### Scenario: The most cited article is proposed
- **GIVEN** an event whose articles are of « Le Cap », which refuses the AI, « Octet », named by one sentence, and « La Dune », named by two
- **WHEN** it is unfolded
- **THEN** « La Dune, avec sa fiche la nuit prochaine. » is shown

#### Scenario: Another medium is chosen
- **GIVEN** the same event
- **WHEN** « Autre média » is pressed, « Octet » chosen, then « Garder » pressed
- **THEN** the list held « Octet », « La Dune » and « Le Cap : sans fiche », and the link of « Octet » was captured

#### Scenario: One article offers no other medium
- **GIVEN** an event of one article
- **WHEN** it is unfolded
- **THEN** « Autre média » is absent

### Requirement: A medium that refuses the AI is kept as a link, said before
When the article proposed or chosen refuses the AI, the button SHALL be « Garder le lien », with « <medium>, sans fiche : son site refuse l'IA. »; once kept, the event SHALL say « <medium>, sans fiche » (RG-112, RG-125).

#### Scenario: An event told only by media that refuse the AI
- **GIVEN** an event without a sentence, of two articles of « Le Cap » and « La Vigie », both refusing the AI
- **WHEN** it is unfolded, then « Garder le lien » pressed
- **THEN** « Le Cap, sans fiche : son site refuse l'IA. » was shown, then « Gardée » and « Le Cap, sans fiche »

### Requirement: An event says that it is in the library
An event one of whose pages is an item of the copy, compared by their normalised URL, SHALL say « Gardée » when the item was kept from an edition, « Déjà dans ta bibliothèque » otherwise, folded too, on every iPhone; of several, the one kept from an edition first; unfolded it SHALL offer « Ouvrir », which opens the item. Once the item is deleted, it SHALL offer « Garder » again (RG-04, RG-05, RG-79, RG-125).

#### Scenario: A kept news item is told on the other iPhone
- **GIVEN** an edition shown folded
- **WHEN** a sync brings the item of one of its articles, with the source `rss` and a fiche
- **THEN** its event shows « Gardée » folded, and unfolded « Sa fiche est prête. » and « Ouvrir », which opens the fiche

#### Scenario: A page captured before is already there
- **GIVEN** an item of `https://octet.example.com/a?utm_source=x`, with the source `share`, and an event of the article `https://octet.example.com/a`
- **WHEN** the event is unfolded
- **THEN** « Déjà dans ta bibliothèque » and « Ouvrir » are shown, and neither « Garder » nor « Annuler »

#### Scenario: A deleted item can be kept again
- **GIVEN** an event whose item was kept
- **WHEN** a sync brings the deletion of the item
- **THEN** « Garder » is offered again

### Requirement: Keeping can be undone while nothing would be lost
« Annuler » SHALL be offered beside « Gardée », without confirmation, until the capture is being sent, then, with the network, while the item has no fiche, no capture note, no annotation, no type chosen by hand, no category, no tag and no pin, and is not in the batch of the night. It SHALL remove the capture that still waits, then delete the item at once if it is on the server, after asking the server what it has become. It SHALL NOT be offered for an item that was not kept from an edition. While another action waits for the server, it SHALL say so and ask nothing. A deletion that fails SHALL be said and change nothing (RG-79, RG-102, RG-125).

#### Scenario: Keeping is undone before it was sent
- **GIVEN** an event kept without network
- **WHEN** « Annuler » is pressed, then the server answers
- **THEN** « Garder » is offered again, and the server received no capture

#### Scenario: Keeping is undone after it was sent
- **GIVEN** an event whose item, kept from it, has no fiche
- **WHEN** « Annuler » is pressed
- **THEN** the server received one `DELETE` of that item, no confirmation was asked, « Garder » is offered again, and the item is no longer in the library

#### Scenario: An item with something to lose is not undone here
- **GIVEN** events whose items, kept from them, have a fiche, an annotation, a type corrected by hand, a category, a tag, a pin, a category waiting to be sent, and one in the batch of the night
- **WHEN** each is unfolded
- **THEN** « Ouvrir » is offered, and « Annuler » is not

#### Scenario: A capture whose answer was lost is undone whole
- **GIVEN** an event kept, the answer of its sending lost, and its item brought by a sync while the capture still waits
- **WHEN** « Annuler » is pressed
- **THEN** the capture has left the iPhone, the server received one `DELETE` of the item and no other capture, and « Garder » is offered again

#### Scenario: An annotation made on the other iPhone is not lost
- **GIVEN** an event whose item has received an annotation that this iPhone does not know
- **WHEN** « Annuler » is pressed
- **THEN** no `DELETE` is sent, « Tu as déjà travaillé sur cet élément : supprime-le depuis sa fiche. » is shown, and a sync follows

#### Scenario: Without network an item already sent is not undone
- **GIVEN** an event whose item is on the server, and a server that does not answer
- **WHEN** the sync has failed and the event is unfolded
- **THEN** « Annuler » is not offered; offered just before and pressed then, « Annulation impossible : serveur injoignable. Réessaie avec le réseau. » is shown, and the event still says « Gardée »

### Requirement: The media that accept the AI are marked
Beside its name, each medium whose article accepts the AI SHALL carry a mark, the same everywhere in the edition; the end of the edition SHALL say what it means: « Média qui accepte l'IA ». A medium that refuses SHALL have none. VoiceOver SHALL read « accepte l'IA » after the name. An edition answered by a server that does not tell it SHALL show neither mark, nor meaning, nor « Garder » (RG-112, RG-122).

#### Scenario: The mark tells the media that accept the AI
- **GIVEN** an unfolded event whose sentence names « Octet », which accepts the AI, and with « Aussi dans » « Le Cap », which refuses it
- **WHEN** it is read by the roles
- **THEN** the mark is beside « Octet » only, whose link is labelled « Octet, accepte l'IA, » then its title, the one of « Le Cap » has no such words, and « Média qui accepte l'IA » is at the end of the edition

#### Scenario: A server that does not tell it shows no mark
- **GIVEN** an edition whose articles say nothing of the AI
- **WHEN** an event is unfolded
- **THEN** no mark, « Média qui accepte l'IA » nor « Garder » is shown, and its sentences and media are

### Requirement: An unfolded event says who wrote its text
An unfolded event with sentences SHALL say « Texte rédigé par l'IA à partir des médias cités. »; one without, « Titres des médias, sans texte de l'IA. » (RG-116, RG-119, RG-122).

#### Scenario: A text of the AI says so, titles of the media too
- **GIVEN** an event with a sentence, and one without whose media accept the AI
- **WHEN** both are unfolded
- **THEN** the first says « Texte rédigé par l'IA à partir des médias cités. », the second « Titres des médias, sans texte de l'IA. »

### Requirement: Keeping is usable with VoiceOver and at any text size
« Garder », « Autre média », « Ouvrir » and « Annuler » SHALL be buttons at least 44 points high that name the event or its medium. « Gardée » SHALL be part of the label of the folded event. Once « Garder » is pressed, the focus of VoiceOver SHALL be on « Gardée »; once undone, on « Garder »; what a sync brings or removes afterwards SHALL NOT take it (RG-122, RG-125).

#### Scenario: The focus follows the gesture
- **GIVEN** an unfolded event
- **WHEN** « Garder » is pressed, then « Annuler »
- **THEN** the focus was on « Gardée », then is on « Garder », and the label of the event held « gardée », then no more

#### Scenario: Every control to keep is tall enough
- **GIVEN** an event to keep with several media, and one kept
- **WHEN** both are unfolded
- **THEN** « Garder », « Autre média », « Ouvrir » and « Annuler » are buttons at least 44 points high

### Requirement: The edition leads to the page of the watch
The edition block SHALL end with « Régler ta veille », in every state in which it shows something, which opens the page « Ta veille » in the same tab (RG-122, RG-126).

#### Scenario: The line under the edition opens the page
- **GIVEN** an edition to read, then the same one read
- **WHEN** « Régler ta veille » is pressed on each
- **THEN** the page « Ta veille » is open, and going back shows Aujourd'hui

### Requirement: « Tu suis » holds the next steps and says what stayed quiet
« Tu suis » SHALL be shown when the edition has a next step, or when `followed_quiet` is not 0: its next steps folded, each with « Du nouveau depuis hier », or since the day of its previous step, then one line: « Rien de nouveau sur les N autres nouvelles que tu suis. », « sur l'autre nouvelle », or, without a next step, « sur les N nouvelles » or « sur la nouvelle »; and when `followed_quiet` is null, « L'IA n'a pas pu chercher la suite des nouvelles que tu suis. », « des autres nouvelles » beside a next step. An edition without `followed_quiet` SHALL show no such line. The next steps SHALL take no place of « Actualités » nor of « Ta veille », nor count in their « Voir les N autres » (RG-115, RG-116, RG-118, RG-129).

#### Scenario: A next step and two quiet follows
- **GIVEN** an edition with one next step whose previous step is of the day before, and `followed_quiet` 2
- **WHEN** Aujourd'hui is shown
- **THEN** « Tu suis » shows the next step with « Du nouveau depuis hier », then « Rien de nouveau sur les 2 autres nouvelles que tu suis. »

#### Scenario: A quiet morning is one line
- **GIVEN** an edition without a next step, and `followed_quiet` 1
- **WHEN** Aujourd'hui is shown
- **THEN** « Tu suis » shows « Rien de nouveau sur la nouvelle que tu suis. » only

#### Scenario: A morning without the AI says it could not look
- **GIVEN** an edition made without the AI, with `followed_quiet` null
- **WHEN** Aujourd'hui is shown
- **THEN** « Tu suis » shows « L'IA n'a pas pu chercher la suite des nouvelles que tu suis. »

#### Scenario: Without follows there is no « Tu suis »
- **GIVEN** an edition with `followed_quiet` 0 and no next step, then one received from a server that does not tell it
- **WHEN** Aujourd'hui is shown on each
- **THEN** « Tu suis » is absent from both

#### Scenario: A next step does not fold the general news
- **GIVEN** an edition of 6 general events and 2 next steps sorted in the general news
- **WHEN** Aujourd'hui is shown
- **THEN** the 6 general events are visible, without « Voir »

### Requirement: An unfolded next step shows what the media disagree on and what came before
An unfolded next step SHALL show its facts with their media, then, when it has some, « Les médias ne disent pas la même chose » and its disagreements with their media, then the day of its previous step, « Hier » for the day before, and its title, as the edition gives them, then « Voir le fil », which opens its thread; then who wrote it, « Garder » and « Suivre » as any event. Without a previous step, that part SHALL be absent (RG-119, RG-122, RG-128, RG-129).

#### Scenario: A next step tells its disagreement and its previous step
- **GIVEN** a next step with two facts, of « La Dune » and « Octet », a disagreement of « La Dune » and « Le Marais », and a previous step of the day before titled « À Lorme, les dockers bloquent neuf terminaux »
- **WHEN** it is unfolded, then « Voir le fil » pressed, without network
- **THEN** the facts came first with their media, then « Les médias ne disent pas la même chose » and the disagreement with « La Dune » and « Le Marais », then « Hier » and that title, and the thread of its follow is open

#### Scenario: A next step without disagreement shows none
- **GIVEN** a next step whose sentences are all facts
- **WHEN** it is unfolded
- **THEN** « Les médias ne disent pas la même chose » is absent

### Requirement: The line under the edition opens the followed events
The edition block SHALL show « Nouvelles suivies · N », N the number of active follows, before « Matins précédents », in every state in which it shows something, when the copy holds a follow, active or stopped. It SHALL open the list of the followed events in the same tab (RG-122, RG-128).

#### Scenario: The line counts the active follows
- **GIVEN** a copy with three active follows and one stopped, and an edition read
- **WHEN** « Nouvelles suivies · 3 » is pressed
- **THEN** the list of the followed events is open, and going back shows Aujourd'hui

#### Scenario: Without any follow there is no line
- **GIVEN** a copy without follows
- **WHEN** Aujourd'hui is shown
- **THEN** « Nouvelles suivies » is absent
