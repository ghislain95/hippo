# news-choices-screen Specification

## Purpose
The page « Ta veille » of the app (RG-126, RG-127): its two sides, Thèmes and Sources, which show the same links; the topics as cards in their colour, whose weight is set on them by a finger, a touch or VoiceOver (RG-141); the pages of a topic and of a source; the sheets that follow or create a topic and add a source from the address of its site; what a failure and a silence look like; and what the page says and refuses without the server. The server's side is `news-choices`.

Every scenario runs in jest on the real routes of the app, with a fake server that holds the choices by its own rules.

## Requirements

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

### Requirement: A proposed topic is seen before it is followed
Pressing a proposed topic SHALL open its name, its words, which can be changed, and its sources, each with its pace and a tick, those not ticked by the catalogue or cut by the user not being ticked. « Suivre ce thème » SHALL follow it, close the sheet and say so, on the screen and to VoiceOver, for what was followed may be out of view; « Annuler » SHALL write nothing. Where words are written, the screen SHALL say that they go to the AI each morning (RG-121, RG-126).

#### Scenario: A topic is followed with the sources chosen
- **GIVEN** « Bourse et investissement », whose « Le Revenu » is not ticked
- **WHEN** it is opened, « AMF » is unticked and « Suivre ce thème » pressed
- **THEN** what is sent holds its words and its sources but these two, the sheet is closed, the topic is among those followed, and « Bourse et investissement suivi » is said

#### Scenario: The topic of investing says what it never does
- **WHEN** « Bourse et investissement » is opened
- **THEN** « Des faits et leurs sources, jamais un conseil. » and « Ces mots partent à l'IA chaque matin : n'y mets rien de personnel. » are visible

#### Scenario: Leaving with words changed asks first
- **GIVEN** the sheet of a topic with its words changed
- **WHEN** it is closed by « Annuler » or by pulling it down
- **THEN** it asks before losing them, and nothing was sent

### Requirement: The user creates a topic and changes its words
« Créer un thème » SHALL ask for a name and words, then show the page of the topic, where its sources are added. The page of a topic SHALL show its words, which open the same form. A refusal SHALL keep what was written and say why (RG-126). A topic whose creation had no answer may have been created: the app SHALL say so.

#### Scenario: A topic is created, then given sources
- **WHEN** « Vélo à Lille » is created with its words
- **THEN** its page is open, says that without a source of its own the AI looks for it in all the others, and offers « Ajouter une source »

#### Scenario: A name already taken is said under the name
- **GIVEN** a server that answers `name-taken`
- **WHEN** the form is sent
- **THEN** « Un autre thème porte déjà ce nom. » is under the name, and the words are still there

### Requirement: The page of a topic ties and unties its sources
It SHALL list the sources of the topic and those the catalogue proposes for it, each with its pace, how many articles it brought in 30 days and a switch. The switch SHALL tie or untie that source for this topic, and a source untied SHALL stay in place, off, until the screen is left. When no other topic uses it, its row SHALL say that it is no longer read. A switch SHALL move no other row. « Ne plus suivre ce thème » SHALL say what is forgotten and ask first (RG-126, RG-127).

#### Scenario: A source untied stays in view
- **GIVEN** a topic of two sources, the first used by it alone, with « 2 retenus en 30 jours »
- **WHEN** the switch of the first is turned off
- **THEN** it is untied on the server, its row is still there, off, with « Plus lue : aucun thème ne l'utilise », and the second is unchanged

#### Scenario: A source proposed is added by its switch
- **GIVEN** a topic of the catalogue with a source the user does not have
- **WHEN** its switch is turned on
- **THEN** that source of the catalogue is added to this topic

#### Scenario: A topic is stopped after a confirmation
- **WHEN** « Ne plus suivre ce thème » is pressed, refused, then pressed and confirmed
- **THEN** nothing was sent the first time, and the second time the page « Ta veille » is shown, the topic among those proposed

### Requirement: The page of a source ties it to topics and cuts it
It SHALL show « Lire cette source », which cuts it everywhere, the topics with a tick for each that uses it, its articles retained in 30 days, its last article and its site. Without any topic it SHALL say that it is no longer read. Cutting a source or turning it on SHALL move nothing above what is told of it. A general source SHALL show no topic (RG-127).

#### Scenario: A source is tied from its own page
- **GIVEN** a source tied to one topic of two
- **WHEN** the second is ticked, then the page of that topic is opened
- **THEN** the source is there, on

#### Scenario: A source is cut everywhere
- **GIVEN** a source of two topics
- **WHEN** « Lire cette source » is turned off
- **THEN** it is under « Coupées », and off in both topics, which say « Coupée »

#### Scenario: Cutting a source moves nothing on its page
- **GIVEN** the page of a source of a topic
- **WHEN** « Lire cette source » is turned off, then on
- **THEN** the texts of the page down to its topics are the same each time, and the page then says below them that it is read within 15 minutes

### Requirement: The sources of the general news are chosen too
« Actualité générale » SHALL list its sources by language, those of link-only apart with the reason, each with a switch that cuts it or turns it on again, then those the catalogue proposes, and « Ajouter une source » (RG-112, RG-127).

#### Scenario: The sources that refuse the AI are apart
- **GIVEN** general sources in French, in English, of no known language, and two link-only
- **WHEN** « Actualité générale » is opened, and one is turned off
- **THEN** the link-only ones are under « Titres et liens seulement » with the reason, the one of no language is listed too, and the one turned off is cut on the server

### Requirement: A source is added from the address of its site
« Ajouter une source » SHALL take an address, look for its feed and show its name, language, pace, three titles and whether the AI may read it, before « Ajouter ». Once added, the sheet SHALL close and say so, on the screen and to VoiceOver. A topic stopped meanwhile SHALL not be sent. An addition without answer may have been made: the app SHALL say so, and offer the source as one the user has once the choices tell it. Opened from a topic, that topic SHALL be ticked, and the other sources of the user SHALL be offered too. When it cannot be added, the sheet SHALL say why and what to do, and keep the address (RG-127).

#### Scenario: A source found is added
- **GIVEN** the sheet opened from « Infra et DevOps », and a site that has a feed
- **WHEN** « korben.info » is written, looked for, then « Ajouter » pressed
- **THEN** its name, « En français, 7 par jour », its three titles and « L'IA a le droit de lire ce site. » were visible before anything was added, it is in the topic, and « Korben ajoutée » is said

#### Scenario: A site that refuses the AI cannot serve a topic
- **GIVEN** a site that refuses the AI
- **WHEN** it is looked for from a topic, then from « Actualité générale »
- **THEN** the first says that its articles cannot be judged and offers no « Ajouter », the second offers it, « Titres et liens seulement »

#### Scenario: Each failure says what to do
- **GIVEN** a server that answers `no-feed`, `site-unreachable`, `address-not-public`, `invalid-url`, then nothing
- **WHEN** an address is looked for each time
- **THEN** each has its own sentence, the address is still there, and the first says that the address of a feed can be pasted

#### Scenario: A source already there is offered as it is
- **GIVEN** a source the user has, not used by the topic
- **WHEN** it is looked for from that topic
- **THEN** « Tu la suis déjà » is visible, and it can be tied to the topic without being added

#### Scenario: An addition without answer may have been made
- **GIVEN** a source being added, that the server adds without its answer coming
- **WHEN** the app gives up
- **THEN** it says that the source may have been added, then « Tu la suis déjà », without « Ajouter »

#### Scenario: An address is not looked for twice
- **GIVEN** a search that has not been answered
- **WHEN** « Chercher » is pressed again, then the sheet closed
- **THEN** one request was sent, and it is cancelled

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

### Requirement: The choices are changed online only
Nothing of the page SHALL be kept on the iPhone between two launches, nor any change queued. Offline, the last choices of the session SHALL stay readable with their age, every gesture off; without any, the page SHALL say so and offer to try again. One change SHALL be sent at a time: a gesture made meanwhile SHALL do nothing and say at once that it is to be made again, before any confirmation. A change refused or not answered SHALL be undone on the screen and said. When the app comes back from the background, choices read more than an hour ago SHALL be read again, unless a change waits or a sheet is open (RG-102, RG-127).

#### Scenario: Offline, the page is read and not changed
- **GIVEN** the choices read, then a server that does not answer
- **WHEN** the page is opened again and a switch pressed
- **THEN** the choices are visible with their age and « Hors ligne », and nothing is sent

#### Scenario: Offline since the launch, the page says so
- **WHEN** the page is opened without any answer, then « Réessayer » pressed once the server is back
- **THEN** it said that the watch is set when the NAS answers, then shows the choices

#### Scenario: A change without answer is undone
- **GIVEN** a switch on
- **WHEN** it is turned off and the server does not answer
- **THEN** it is on again, the failure is said, and nothing is sent later

#### Scenario: A NAS not up to date says so
- **GIVEN** a server that does not know the routes of the choices
- **WHEN** the page is opened
- **THEN** « Cette page arrive avec la prochaine mise à jour du NAS. » is visible

#### Scenario: Two changes are not sent together
- **GIVEN** a change that has not been answered
- **WHEN** another switch is pressed
- **THEN** one request was sent, the second switch is back in its place, and the screen says at once « Un changement était déjà en cours. Refais ce geste. »

#### Scenario: Choices of more than an hour are read again
- **GIVEN** the page of a topic, its choices read 59 minutes ago
- **WHEN** the app comes back from the background, then again two minutes later
- **THEN** nothing is read the first time, and the choices are read once the second time

### Requirement: The page is usable with VoiceOver and at any text size
Group titles SHALL be headers; the sides a list of tabs; each switch and each tick SHALL be named after its source or topic and tell its state; every control SHALL be at least 44 points high. A state SHALL never be told by a colour alone (RG-126, RG-127).

#### Scenario: A source is read with its state
- **GIVEN** a failing source in English of one topic
- **WHEN** its row is read by its role
- **THEN** it is a button whose label holds its name, « en anglais », its topic and « ne répond plus depuis 3 jours »

#### Scenario: Every control of the page is tall enough
- **WHEN** each screen and sheet of the page is shown at the largest text size
- **THEN** every switch, tick, row and button is at least 44 points high, and no name is cut

### Requirement: The page logs nothing
No screen of the page SHALL write a log (RG-92).

#### Scenario: The page logs no address nor name
- **WHEN** a topic is created, an address looked for and refused, and a change fails
- **THEN** nothing was written to the console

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
