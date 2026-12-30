# edition-screen Specification

## Purpose
The morning edition as the app shows it (RG-114 to RG-125): in Aujourd'hui, a list of lines, one per event, with its media, each opening its card, until « J'ai terminé »; what the screen says when the edition is missing, empty or made without the AI; the tiles under it, which lead to the followed events, the previous mornings and « Ta veille »; the previous mornings; and how a news item is kept from its event, or its keeping undone (RG-125).

## Requirements

### Requirement: The edition is scanned by its titles and has an end
Aujourd'hui SHALL show the edition shown (below): its title, then « N événements · M min · K non lues », N its events, next steps and dismissed ones included, K the unread, then « Tu suis » when it has one (below), « Actualités », « Ta veille », each with one line per event, laid on the page and separated by a hairline, in the order of the edition, then « C'est tout pour ce matin » and « Prochaine édition vers 6 h 15. ». A line SHALL show its overline, its title on three lines at most, the initials of three of its media and how many media tell it, or the name of the only one, « Gardée » and « Suivie », and a chevron; no sentence. The first event shown of « Actualités » SHALL lead: at the standard text sizes, a band of its own ink pattern above its title, and a larger title; the band SHALL be hidden from VoiceOver and ask nothing of the network (RG-97, RG-114, RG-122, RG-129).

#### Scenario: An edition is shown by its titles
- **GIVEN** an edition of 6 minutes with two general events, of three media and of one media named « Octet », and a tech event, none read
- **WHEN** Aujourd'hui is shown, the server not answering
- **THEN** « 3 événements · 6 min · 3 non lues », both sections, the three titles in order, « 3 médias », « Octet » and the end are visible, and no sentence is

#### Scenario: Two articles of one media count for one
- **GIVEN** an event of two articles of « Octet » and one of « La Dune »
- **WHEN** Aujourd'hui is shown
- **THEN** the line shows « 2 médias » and two initials

#### Scenario: The next steps come first and are counted
- **GIVEN** an edition with two general events, one tech event and one next step
- **WHEN** Aujourd'hui is shown
- **THEN** « 4 événements » is visible, and « Tu suis » with the next step comes before « Actualités »

#### Scenario: The unread are counted
- **GIVEN** an edition of nine events, two read and one dismissed
- **WHEN** Aujourd'hui is shown
- **THEN** « 9 événements · 5 min · 6 non lues » is visible

#### Scenario: The first event of Actualités leads
- **GIVEN** an edition with three general events and two tech events
- **WHEN** Aujourd'hui is shown, then the first general event is dismissed
- **THEN** only the first general event had a band and a larger title, then only the second has, and no image was asked

#### Scenario: The leading event has no band at the largest texts
- **GIVEN** an edition with two general events
- **WHEN** Aujourd'hui is shown at an accessibility text size
- **THEN** neither has a band, and both titles are whole

#### Scenario: A previous morning is laid out the same
- **GIVEN** the edition of 15 December, with two general events
- **WHEN** it is opened from « Matins précédents »
- **THEN** its first general event leads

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
Beyond 6 general events and 4 tech events not dismissed, the others SHALL be folded under « Voir les N autres », which shows them at the end of their section. One event alone SHALL never be folded so. A section SHALL show its others too once the card of one of them has come to rest in front (`story-screen`) (RG-122, RG-133).

#### Scenario: A busy day folds its surplus
- **GIVEN** an edition of 9 general events and 8 tech events
- **WHEN** Aujourd'hui is shown, then « Voir les 3 autres » is touched
- **THEN** 6 general and 4 tech events were shown, with « Voir les 3 autres » and « Voir les 4 autres », then the 9 general ones and still 4 tech ones, and the focus of VoiceOver is on the seventh

#### Scenario: One event more is shown
- **GIVEN** an edition of 7 general events
- **WHEN** Aujourd'hui is shown
- **THEN** the 7 are visible, without « Voir »

#### Scenario: A dismissed event leaves room
- **GIVEN** an edition of 8 general events, two of them dismissed
- **WHEN** Aujourd'hui is shown
- **THEN** the 6 others are visible, without « Voir », and « 2 écartées · Revoir » under them

#### Scenario: A folded event read in its card is shown by the list
- **GIVEN** an edition of 9 general events, 3 of them under « Voir les 3 autres »
- **WHEN** the sixth is touched, the next card brought in front, then the screen closed
- **THEN** the 9 general events are visible, without « Voir », the seventh without its dot

### Requirement: What is missing is said without filling
An empty section SHALL say « Rien de marquant. » or « Rien d'utile à tes thèmes. »; a section whose events have no sentence at all, « Les titres seuls, sans texte rédigé. ». An edition without any event SHALL say « Un jour calme : rien à raconter. », or « Les sources n'ont pas pu être lues. » when they could not, without section, end nor « J'ai terminé » (RG-114, RG-116, RG-122).

#### Scenario: A poor day is short and says so
- **GIVEN** an edition of one general event and no tech event
- **WHEN** Aujourd'hui is shown
- **THEN** « 1 événement · 1 min · 1 non lue » is visible, and « Ta veille » says « Rien d'utile à tes thèmes. »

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

### Requirement: « J'ai terminé » alone makes the edition read
An edition to read SHALL end with « J'ai terminé », in its list and on the last of its cards (`story-screen`). Touching it SHALL make its unread events read, fold the edition into one line, « Édition du matin lue », bring the screen back to its top and record it (`offline-writes`). Nothing else SHALL make an edition read: neither the scroll, nor reaching the last card, nor opening or marking every event. An edition read SHALL be one line wherever it was read; touching that line SHALL show it again in place, without « J'ai terminé », and fold it again (RG-97, RG-123).

#### Scenario: The readings move up once the edition is finished
- **GIVEN** an edition to read, an item to read, and a server that does not answer
- **WHEN** « J'ai terminé » is touched
- **THEN** « Édition du matin lue » is visible, no event is, « À lire » comes next, and the screen is back at its top

#### Scenario: Reaching the end does not make the edition read
- **GIVEN** an edition to read
- **WHEN** every event is opened, the last card reached and the list scrolled to its end, then left and shown again
- **THEN** every event is read, the edition is still to read, and nothing was sent about the edition

#### Scenario: Finishing reads the unread events
- **GIVEN** an edition of three unread events, without network
- **WHEN** « J'ai terminé » is touched, then its line
- **THEN** the three lines have no dot

#### Scenario: An edition read on the other iPhone is one line
- **GIVEN** an edition shown to read
- **WHEN** a sync gives it as read
- **THEN** « Édition du matin lue » is visible, no event is, and the screen is back at its top without animation

#### Scenario: An edition read can be opened again
- **GIVEN** an edition read
- **WHEN** its line is touched, then touched again
- **THEN** its titles were visible without « J'ai terminé », then are not, and nothing was sent

### Requirement: Another edition brings the screen back to its top
When the edition shown gives way to the one of another day or to none, is made again, or becomes read on another iPhone, the screen SHALL go back to its top, without animation. It SHALL stay where it is while the edition shown is the same, at midnight included, and when an edition arrives where there was none (RG-122, RG-123).

#### Scenario: An edition made again starts folded, at the top
- **GIVEN** the edition of the day, with « Voir les 3 autres » touched and the screen scrolled to « Ta veille »
- **WHEN** a sync brings the one made again for the same day
- **THEN** its surplus is folded again under « Voir les 3 autres », and the screen is back at its top without animation

#### Scenario: The edition of the next day takes the place of the one shown
- **GIVEN** a copy that holds the edition of 15 December, shown at 06:00 on 16 December
- **WHEN** a sync at 06:20 brings the one of 16 December
- **THEN** the edition of 16 December is shown, and the screen is back at its top without animation

#### Scenario: The same edition leaves the screen where it is
- **GIVEN** a copy that holds the edition of 15 December only, shown on 15 December at 23:59
- **WHEN** a minute passes, then a sync brings an item
- **THEN** the edition of 15 December is still shown, and the screen was never moved

### Requirement: An edition that cannot be read does not break the screens
An edition of the copy that is not one SHALL be « Cette édition n'est plus disponible. », in Aujourd'hui and on its own screen, the rest of Aujourd'hui unchanged (RG-122, RG-124).

#### Scenario: A malformed edition of the copy is not available
- **GIVEN** a copy whose edition of the day holds an event that is `null`, and an item to read
- **WHEN** Aujourd'hui is shown, then the screen of that edition
- **THEN** both say « Cette édition n'est plus disponible. », and « À lire » is shown in Aujourd'hui

### Requirement: The screen says what it knows of the edition of the day
From midnight until the edition of the day is in the copy, at most until the end of the day, in Paris, Aujourd'hui SHALL show the edition of the day before, under « L'édition d'hier » or « Édition d'hier lue », ending with « Fin de l'édition ». From 5:00, a line above it SHALL say « L'édition de ce matin arrive vers 6 h 15. En attendant, celle d'hier. » until 6:15, « L'édition de ce matin n'est pas encore arrivée. » then, and « Pas d'édition aujourd'hui. » once the server answered after noon that there is none. Without yesterday's edition, that line SHALL be shown alone. Before the editions were ever received, and when the copy holds none of the last seven days, it SHALL show nothing of the editions (RG-100, RG-114, RG-122).

#### Scenario: Midnight does not take the edition away
- **GIVEN** the edition of 16 December, at 23:59 on that day
- **WHEN** one minute passes, then « J'ai terminé » is touched
- **THEN** « L'édition d'hier » was shown, then « Édition d'hier lue », and the edition of 16 December is the one recorded

#### Scenario: From five o'clock the new edition is awaited
- **GIVEN** a copy that holds the edition of 15 December, not read, and not the one of 16 December
- **WHEN** Aujourd'hui is shown on 16 December at 04:59, then at 05:00, then at 06:15
- **THEN** « L'édition d'hier » is shown each time, alone at 04:59, under « L'édition de ce matin arrive vers 6 h 15. En attendant, celle d'hier. » at 05:00, under « L'édition de ce matin n'est pas encore arrivée. » at 06:15

#### Scenario: An unreachable server does not say there is no edition
- **GIVEN** a copy that holds the edition of 14 December, last refreshed on that day, and a server that does not answer
- **WHEN** Aujourd'hui is shown on 16 December at 15:00
- **THEN** « L'édition de ce matin n'est pas encore arrivée. » is visible alone, with « Matins précédents », and the sync line starts with « Hors ligne »

#### Scenario: A day without edition says so after noon
- **GIVEN** a copy that holds the edition of 15 December, and a server that lists no other
- **WHEN** a sync ends on 16 December at 11:50, then another at 12:10
- **THEN** « L'édition de ce matin n'est pas encore arrivée. » is shown above « L'édition d'hier », then « Pas d'édition aujourd'hui. » above it

#### Scenario: Yesterday's edition leaves at the end of the day
- **GIVEN** a copy that holds the edition of 15 December only
- **WHEN** Aujourd'hui is shown on 17 December at 00:01
- **THEN** no edition is shown, and « Matins précédents » lists 15 December

#### Scenario: The day of the edition is the one of Paris
- **GIVEN** a phone set to Tokyo time, at 08:00 there on 17 December, and a copy that holds the edition of 16 December
- **WHEN** Aujourd'hui is shown
- **THEN** « L'édition d'hier » is shown, without a line above it

#### Scenario: Without any edition nothing is shown
- **GIVEN** a copy never refreshed for the editions, then one refreshed from a server that lists none
- **WHEN** Aujourd'hui is shown on each
- **THEN** nothing about an edition is visible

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

### Requirement: An event says that it is in the library
A line one of whose pages is an item of the copy, compared by their normalised URL, SHALL say « Gardée » in green with a bookmark when the item was kept from an edition, « Déjà dans ta bibliothèque » otherwise, on every iPhone; of several, the one kept from an edition first. Once the item is deleted, it SHALL say neither (RG-04, RG-05, RG-79, RG-125).

#### Scenario: A kept news item is told on the other iPhone
- **GIVEN** an edition shown
- **WHEN** a sync brings the item of one of its articles, with the source `rss` and a fiche
- **THEN** its line shows « Gardée »

#### Scenario: A page captured before is already there
- **GIVEN** an item of `https://octet.example.com/a?utm_source=x`, with the source `share`, and an event of the article `https://octet.example.com/a`
- **WHEN** Aujourd'hui is shown
- **THEN** its line shows « Déjà dans ta bibliothèque »

#### Scenario: A deleted item can be kept again
- **GIVEN** a line that shows « Gardée »
- **WHEN** a sync brings the deletion of the item
- **THEN** the line shows neither « Gardée » nor « Déjà dans ta bibliothèque », and its screen offers « Garder »

### Requirement: The edition leads to the page of the watch
The edition block SHALL end with a tile « Régler ta veille », in every state in which it shows something, which opens the page « Ta veille » in the same tab (RG-122, RG-126).

#### Scenario: The line under the edition opens the page
- **GIVEN** an edition to read, then the same one read
- **WHEN** « Régler ta veille » is pressed on each
- **THEN** the page « Ta veille » is open, and going back shows Aujourd'hui

### Requirement: « Tu suis » holds the next steps and says what stayed quiet
« Tu suis » SHALL be shown when the edition has a next step, or when `followed_quiet` is not 0: its next steps as lines, each with the overline « Du nouveau depuis hier », or since the day of its previous step, then one line: « Rien de nouveau sur les N autres nouvelles que tu suis. », « sur l'autre nouvelle », or, without a next step, « sur les N nouvelles » or « sur la nouvelle »; and when `followed_quiet` is null, « L'IA n'a pas pu chercher la suite des nouvelles que tu suis. », « des autres nouvelles » beside a next step. An edition without `followed_quiet` SHALL show no such line. The next steps SHALL take no place of « Actualités » nor of « Ta veille », nor count in their « Voir les N autres » (RG-115, RG-116, RG-118, RG-129).

#### Scenario: A next step and two quiet follows
- **GIVEN** an edition with one next step whose previous step is of the day before, and `followed_quiet` 2
- **WHEN** Aujourd'hui is shown
- **THEN** « Tu suis » shows the line of the next step with « Du nouveau depuis hier », then « Rien de nouveau sur les 2 autres nouvelles que tu suis. »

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

### Requirement: The line under the edition opens the followed events
The edition block SHALL show a tile « Nouvelles suivies » with the number of active follows, before « Matins précédents », in every state in which it shows something, when the copy holds a follow, active or stopped. It SHALL open the list of the followed events in the same tab (RG-122, RG-128).

#### Scenario: The line counts the active follows
- **GIVEN** a copy with three active follows and one stopped, and an edition read
- **WHEN** « Nouvelles suivies », which shows 3 and is read « Nouvelles suivies · 3 », is pressed
- **THEN** the list of the followed events is open, and going back shows Aujourd'hui

#### Scenario: Without any follow there is no line
- **GIVEN** a copy without follows
- **WHEN** Aujourd'hui is shown
- **THEN** « Nouvelles suivies » is absent

### Requirement: A line tells whether its event is read
An unread event SHALL have a vermilion dot and its title in the colour of the text; a read one, no dot and a grey title, at the same place in the list, both in the title font. The state SHALL be the one the copy holds, with the marks still in the queue (RG-123).

#### Scenario: A read event keeps its place
- **GIVEN** an edition of three unread general events
- **WHEN** the second is marked read
- **THEN** the three lines are in the same order, the second without dot and with a grey title, the two others with their dot

#### Scenario: An event read on the other iPhone is read here
- **GIVEN** an edition shown with an unread event
- **WHEN** a refresh gives that event as read
- **THEN** its line has no dot, and the screen did not move

### Requirement: A dismissed event leaves the list and can be put back
A dismissed event SHALL leave the list of its section, on every iPhone. While its section holds some, a line at its bottom SHALL say « 1 écartée · Revoir » or « N écartées · Revoir »; « Revoir » SHALL show them, each with its title and « Remettre », which puts it back at its place, still read. A section whose events are all dismissed SHALL show that line only (RG-123, RG-133).

#### Scenario: A dismissed event is counted at the bottom of its section
- **GIVEN** an edition of four general events
- **WHEN** the second and the third are dismissed
- **THEN** « Actualités » shows two lines and « 2 écartées · Revoir »

#### Scenario: A dismissed event is put back
- **GIVEN** a section with one dismissed event
- **WHEN** « Revoir » is touched, then « Remettre »
- **THEN** the event is back at its place, read, and the line « 1 écartée · Revoir » is gone

#### Scenario: A dismissal on the other iPhone is shown here
- **GIVEN** an edition shown with five general events
- **WHEN** a refresh gives the first as dismissed
- **THEN** « Actualités » shows four lines and « 1 écartée · Revoir »

#### Scenario: A section all dismissed keeps its line
- **GIVEN** a tech watch of one event
- **WHEN** it is dismissed
- **THEN** « Ta veille » shows « 1 écartée · Revoir » and not « Rien d'utile à tes thèmes. »

### Requirement: The list of the edition is usable with VoiceOver and at any text size
The titles of the block and of its sections SHALL be headers. A line SHALL be one button whose label holds its whole title and all it shows, « non lue » when unread, and whose hint says it opens the event. Every control SHALL be at least 44 points high. A title SHALL be cut after three lines only at a standard text size. Once the edition is finished, the focus of VoiceOver SHALL be on the line that says so; once the others of a section are shown, on the first of them; once an event is dismissed, on the line that took its place (RG-122, RG-133).

#### Scenario: A line is one button that tells its state
- **GIVEN** an unread important event of five media, kept, with a title of 300 characters
- **WHEN** it is read by its role
- **THEN** it is one button, labelled with its whole title, « important », « 5 médias », « gardée » and « non lue »

#### Scenario: A long title is whole at an accessibility size
- **GIVEN** an event with a title of 300 characters
- **WHEN** it is shown at the standard text size, then at an accessibility size
- **THEN** its title is limited to three lines, then not limited

#### Scenario: Every control of the edition is tall enough
- **GIVEN** an edition with a surplus, a dismissed event and another morning
- **WHEN** Aujourd'hui is shown
- **THEN** the lines, « Voir les N autres », « Revoir », « J'ai terminé » and « Matins précédents » are at least 44 points high

#### Scenario: The end of the reading is told once
- **WHEN** « J'ai terminé » is touched
- **THEN** the focus of VoiceOver is on « Édition du matin lue », and nothing is announced beside it

### Requirement: A section shows what the AI set aside as close to a dismissal
A section with close events SHALL end, under the line of its dismissed events, with « 1 proche de ce que tu as écarté · Voir » or « N proches de ce que tu as écarté · Voir ». « Voir » SHALL show each, with its articles, media and titles, each opening its link, and « Ressemble à : <titre> », the event it resembles, unless the server answered it without any; no swipe, menu nor screen of the event. They SHALL count in neither the events, the minutes nor the unread of the edition (RG-122, RG-140).

#### Scenario: The close events of a section are behind one line
- **GIVEN** an edition whose tech watch holds three events and two close events
- **WHEN** Aujourd'hui is shown, then « Voir » is touched
- **THEN** « Ta veille » shows three lines and « 2 proches de ce que tu as écarté · Voir », then the two close events with their articles and « Ressemble à : » followed by the title of their dismissed event

#### Scenario: A close event has no action but its links
- **GIVEN** the close events of a section shown
- **WHEN** a close event is swiped, pressed long, and one of its articles touched
- **THEN** the swipe and the long press do nothing, and the article opens its link

#### Scenario: A section without close events has no such line
- **GIVEN** an edition without close events
- **WHEN** Aujourd'hui is shown
- **THEN** no « proche de ce que tu as écarté » is visible

#### Scenario: Close events change no count
- **GIVEN** an edition of five events and two close events
- **WHEN** Aujourd'hui is shown
- **THEN** the summary says « 5 événements »

#### Scenario: An empty section keeps its close line
- **GIVEN** an edition whose tech watch holds no event and one close event
- **WHEN** Aujourd'hui is shown
- **THEN** « Ta veille » says « Rien d'utile à tes thèmes. » and « 1 proche de ce que tu as écarté · Voir »

#### Scenario: An edition without events still shows its close events
- **GIVEN** an edition without any event, with one close event of the general news
- **WHEN** Aujourd'hui is shown
- **THEN** « Un jour calme : rien à raconter. » is shown, then « Actualités », « Rien de marquant. » and « 1 proche de ce que tu as écarté · Voir », then « Ta veille » and « Rien d'utile à tes thèmes. », without « J'ai terminé »

### Requirement: A dismissal is put back from its close event while its edition is on the iPhone
Under a close event, « Remettre » SHALL put back the dismissed event it resembles, through the queue, offline too, when the edition of that event is in the copy and the event still dismissed; it SHALL say « Remis » once put back, and be absent when that edition is not in the copy (RG-102, RG-124, RG-133, RG-140).

#### Scenario: A dismissal is put back from a close event
- **GIVEN** a close event of 17 December 2026 that resembles a dismissed event of 16 December, held in the copy
- **WHEN** « Remettre » is touched under the close event
- **THEN** a mark `{"dismissed":false}` is queued for the event of 16 December, « Remis » is shown, and the close event stays where it is

#### Scenario: A dismissal whose edition is gone is not offered
- **GIVEN** a close event that resembles an event of an edition no longer in the copy
- **WHEN** its section's close events are shown
- **THEN** « Ressemble à : » and the title are shown, without « Remettre »

#### Scenario: A close event without its dismissed event shows no resemblance
- **GIVEN** a close event answered with `dismissed` null
- **WHEN** its section's close events are shown
- **THEN** its articles are shown, without « Ressemble à » nor « Remettre »

### Requirement: Hippo proposes less room under Ta veille
Under the tech watch of the latest edition of Aujourd'hui, a line SHALL propose the first topic of the proposals the copy holds: « Moins de place pour « <thème> » ? », then « Tu as écarté N de ses événements ces 7 jours. », with « Moins » and « Non merci ». Each SHALL be sent at once, online only; once answered, the line SHALL leave, and a failure SHALL say « Réglage non enregistré : serveur injoignable. Réessaie avec le réseau. » and keep it (RG-141).

#### Scenario: A topic is given less room from the edition
- **GIVEN** a copy whose proposals hold « Java et JVM » with 3 dismissed events
- **WHEN** Aujourd'hui is shown, and « Moins » is touched
- **THEN** the line said « Moins de place pour « Java et JVM » ? » and « Tu as écarté 3 de ses événements ces 7 jours. », `{"weight":"less"}` was sent for that topic, and the line is gone once the server answered

#### Scenario: A proposal is declined from the edition
- **GIVEN** a copy whose proposals hold « Java et JVM »
- **WHEN** « Non merci » is touched
- **THEN** `{"decline_less":true}` was sent for that topic, and the line is gone once the server answered

#### Scenario: A proposal without network stays
- **GIVEN** a copy whose proposals hold a topic, and a server that does not answer
- **WHEN** « Moins » is touched
- **THEN** « Réglage non enregistré : serveur injoignable. Réessaie avec le réseau. » is shown, the line is still there, and nothing is queued

#### Scenario: A previous morning shows no proposal
- **GIVEN** a copy whose proposals hold a topic
- **WHEN** the edition of two days before is opened
- **THEN** no proposal is shown

#### Scenario: Two proposals show one line at a time
- **GIVEN** a copy whose proposals hold two topics
- **WHEN** « Non merci » is touched for the first
- **THEN** the line names the second once the server answered

#### Scenario: The proposal is usable with VoiceOver
- **GIVEN** a proposal shown
- **WHEN** VoiceOver reaches it
- **THEN** its sentence is read whole, then « Moins » and « Non merci » as two buttons

### Requirement: The list follows the card in front
While its cards are open, the list of an edition SHALL be brought, without animation, to the line of the event whose card came to rest in front: in the middle of the screen, or as near as the page allows; to its end for the last card; and, for the event touched, to where its line stood under the finger. What waits for a scroll to enter SHALL first be at its place. It SHALL be so in Aujourd'hui and for a previous morning, however the cards were opened. An event that has no line, dismissed, moves nothing. A list that has gone meanwhile, its edition read, made again or replaced, MUST NOT be moved by them (RG-122, RG-124).

#### Scenario: The list is at the line of the event read last
- **GIVEN** an edition of nine events in Aujourd'hui, then in a previous morning, its first line touched
- **WHEN** four swipes to the left are made
- **THEN** the list was brought each time to the line in front, without animation, and closing the cards moves nothing

#### Scenario: The line touched is where it was left
- **GIVEN** the first line of « Ta veille » touched near the bottom of the screen, below « Voir les 3 autres »
- **WHEN** the card before is brought in front, which shows these others in the list, then the one touched again
- **THEN** the line touched is at the height on the screen it had at the touch

#### Scenario: The list is at its end after the last card
- **GIVEN** the last event of an edition, opened from its line
- **WHEN** the last card is brought in front, then the screen closed
- **THEN** « C'est tout pour ce matin » is in the middle of the screen

#### Scenario: A list folded meanwhile is not moved
- **GIVEN** the cards of an edition to read
- **WHEN** a sync gives the edition as read, then a swipe is made
- **THEN** under them Aujourd'hui stays at its top, with « Édition du matin lue »

### Requirement: The sea rises at the end of the edition
The end of an edition, in its list, SHALL be written over a sea that rises as the page is scrolled to it, stops with the finger and goes back the same way; it moves by nothing else, and shows no mascot. What is written on it, « J'ai terminé » included, SHALL keep a contrast of 4.5:1. With reduced motion the sea SHALL be at its place from the first drawing. It SHALL be hidden from VoiceOver (RG-122, RG-124, ADR-0051).

#### Scenario: The sea rises with the scroll
- **GIVEN** an edition in Aujourd'hui, then in a previous morning
- **WHEN** the page is scrolled until its end comes into view, then to its end, then back
- **THEN** the sea is low, at its place, then low again, and nothing of it moves while the page is still

#### Scenario: With reduced motion the sea is at its place
- **GIVEN** iOS set to reduce motion
- **WHEN** the page is scrolled to the end of the edition
- **THEN** the sea was at its place all along

#### Scenario: What is written on the sea is readable
- **WHEN** the end of an edition is shown in the light theme, then in the dark one
- **THEN** its texts and the label of « J'ai terminé » have 4.5:1 at least on what is under them, and no mascot is there

### Requirement: The ways out of the edition are tiles
Under the edition, « Nouvelles suivies », « Matins précédents » and « Régler ta veille » SHALL be tiles side by side, in this order, of the same height, each only when its own rule shows it: two or one take the whole width. Each SHALL be one button with its icon and its name, whole: at the text sizes where a name does not hold in its tile, they SHALL be one under the other (RG-122, RG-124, RG-126, RG-128).

#### Scenario: Three tiles are side by side
- **GIVEN** a copy with three active follows and another morning, and an edition shown
- **WHEN** Aujourd'hui is shown
- **THEN** « Nouvelles suivies », with 3, « Matins précédents » and « Régler ta veille » are on one line in this order, of the same width and height, 44 points high at least

#### Scenario: A tile alone takes the whole width
- **GIVEN** a copy without follows nor another morning, and an edition shown
- **WHEN** Aujourd'hui is shown
- **THEN** « Régler ta veille » is the only tile, as wide as the edition

#### Scenario: The tiles are one under the other at the largest texts
- **WHEN** Aujourd'hui is shown at an accessibility text size
- **THEN** the tiles are one under the other, and no name is cut
