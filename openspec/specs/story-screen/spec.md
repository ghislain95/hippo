# story-screen Specification

## Purpose
The screen of an event of an edition, pushed from its line: what it tells and who wrote it, the media of each sentence, its articles and what the AI did with each, « Garder », « Suivre », « Pas pour moi », and the way to the neighbouring events; opening it marks the event read (RG-122, RG-123, RG-125, RG-128, RG-129, RG-133).

## Requirements

### Requirement: Touching a line opens the screen of its event
Touching the line of an event SHALL push the screen of that event in the stack of the tab, with « Aujourd'hui » to go back, whatever the network; it SHALL work for the previous mornings too, going back to their edition. An event or an edition the copy no longer holds SHALL say « Cette édition n'est plus disponible. » (RG-122, RG-124).

#### Scenario: An event opens on its own screen
- **GIVEN** an edition of three events, and a server that does not answer
- **WHEN** the second line is touched, then « Aujourd'hui »
- **THEN** the screen of the second event was shown with its title, then Aujourd'hui at the same place in the list

#### Scenario: An event of an edition gone says so
- **GIVEN** the screen of an event of 10 December open
- **WHEN** a refresh of 17 December no longer lists that edition
- **THEN** the screen says « Cette édition n'est plus disponible. »

### Requirement: Opening the screen marks the event read
Arriving on the screen of an unread event, by its line or by « Précédente » or « Suivante », SHALL mark it read through the queue, with or without network, once. An envelope at the right of the navigation bar SHALL change its state, as in Mail: « Marquer non lue » (`envelope.badge`) on a read event, « Marquer lue » (`envelope.open`) on an unread one, the icons and words of the menu of its line, without a message; an event made unread there SHALL stay unread until its screen is opened again (RG-102, RG-123).

#### Scenario: An event opened is read
- **GIVEN** an unread event, and a server that does not answer
- **WHEN** its line is touched, then « Aujourd'hui »
- **THEN** the bar showed « Marquer non lue », the line has no dot and a grey title, and the queue holds `{"read":true}` for it

#### Scenario: An event made unread on its screen stays unread
- **GIVEN** the screen of an event just opened
- **WHEN** « Marquer non lue » is touched, then « Aujourd'hui »
- **THEN** the bar showed « Marquer lue », no message was shown, and the line has its dot

#### Scenario: A read event opened again sends nothing
- **GIVEN** a read event
- **WHEN** its line is touched
- **THEN** the bar shows « Marquer non lue », and nothing was queued

### Requirement: The screen says who wrote the text
Under the title, a box SHALL say « Résumé rédigé par l'IA d'après N médias. Elle peut se tromper : chaque phrase renvoie à ses articles. » for an event with sentences, N its media, and « Titres des médias, sans texte de l'IA. » for one without (RG-116, RG-119, RG-122).

#### Scenario: A text of the AI says so, titles of the media too
- **GIVEN** an event with sentences from three media, and one without sentence
- **WHEN** the screen of each is opened
- **THEN** the first says « Résumé rédigé par l'IA d'après 3 médias. Elle peut se tromper : chaque phrase renvoie à ses articles. », the second « Titres des médias, sans texte de l'IA. »

### Requirement: Each sentence names its first medium and opens its media
Each sentence SHALL be followed by a tag that names its first medium and, with others, « +N », N the other media it comes from. Touching it SHALL unfold the list of the media, the articles of that sentence marked (RG-119, RG-122).

#### Scenario: A sentence of three articles names one and counts the others
- **GIVEN** an event of three articles, of « La Croix », « Octet » and « La Dune », whose first sentence comes from the first two and the second from the third
- **WHEN** its screen is opened, then the tag of the first sentence touched
- **THEN** the first sentence is followed by « La Croix +1 », the second by « La Dune », and the list of the media is unfolded with « La Croix » and « Octet » marked

#### Scenario: Two articles of one media count for one
- **GIVEN** a sentence that comes from two articles of « Octet »
- **WHEN** its screen is opened
- **THEN** it is followed by « Octet », without « +1 »

### Requirement: The articles of the event are listed with what the AI did of them
The screen SHALL end with « Les N médias · K lus par l'IA », folded, N the distinct media of the event and K those with an article the AI read, « aucun lu par l'IA » when K is 0, and for a single medium « Le média · lu par l'IA » or « Le média · pas lu par l'IA »; it unfolds every article of the event, the first published first: its medium, its title, and « Lu par l'IA » or « Titre seul : son site refuse l'IA »; each SHALL open its article. An event without sentence SHALL show its articles unfolded. A server that does not tell what the AI may read SHALL show neither « K lus par l'IA » nor what each article says of it (RG-112, RG-116, RG-121, RG-122).

#### Scenario: Each article says whether the AI read it
- **GIVEN** an event with sentences, of an article of « Octet » the AI read and one of « Le Cap » that refuses it
- **WHEN** its screen is opened, and « Les 2 médias · 1 lu par l'IA » touched, then « Le Cap »
- **THEN** « Octet » says « Lu par l'IA », « Le Cap » says « Titre seul : son site refuse l'IA », and the link of « Le Cap » was opened outside the app

#### Scenario: An event without text shows its titles and links
- **GIVEN** an event without sentence, of thirteen articles
- **WHEN** its screen is opened, and its last article touched
- **THEN** the thirteen titles are visible with their media, and the link of the last one was opened

### Requirement: « Précédente » and « Suivante » follow the edition without the dismissed events
The floating bar SHALL show « Précédente », the place of the event among those not dismissed, « 3 sur 9 », and « Suivante », their arrows alone at the accessibility text sizes, where VoiceOver still names them; an event without a neighbour nor a place SHALL have no bar, and one that loses both while it is shown SHALL see its bar go down, its room kept; they SHALL show the neighbouring event not dismissed, in the order of the edition, « Tu suis », then « Actualités », then « Ta veille », those under « Voir les autres » included, in place of the current one; going back SHALL show the edition. The first SHALL have no « Précédente », the last no « Suivante » (RG-122, RG-133).

#### Scenario: Suivante skips a dismissed event
- **GIVEN** an edition of a next step and three general events, the second general dismissed
- **WHEN** the screen of the next step is opened, then « Suivante » touched twice, then « Aujourd'hui »
- **THEN** the screens were the next step « 1 sur 3 », the first general « 2 sur 3 », the third general « 3 sur 3 » without « Suivante », and the edition is shown

#### Scenario: Suivante crosses the folded events
- **GIVEN** an edition of 8 general events and 1 tech event, the seventh and the eighth folded under « Voir les 2 autres »
- **WHEN** the screen of the sixth is opened, then « Suivante » touched three times
- **THEN** the seventh, the eighth, then the tech event were shown, all marked read

#### Scenario: An event without neighbour nor place has no bar
- **GIVEN** the screen of an event dismissed since on the other iPhone, the only one of its edition
- **WHEN** it is shown
- **THEN** no bar floats at its bottom, and no room is kept for one

#### Scenario: The bar of an event that loses its last neighbour goes down, and nothing moves
- **GIVEN** the screen of the only event left of its edition, with « 1 sur 1 »
- **WHEN** it is dismissed on the other iPhone and a sync brings it, then the dismissal of its neighbour undone
- **THEN** the bar and its fade went down with the end of the text at its place, then they are back with « Suivante »

### Requirement: The screen gives « Garder », « Suivre » and « Pas pour moi »
Under the text, the screen SHALL give « Garder » with its medium, then « Suivre », as the keeping and the following say (RG-125, RG-128), and, after the articles, « Pas pour moi ». « Pas pour moi » SHALL dismiss the event, go back to the edition, and say « Écartée. » with « Annuler » (RG-133).

#### Scenario: An event is dismissed from its screen
- **GIVEN** the screen of an unread event
- **WHEN** « Pas pour moi » is touched
- **THEN** the edition is shown without that line, and « Écartée. » with « Annuler »

### Requirement: A news item is kept from the screen of its event
The screen SHALL give « Garder » and « <médium>, avec sa fiche la nuit prochaine. ». Touching it SHALL capture the link of that article once, public, without a note, with the source `rss`, through the queue of the captures, with or without network; the screen and the line SHALL then show « Gardée ». It SHALL work for the previous mornings too (RG-06, RG-08, RG-97, RG-125).

#### Scenario: A news item is kept in one gesture
- **GIVEN** the screen of an event of one article of « Octet », and a server that answers
- **WHEN** « Garder » is touched
- **THEN** the server received one capture, of the link of that article, with the source `rss`, not private and without a note, and the screen shows « Gardée » and « Octet · fiche la nuit prochaine »

#### Scenario: A news item is kept without network
- **GIVEN** the same screen, and a server that does not answer
- **WHEN** « Garder » is touched, the app closed and opened again, then the server answers
- **THEN** « Gardée » and « Sur cet iPhone. Partira au retour du réseau. » were shown before and after the closing, and the server received one capture

#### Scenario: A news item of a previous morning is kept
- **GIVEN** the edition of the day before, opened from « Matins précédents »
- **WHEN** the screen of one of its events is opened and « Garder » touched
- **THEN** the screen shows « Gardée », and so does its line

### Requirement: The article kept is named before the gesture
The article proposed SHALL be, among those whose medium accepts the AI, the one that the most sentences of the event name; between equals, the first of the event. With several articles, « Autre média » SHALL list them all, those that refuse the AI said « sans fiche », and the one chosen there SHALL be the one named and kept (RG-125).

#### Scenario: The most cited article is proposed
- **GIVEN** an event whose articles are of « Le Cap », which refuses the AI, « Octet », named by one sentence, and « La Dune », named by two
- **WHEN** its screen is opened
- **THEN** « La Dune, avec sa fiche la nuit prochaine. » is shown

#### Scenario: Another medium is chosen
- **GIVEN** the same event
- **WHEN** « Autre média » is touched, « Octet » chosen, then « Garder » touched
- **THEN** the list held « Octet », « La Dune » and « Le Cap : sans fiche », and the link of « Octet » was captured

#### Scenario: One article offers no other medium
- **GIVEN** an event of one article
- **WHEN** its screen is opened
- **THEN** « Autre média » is absent

### Requirement: A medium that refuses the AI is kept as a link, said before
When the article proposed or chosen refuses the AI, the button SHALL be « Garder le lien », with « <médium>, sans fiche : son site refuse l'IA. »; once kept, the screen SHALL say « <médium>, sans fiche » (RG-112, RG-125).

#### Scenario: An event told only by media that refuse the AI
- **GIVEN** an event without a sentence, of two articles of « Le Cap » and « La Vigie », both refusing the AI
- **WHEN** its screen is opened, then « Garder le lien » touched
- **THEN** « Le Cap, sans fiche : son site refuse l'IA. » was shown, then « Gardée » and « Le Cap, sans fiche »

### Requirement: The screen says that the event is in the library
A screen whose event has a page that is an item of the copy, compared by their normalised URL, SHALL say « Gardée » when the item was kept from an edition, « Déjà dans ta bibliothèque » otherwise, and offer « Ouvrir », which opens the item; of several, the one kept from an edition first. Once the item is deleted, it SHALL offer « Garder » again (RG-04, RG-05, RG-79, RG-125).

#### Scenario: A kept news item is told on the other iPhone
- **GIVEN** the screen of an event open
- **WHEN** a sync brings the item of one of its articles, with the source `rss` and a fiche
- **THEN** the screen shows « Gardée », « Sa fiche est prête. » and « Ouvrir », which opens the fiche

#### Scenario: A page captured before is already there
- **GIVEN** an item of `https://octet.example.com/a?utm_source=x`, with the source `share`, and an event of the article `https://octet.example.com/a`
- **WHEN** its screen is opened
- **THEN** « Déjà dans ta bibliothèque » and « Ouvrir » are shown, and neither « Garder » nor « Annuler »

#### Scenario: A deleted item can be kept again
- **GIVEN** the screen of an event whose item was kept
- **WHEN** a sync brings the deletion of the item
- **THEN** « Garder » is offered again

### Requirement: Keeping can be undone while nothing would be lost
« Annuler » SHALL be offered beside « Gardée », without confirmation, until the capture is being sent, then, with the network, while the item has no fiche, no capture note, no annotation, no type chosen by hand, no category, no tag and no pin, and is not in the batch of the night. It SHALL remove the capture that still waits, then delete the item at once if it is on the server, after asking the server what it has become. It SHALL NOT be offered for an item that was not kept from an edition. While another action waits for the server, it SHALL say so and ask nothing. A deletion that fails SHALL be said and change nothing (RG-79, RG-102, RG-125).

#### Scenario: Keeping is undone before it was sent
- **GIVEN** an event kept without network, its screen open
- **WHEN** « Annuler » is touched, then the server answers
- **THEN** « Garder » is offered again, and the server received no capture

#### Scenario: Keeping is undone after it was sent
- **GIVEN** the screen of an event whose item, kept from it, has no fiche
- **WHEN** « Annuler » is touched
- **THEN** the server received one `DELETE` of that item, no confirmation was asked, « Garder » is offered again, and the item is no longer in the library

#### Scenario: An item with something to lose is not undone here
- **GIVEN** events whose items, kept from them, have a fiche, an annotation, a type corrected by hand, a category, a tag, a pin, a category waiting to be sent, and one in the batch of the night
- **WHEN** the screen of each is opened
- **THEN** « Ouvrir » is offered, and « Annuler » is not

#### Scenario: A capture whose answer was lost is undone whole
- **GIVEN** an event kept, the answer of its sending lost, and its item brought by a sync while the capture still waits
- **WHEN** « Annuler » is touched on its screen
- **THEN** the capture has left the iPhone, the server received one `DELETE` of the item and no other capture, and « Garder » is offered again

#### Scenario: An annotation made on the other iPhone is not lost
- **GIVEN** the screen of an event whose item has received an annotation that this iPhone does not know
- **WHEN** « Annuler » is touched
- **THEN** no `DELETE` is sent, « Tu as déjà travaillé sur cet élément : supprime-le depuis sa fiche. » is shown, and a sync follows

#### Scenario: Without network an item already sent is not undone
- **GIVEN** the screen of an event whose item is on the server, and a server that does not answer
- **WHEN** the sync has failed
- **THEN** « Annuler » is not offered; offered just before and touched then, « Annulation impossible : serveur injoignable. Réessaie avec le réseau. » is shown, and the screen still says « Gardée »

### Requirement: Keeping is usable with VoiceOver and at any text size
« Garder », « Autre média », « Ouvrir » and « Annuler » SHALL be buttons at least 44 points high that name the event or its medium. Once « Garder » is touched, the focus of VoiceOver SHALL be on « Gardée »; once undone, on « Garder »; what a sync brings or removes afterwards SHALL NOT take it (RG-122, RG-125).

#### Scenario: The focus follows the gesture
- **GIVEN** the screen of an event
- **WHEN** « Garder » is touched, then « Annuler »
- **THEN** the focus was on « Gardée », then is on « Garder », and the label of its line held « gardée », then no more

#### Scenario: Every control to keep is tall enough
- **GIVEN** the screen of an event to keep with several media, and the one of an event kept
- **WHEN** both are shown
- **THEN** « Garder », « Autre média », « Ouvrir » and « Annuler » are buttons at least 44 points high

### Requirement: The screen of a next step shows what the media disagree on and what came before
The screen of a next step SHALL show its facts with their tags, then, when it has some, « Les médias ne disent pas la même chose » and its disagreements with their tags, then the day of its previous step, « Hier » for the day before, and its title, as the edition gives them, then « Voir le fil », which opens its thread. Without a previous step, that part SHALL be absent (RG-119, RG-122, RG-128, RG-129).

#### Scenario: A next step tells its disagreement and its previous step
- **GIVEN** a next step with two facts, of « La Dune » and « Octet », a disagreement of « La Dune » and « Le Marais », and a previous step of the day before titled « À Lorme, les dockers bloquent neuf terminaux »
- **WHEN** its screen is opened, then « Voir le fil » touched, without network
- **THEN** the facts came first with their tags, then « Les médias ne disent pas la même chose » and the disagreement with « La Dune +1 », then « Hier » and that title, and the thread of its follow is open

#### Scenario: A next step without disagreement shows none
- **GIVEN** a next step whose sentences are all facts
- **WHEN** its screen is opened
- **THEN** « Les médias ne disent pas la même chose » is absent

### Requirement: Only web links are opened from the screen
A link SHALL be opened outside the app, and only when it starts with `http://` or `https://`. An article with any other link SHALL be shown as plain text. A link that cannot be opened SHALL say « Impossible d'ouvrir l'article. » (RG-02, RG-122).

#### Scenario: Another kind of link is not a link
- **GIVEN** an event whose three articles have the links `javascript:alert(1)`, `tel:15` and `HTTPS://octet.example.com/a`
- **WHEN** its screen is opened, the media unfolded and each article touched
- **THEN** only the third is a link, and only its link was opened

#### Scenario: A link that cannot be opened says so
- **GIVEN** a phone that refuses to open a link
- **WHEN** an article is touched on the screen of its event
- **THEN** « Impossible d'ouvrir l'article. » is shown as an alert

### Requirement: The screen is usable with VoiceOver and at any text size
The title SHALL be a header, whole at any text size. A tag SHALL be a button whose label starts with what it shows, then names its other media, « La Croix +1, avec Octet »; an article, a link labelled with its medium, its title and what the AI did of it. « Précédente », « Suivante », the envelope, « Garder », « Suivre », « Pas pour moi » and the list of the media SHALL be controls at least 44 points high that name the event. Once « Suivante » or « Précédente » is touched, the focus SHALL be on the new title (RG-122).

#### Scenario: A tag and an article say where they go
- **GIVEN** a sentence of « La Croix » and « Octet », and an article of « Octet » titled « Le marais gagne du terrain » read by the AI
- **WHEN** they are read by their roles
- **THEN** the tag is a button labelled « La Croix +1, avec Octet », and the article a link labelled « Octet, Le marais gagne du terrain, lu par l'IA »

#### Scenario: Every control of the screen is tall enough
- **GIVEN** the screen of an event with sentences, several media and a neighbour on each side, at the largest text size
- **WHEN** it is shown
- **THEN** « Précédente », « Suivante », the envelope, the tags, « Garder », « Suivre », « Pas pour moi » and the list of the media are at least 44 points high, and the title is not cut

#### Scenario: The focus follows Suivante
- **WHEN** « Suivante » is touched
- **THEN** the focus of VoiceOver is on the title of the next event
