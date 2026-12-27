# story-screen Specification

## Purpose
The events of an edition as cards side by side, opened from a line of the edition that grows into its card: what an event tells and who wrote it, the media of each sentence, its articles and what the AI did with each; the bar at the bottom with « Garder », « Suivre », « Pas pour moi » and « Non lue »; the swipe to the neighbouring events, and the card that ends the edition. An event is read once its card has been in front (RG-122, RG-123, RG-125, RG-128, RG-129, RG-133).

## Requirements

### Requirement: Touching a line opens the screen of its event
Touching the line of an event SHALL open the screen of the events of its edition, on that one, in the stack of the tab, the line growing into its card (`card-opening`), with « Aujourd'hui » to go back, whatever the network; « Ouvrir » of its menu and a link SHALL open the same screen. It SHALL work for the previous mornings too, going back to their edition. An event or an edition the copy no longer holds SHALL say « Cette édition n'est plus disponible. » (RG-122, RG-124, RG-136).

#### Scenario: An event opens on its own screen
- **GIVEN** an edition of three events, and a server that does not answer
- **WHEN** the second line is touched, then « Aujourd'hui »
- **THEN** the screen of the second event was shown with its title, then Aujourd'hui at the same place in the list

#### Scenario: An event of an edition gone says so
- **GIVEN** the screen of an event of 10 December open
- **WHEN** a refresh of 17 December no longer lists that edition
- **THEN** the screen says « Cette édition n'est plus disponible. »

### Requirement: Opening the screen marks the event read
An unread event SHALL be marked read once its card has stopped in front, the one the screen opens on included, and so SHALL every card passed between two stops, however fast: a title may be enough. A card that has come in front but not stopped yet as the screen is left SHALL count as stopped. A card only seen at the edge, or brought part of the way then let back, MUST NOT be marked. A card brought by a link or by « Annuler » SHALL be marked alone, not those between. Each mark SHALL go through the queue, with or without network, once; an event already read sends nothing. « Non lue », in the bar of the card (below), SHALL make its event unread, without a message, and read again when touched again; an event made unread there SHALL stay so until its card stops in front again or is passed. The last card marks nothing by itself (RG-102, RG-123).

#### Scenario: An event opened is read
- **GIVEN** an unread event, and a server that does not answer
- **WHEN** its line is touched, then « Aujourd'hui »
- **THEN** « Non lue » was offered, the line has no dot and a grey title, and the queue holds `{"read":true}` for it

#### Scenario: An event made unread on its screen stays unread
- **GIVEN** the screen of an event just opened
- **WHEN** « Non lue » is touched, then « Aujourd'hui »
- **THEN** « Non lue » was shown as done, no message was shown, and the line has its dot

#### Scenario: A read event opened again sends nothing
- **GIVEN** a read event
- **WHEN** its line is touched
- **THEN** « Non lue » is offered, and nothing was queued

#### Scenario: A card passed without stopping is read
- **GIVEN** the cards of four unread events, open on the first
- **WHEN** a swipe brings the second, taken again by the finger before it stops, and a second swipe brings the third
- **THEN** the first three are read, each queued once, and the fourth is not

#### Scenario: A card let back stays unread
- **GIVEN** the cards of two unread events, open on the first
- **WHEN** the second is brought half way by the finger, then let back
- **THEN** the first alone is read

#### Scenario: A card reached as the screen closes is read
- **GIVEN** the cards of two unread events, open on the first
- **WHEN** a swipe brings the second in front, and the screen is left before iOS tells that it has stopped
- **THEN** both are read

#### Scenario: An event made unread is read when its card comes back
- **GIVEN** the card of an event just made unread by « Non lue »
- **WHEN** the next card is brought in front, then this one again
- **THEN** the event was still unread under the next card, then is read, and « Non lue » is no longer shown as done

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

### Requirement: A news item is kept from the screen of its event
The card of an event SHALL name the medium that would be kept, « <médium>, avec sa fiche la nuit prochaine. », and « Garder », in its bar, SHALL capture the link of that article once, public, without a note, with the source `rss`, through the queue of the captures, with or without network; the bar, the card and the line SHALL then show « Gardée », and the message SHALL name the medium. It SHALL work for the previous mornings too (RG-06, RG-08, RG-97, RG-125).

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
The article proposed SHALL be, among those whose medium accepts the AI, the one that the most sentences of the event name; between equals, the first of the event. Its card SHALL name it before « Garder » is touched. With several articles, « Autre média », beside it, SHALL list them all, those that refuse the AI said « sans fiche », and the one chosen there SHALL be the one named, and the one that « Garder » keeps, until the screen is left (RG-125).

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

#### Scenario: A medium chosen stays chosen
- **GIVEN** the cards of five events, « Octet » chosen in « Autre média » of the first
- **WHEN** the fourth is brought in front, then the first again, and « Garder » touched
- **THEN** the card of the first still names « Octet », and its link was captured

### Requirement: A medium that refuses the AI is kept as a link, said before
When the article proposed or chosen refuses the AI, the card SHALL say « <médium>, sans fiche : son site refuse l'IA. » before the gesture, and VoiceOver SHALL read « Garder » as « Garder le lien »; once kept, the message SHALL say « Gardée : <médium>, sans fiche. », and the card « <médium>, sans fiche » (RG-112, RG-125).

#### Scenario: An event told only by media that refuse the AI
- **GIVEN** an event without a sentence, of two articles of « Le Cap » and « La Vigie », both refusing the AI
- **WHEN** its screen is opened, then « Garder » touched
- **THEN** « Le Cap, sans fiche : son site refuse l'IA. » was shown, then « Gardée : Le Cap, sans fiche. », « Gardée » and « Le Cap, sans fiche »

### Requirement: The screen says that the event is in the library
A card whose event has a page that is an item of the copy, compared by their normalised URL, SHALL say « Gardée » when the item was kept from an edition, « Déjà dans ta bibliothèque » otherwise, and offer « Ouvrir », which opens the item; of several, the one kept from an edition first. In the bar, « Garder » is then « Gardée » for the first, muted for the other. Once the item is deleted, the bar SHALL offer « Garder » again (RG-04, RG-05, RG-79, RG-125).

#### Scenario: A kept news item is told on the other iPhone
- **GIVEN** the screen of an event open
- **WHEN** a sync brings the item of one of its articles, with the source `rss` and a fiche
- **THEN** the screen shows « Gardée », « Sa fiche est prête. » and « Ouvrir », which opens the fiche

#### Scenario: A page captured before is already there
- **GIVEN** an item of `https://octet.example.com/a?utm_source=x`, with the source `share`, and an event of the article `https://octet.example.com/a`
- **WHEN** its screen is opened, then « Garder » touched
- **THEN** « Déjà dans ta bibliothèque » and « Ouvrir » are shown, « Garder » was muted, and it said « Déjà dans ta bibliothèque. » without capturing anything

#### Scenario: A deleted item can be kept again
- **GIVEN** the screen of an event whose item was kept
- **WHEN** a sync brings the deletion of the item
- **THEN** « Garder » is offered again

### Requirement: Keeping can be undone while nothing would be lost
Touching « Gardée », in the bar, SHALL undo the keeping without confirmation while its capture waits, then, with the network, while the item has no fiche, no capture note, no annotation, no type chosen by hand, no category, no tag and no pin, and is not in the batch of the night; a capture being sent SHALL be undone once it is answered. It SHALL remove the capture that still waits, then delete the item at once if it is on the server, after asking the server what it has become. Where something would be lost, or without the network for an item already sent, it SHALL say why and change nothing. While another action waits for the server, it SHALL say so and ask nothing. A deletion that fails SHALL be said and change nothing (RG-79, RG-102, RG-125).

#### Scenario: Keeping is undone before it was sent
- **GIVEN** an event kept without network, its screen open
- **WHEN** « Gardée » is touched, then the server answers
- **THEN** « Garder » is offered again, and the server received no capture

#### Scenario: Keeping is undone after it was sent
- **GIVEN** the screen of an event whose item, kept from it, has no fiche
- **WHEN** « Gardée » is touched
- **THEN** the server received one `DELETE` of that item, no confirmation was asked, « Garder » is offered again, and the item is no longer in the library

#### Scenario: An item with something to lose is not undone here
- **GIVEN** events whose items, kept from them, have a fiche, an annotation, a type corrected by hand, a category, a tag, a pin, a category waiting to be sent, and one in the batch of the night
- **WHEN** the screen of each is opened and « Gardée » touched
- **THEN** each says « Rien à annuler ici : supprime l'élément depuis sa fiche. », nothing was asked of the server, and « Ouvrir » is offered

#### Scenario: A capture whose answer was lost is undone whole
- **GIVEN** an event kept, the answer of its sending lost, and its item brought by a sync while the capture still waits
- **WHEN** « Gardée » is touched on its screen
- **THEN** the capture has left the iPhone, the server received one `DELETE` of the item and no other capture, and « Garder » is offered again

#### Scenario: An annotation made on the other iPhone is not lost
- **GIVEN** the screen of an event whose item has received an annotation that this iPhone does not know
- **WHEN** « Gardée » is touched
- **THEN** no `DELETE` is sent, « Tu as déjà travaillé sur cet élément : supprime-le depuis sa fiche. » is shown, and a sync follows

#### Scenario: Without network an item already sent is not undone
- **GIVEN** the screen of an event whose item is on the server, and a server that does not answer
- **WHEN** « Gardée » is touched before the sync has failed, then again after
- **THEN** « Annulation impossible : serveur injoignable. Réessaie avec le réseau. » is shown both times, and the screen still says « Gardée »

### Requirement: Keeping is usable with VoiceOver and at any text size
« Garder », which becomes « Gardée », in the bar, and « Autre média » and « Ouvrir », in the card, SHALL be buttons at least 44 points high that name the event or its medium. The focus of VoiceOver SHALL stay on the button of the bar once it is touched, which then reads what it has become; what a sync brings or removes SHALL NOT take it (RG-122, RG-125).

#### Scenario: The focus follows the gesture
- **GIVEN** the screen of an event
- **WHEN** « Garder » is touched, then « Gardée »
- **THEN** the focus was on « Gardée », then is on « Garder », and the label of its line held « gardée », then no more

#### Scenario: Every control to keep is tall enough
- **GIVEN** the screen of an event to keep with several media, and the one of an event kept
- **WHEN** both are shown
- **THEN** « Garder », « Gardée », « Autre média » and « Ouvrir » are buttons at least 44 points high

### Requirement: The screen of a next step shows what the media disagree on and what came before
The screen of a next step SHALL show its facts with their tags, then, when it has some, « Les médias ne disent pas la même chose » and its disagreements with their tags, then the day of its previous step, « Hier » for the day before, and its title, as the edition gives them, then « Voir le fil », which opens its thread. The disagreements SHALL be on a card edged in the warning colour, seen on the page in both themes, here as in a thread. Without a previous step, that part SHALL be absent (RG-119, RG-122, RG-128, RG-129).

#### Scenario: A next step tells its disagreement and its previous step
- **GIVEN** a next step with two facts, of « La Dune » and « Octet », a disagreement of « La Dune » and « Le Marais », and a previous step of the day before titled « À Lorme, les dockers bloquent neuf terminaux »
- **WHEN** its screen is opened, then « Voir le fil » touched, without network
- **THEN** the facts came first with their tags, then « Les médias ne disent pas la même chose » and the disagreement with « La Dune +1 », then « Hier » and that title, and the thread of its follow is open

#### Scenario: A next step without disagreement shows none
- **GIVEN** a next step whose sentences are all facts
- **WHEN** its screen is opened
- **THEN** « Les médias ne disent pas la même chose » is absent

#### Scenario: The card of a disagreement is seen on the page
- **GIVEN** a next step with a disagreement
- **WHEN** it is shown in the light theme, then in the dark one
- **THEN** its card has an edge at 1.5:1 at least of the surface it is on, and its texts read at 4.5:1 at least on its ground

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
The title SHALL be a header, whole at any text size, and give VoiceOver the actions « Suivante » and « Précédente », « Fin » on the last event. The card in front alone SHALL be read, with the bars. A tag SHALL be a button whose label starts with what it shows, then names its other media, « La Croix +1, avec Octet »; an article, a link labelled with its medium, its title and what the AI did of it. The four actions, the tags, the list of the media, and the button of the last card SHALL be controls at least 44 points high; those of an event SHALL name it. An action SHALL also say whether it is done, and what a touch does or why it can do nothing. The place, in the navigation bar, SHALL read « Événement 3 sur 9 ». Once another card has come in front, whatever brought it, the focus SHALL be on its title (RG-122).

#### Scenario: A tag and an article say where they go
- **GIVEN** a sentence of « La Croix » and « Octet », and an article of « Octet » titled « Le marais gagne du terrain » read by the AI
- **WHEN** they are read by their roles
- **THEN** the tag is a button labelled « La Croix +1, avec Octet », and the article a link labelled « Octet, Le marais gagne du terrain, lu par l'IA »

#### Scenario: Every control of the screen is tall enough
- **GIVEN** the screen of an event with sentences, several media and a neighbour on each side, at the largest text size
- **WHEN** it is shown
- **THEN** the tags, « Garder », « Suivre », « Pas pour moi », « Non lue » and the list of the media are at least 44 points high, and the title is not cut

#### Scenario: The focus follows Suivante
- **WHEN** « Suivante » is chosen in the menu of the place
- **THEN** the focus of VoiceOver is on the title of the next event

#### Scenario: The title gives the way to the neighbours
- **GIVEN** VoiceOver on the title of the second of three events
- **WHEN** its action « Suivante » is chosen, then « Fin » on the title of the third
- **THEN** the focus is on the title of the third, then on the one of the last card

#### Scenario: VoiceOver reads the card in front alone
- **GIVEN** the cards of three events, open on the second
- **WHEN** what VoiceOver can reach is listed, then again after a swipe
- **THEN** it holds the texts of the second alone, then of the third alone, and the four actions named after it each time

#### Scenario: An action says what it is, what it does and why it cannot
- **GIVEN** an event kept, whose media refuse the AI
- **WHEN** « Garder » and « Suivre » of its bar are read
- **THEN** the first is « Gardée » and its title, selected, with the hint « Ne plus garder »; the second « Suivre » and its title, not selected, with the hint « Pas de suivi possible : ses médias refusent l'IA. »

### Requirement: The events of an edition are cards side by side
The screen SHALL show the events of the edition that are not dismissed as cards side by side, in the order of the edition, « Tu suis », « Actualités », then « Ta veille », those under « Voir les autres » included, and the event asked for even when it is dismissed, then a last card (below). A swipe to the left SHALL bring the next card in front and a swipe to the right the one before, one at most for each swipe, as the pages of a book; it MUST NOT keep, follow nor dismiss anything. The edge of the neighbours SHALL show on each side, but at the accessibility text sizes. Each card SHALL scroll by itself, and be at its top when it comes back in front. At most the card in front and its two neighbours SHALL be drawn whole, the neighbours once the screen has opened or a finger is on it, the others keeping their place. The cards and their order MUST stay the same until the screen is left, whatever is dismissed here or brought by a sync, unless the edition is made again (RG-122, RG-133).

#### Scenario: A swipe brings the next event, then the one before
- **GIVEN** an edition of a next step, a general event and a tech event
- **WHEN** the line of the general event is touched, a swipe to the left made, then two to the right
- **THEN** the tech event « 3 sur 3 », the general one « 2 sur 3 », then the next step « 1 sur 3 » came in front

#### Scenario: A swipe files nothing
- **GIVEN** the cards of three events
- **WHEN** they are swiped to the last card, then back to the first
- **THEN** the queue holds the reading of the three events and nothing else

#### Scenario: Three cards are drawn whole at most
- **GIVEN** an edition of twenty events
- **WHEN** the tenth is opened, three swipes made without waiting, then the cards come to rest
- **THEN** at each step three cards at most hold a text, among them those on the screen, and the place of every other is kept

#### Scenario: The neighbours wait for the screen to be open
- **GIVEN** an edition of three events
- **WHEN** the second is touched, then iOS tells that its screen is open; and again without iOS telling anything
- **THEN** the second alone holds its text while the screen opens, its neighbours do once it is open, and after 1.5 s the other time

#### Scenario: A card left is at its top when it comes back
- **GIVEN** a card scrolled to its end
- **WHEN** the next card is brought in front, then this one again
- **THEN** it is at its top

#### Scenario: The cards stay the same while the screen is open
- **GIVEN** the cards of four events, open on the second
- **WHEN** a sync brings the dismissal of the third, made on the other iPhone, a swipe is made, then the screen is left and the second touched again
- **THEN** « 2 sur 4 » stayed and the swipe led to the third, said « Écartée »; then « 2 sur 3 » is shown, and a swipe leads to the fourth

#### Scenario: A link to a dismissed event shows its card
- **GIVEN** an edition of three events, the second dismissed
- **WHEN** a link opens the second
- **THEN** its card is in front, said « Écartée », with « 2 sur 3 » and both neighbours

#### Scenario: An edition made again closes the cards
- **GIVEN** the cards of an edition, open on its second event
- **WHEN** a sync brings the edition made again for the same day, without that event
- **THEN** the screen says « Cette édition n'est plus disponible. », without a place nor a bar of actions

### Requirement: The place of a card leads to its neighbours without a swipe
At the right of the navigation bar, the place of the event in front among the cards, « 3 sur 9 », SHALL be written, and touching it SHALL open a menu that does what a swipe does: « Suivante », then « Précédente »; without « Précédente » on the first event, with « Fin » in the place of « Suivante » on the last. On the last card it SHALL be « Fin », with « Précédente » alone. It SHALL be the only item at the right of that bar, and no other button of the screen SHALL lead to a neighbour. The cards SHALL follow the order of the edition, those under « Voir les autres » included, the dismissed ones left out; going back SHALL show the edition (RG-122, RG-133).

#### Scenario: The place gives the way to who does not swipe
- **GIVEN** the cards of three events, open on the second
- **WHEN** its place is touched, « Suivante » chosen, then « Fin », then « Précédente »
- **THEN** « 3 sur 3 », « Fin », then « 3 sur 3 » were shown, the card of each in front, and the second and the third events alone are read

#### Scenario: Suivante skips a dismissed event
- **GIVEN** an edition of a next step and three general events, the second general dismissed
- **WHEN** the screen of the next step is opened, « Suivante » chosen twice in the menu of its place, then « Aujourd'hui » touched
- **THEN** the cards were the next step « 1 sur 3 », without « Précédente », the first general « 2 sur 3 », the third general « 3 sur 3 » with « Fin » in the place of « Suivante », and the edition is shown

#### Scenario: Suivante crosses the folded events
- **GIVEN** an edition of 8 general events and 1 tech event, the seventh and the eighth folded under « Voir les 2 autres »
- **WHEN** the screen of the sixth is opened, then « Suivante » chosen three times
- **THEN** the seventh, the eighth, then the tech event were shown, all marked read

#### Scenario: The only event of an edition leads to its end
- **GIVEN** an edition of one event
- **WHEN** its line is touched, a swipe to the left made, then one to the right
- **THEN** « 1 sur 1 » was shown, with « Fin » alone in its menu, then « Fin », then « 1 sur 1 » again

### Requirement: The actions of a card are in the bar at the bottom
On the card of an event, one floating bar SHALL give its four actions, « Garder », « Suivre », « Pas pour moi » and « Non lue », in this order, each always at the same place, its icon over its word, in one pill of glass; they SHALL act on the event in front, alone. Each SHALL show that it is done by its word, its filled icon and its colour, « Gardée », « Suivie », « Écartée », « Non lue », and the same touch SHALL undo it. An action done while its event is still in front SHALL be felt: one light vibration, and its icon swells once, without the swelling with reduced motion. « Garder », « Suivre », what undoes them, and « Pas pour moi » SHALL also say it as from a line (`edition-gestures`), with « Annuler ». One that cannot be done SHALL be muted, keep its place, and say why when it is touched, without a vibration. One that an older server does not give SHALL be absent. After an action, a touch within 400 ms SHALL do nothing, nor one while « Pas pour moi » brings the next card. The bar SHALL go down on the last card. At the accessibility text sizes the actions SHALL end the card instead, one under the other, without a bar (RG-102, RG-122, RG-123, RG-125, RG-128, RG-133, ADR-0057).

#### Scenario: The bar acts on the card in front
- **GIVEN** the cards of three events, the first kept, open on it
- **WHEN** a swipe brings the second, then « Suivre » is touched
- **THEN** the bar showed « Gardée », then « Garder », then « Suivie »; the second event is followed, alone; the four actions stayed at their places, and « Non lue » was never shown as done

#### Scenario: Each action shows that it is done, and the same touch undoes it
- **GIVEN** the card of an event that nothing was done to
- **WHEN** « Garder », « Suivre » and « Non lue » are touched, then « Gardée », « Suivie » and « Non lue » again
- **THEN** each was shown as done, its icon filled and selected for VoiceOver, « Gardée » and « Suivie » in the card too, then none is; the message named the first two each time and never « Non lue »

#### Scenario: An action that cannot be done says why
- **GIVEN** an event whose page was captured before and whose media refuse the AI
- **WHEN** « Garder », then « Suivre » are touched
- **THEN** both were muted, « Déjà dans ta bibliothèque. » then « Pas de suivi possible : ses médias refusent l'IA. » were said, nothing was queued, and the iPhone did not vibrate

#### Scenario: An action done is felt once
- **GIVEN** the card of an event, then the same with iOS set to reduce motion
- **WHEN** « Garder » is touched
- **THEN** the iPhone vibrated once each time, and the icon swelled and is back at its size the first time only

#### Scenario: The second of a double touch does nothing
- **GIVEN** the cards of three events, open on the first
- **WHEN** « Garder » is touched twice within 400 ms, then, a second later, « Pas pour moi » twice while the next card comes
- **THEN** the first event is kept and dismissed, and the second neither

#### Scenario: The four actions hold at every standard text size
- **WHEN** the bar is shown at the default text size, then at the largest standard one, with « Garder » and « Suivre » done, then not
- **THEN** each action has a quarter of the bar, is at least 44 points high, and its word is whole, on two lines at most

#### Scenario: At the largest texts the actions end the card
- **GIVEN** an accessibility text size
- **WHEN** a card is shown, and « Garder » touched at its end
- **THEN** the four actions are after its articles, one under the other, each at least 44 points high, « Gardée » is shown, and no bar nor fade covers the card

#### Scenario: The bar goes down on the last card
- **GIVEN** the last event of an edition
- **WHEN** the last card is brought in front, then the event again
- **THEN** the bar and its fade went down and could no longer be touched nor read, then are back

#### Scenario: An older server gives fewer actions
- **GIVEN** an edition of a server that gives no identifier to its events
- **WHEN** a card is shown
- **THEN** the bar gives « Garder » and « Suivre » alone, and the place still leads to the neighbours

### Requirement: « Pas pour moi » brings the next card
« Pas pour moi » SHALL dismiss the event in front, mark it read, say « Écartée. Les prochaines éditions en tiendront compte. », or « Écartée. » (`edition-gestures`), with « Annuler », and bring the next card in front, the last card after the last event, at once with reduced motion. The card dismissed SHALL keep its place until the screen is left, its head saying « Écartée »; touching « Écartée » in its bar SHALL put the event back, still read. The list SHALL do without the event as soon as it is dismissed (RG-133).

#### Scenario: A dismissed event gives way to the next
- **GIVEN** the cards of three unread events, open on the first
- **WHEN** « Pas pour moi » is touched, then a swipe to the right made, then the screen left
- **THEN** « Écartée. Les prochaines éditions en tiendront compte. » was said with « Annuler », the second came in front with « 2 sur 3 », then the first said « Écartée », and the edition is shown without its line, with « 1 écartée · Revoir »

#### Scenario: The last event dismissed gives way to the end
- **GIVEN** the card of the last event of an edition
- **WHEN** « Pas pour moi » is touched
- **THEN** the last card is in front, and nothing was sent about the edition

#### Scenario: A dismissal is undone from its card
- **GIVEN** a card dismissed, brought back in front after its message has gone
- **WHEN** « Écartée » is touched
- **THEN** its head and its bar no longer say it, its line is back in the edition, without its dot, and the card stayed in front

### Requirement: « Annuler » undoes what its message names
« Annuler » SHALL undo the action that its message names, on the event it was done to, whatever card is in front since, and also once the screen is left. While the cards are open it SHALL bring the card of that event back in front, so that what it undid is seen. What is still on its way to the server SHALL be undone once it is answered (RG-125, RG-128, RG-133).

#### Scenario: « Annuler » undoes the event it names
- **GIVEN** the cards of three events, « Garder » touched on the first
- **WHEN** a swipe brings the second, then « Annuler » is touched; and again with « Suivre », then with « Pas pour moi »
- **THEN** each time the first event alone was put back as it was, its card came back in front, and nothing was done to the second

#### Scenario: « Annuler » stops a follow the other iPhone had made
- **GIVEN** an event followed on the other iPhone, which this one does not know yet
- **WHEN** « Suivre » is touched, the server answers with the follow of the other iPhone, then « Annuler » is touched
- **THEN** the follow the server holds is stopped, and the event is no longer followed

#### Scenario: « Annuler » works once the cards are closed
- **GIVEN** an event just kept from its card, its capture being sent
- **WHEN** the screen is left, « Annuler » touched, then the server answers
- **THEN** the item is deleted, once, and the line no longer says « Gardée »

### Requirement: A card wears the colour of its section
The head of a card SHALL have the colour of its section, the same in both themes: teal for « Tu suis », ink for « Actualités », slate for « Ta veille »; the curves of its event, the same as on the band of its line when it leads, above its overline and its title, both in ivory, with a contrast of 4.5:1 at least and no curve under them; and an ink line at its end. No picture SHALL be asked of the network. At its foot, under what is written, a small sea SHALL end the card, the mascot reading on it (`ink-drawings`). At the accessibility text sizes the head SHALL have no curves, and the foot neither sea nor mascot (RG-122, RG-129, ADR-0056).

#### Scenario: Each section has its colour, and its title is readable
- **GIVEN** an edition with a next step, a general event and a tech event
- **WHEN** each card is shown, in the light theme then in the dark one
- **THEN** the heads are teal, ink, then slate, their texts ivory with 4.5:1 at least, and no image was asked

#### Scenario: The event that leads keeps its curves
- **GIVEN** the first general event, with its band in the list
- **WHEN** its line is touched
- **THEN** the head of its card draws the same curves

#### Scenario: At the largest texts the card is its text
- **WHEN** a card is shown at an accessibility text size
- **THEN** its head has no curves, its foot neither sea nor mascot, and its title is whole

### Requirement: The last card is the end of the edition
After the last event, a card SHALL say the end of the edition in the words of its list, « C'est tout pour ce matin » and « Prochaine édition vers 6 h 15. », or « Fin de l'édition » for another day, with « J'ai terminé » when it is the edition of Aujourd'hui and is to read, « Revenir à la liste » otherwise. Reaching it MUST NOT make the edition read, nor an event that was not passed. « J'ai terminé » there SHALL do what it does at the end of the list (`edition-screen`), and close the screen; « Revenir à la liste » SHALL close it. The card is a sea, which rises as it comes in front, and nothing on it SHALL be told by the drawing alone (RG-122, RG-123, RG-124).

#### Scenario: Reaching the last card marks nothing
- **GIVEN** an edition of three unread events
- **WHEN** the third is opened, the last card brought in front, then the screen left
- **THEN** « C'est tout pour ce matin », « Prochaine édition vers 6 h 15. » and « J'ai terminé » were shown, the first two events are unread, and nothing was sent about the edition

#### Scenario: The edition is finished from its last card
- **GIVEN** the last card of an edition with two unread events, and a server that does not answer
- **WHEN** « J'ai terminé » is touched
- **THEN** Aujourd'hui is shown at its top with « Édition du matin lue », its events are read, the reading of the edition is queued once, and the focus of VoiceOver is on that line

#### Scenario: An edition that could not be kept as read is still to read
- **GIVEN** the last card of an edition to read, and an iPhone that can write nothing more
- **WHEN** « J'ai terminé » is touched
- **THEN** Aujourd'hui shows the edition with its events and « J'ai terminé »

#### Scenario: A previous morning ends without « J'ai terminé »
- **GIVEN** the edition of the day before, opened from « Matins précédents »
- **WHEN** its last card is reached, then « Revenir à la liste » touched
- **THEN** « Fin de l'édition » was shown without « J'ai terminé », then that edition is shown

#### Scenario: An edition already read ends without « J'ai terminé »
- **GIVEN** the edition of the day read, opened again in place
- **WHEN** the last card is reached
- **THEN** « C'est tout pour ce matin » and « Revenir à la liste » are shown, without « J'ai terminé »

### Requirement: The cards move with the finger
A neighbour SHALL be at 95 % of its size and reach its own as it comes in front, and the curves of its head SHALL glide by a small share of the way, both following the finger, stopping with it and going back the same way. One light vibration SHALL tell that another card has come in front under the finger, never one brought otherwise. The parts of the unread event on which the screen opens SHALL enter in turn, as a text opened for the first time (`app-motion`); a card brought in front later SHALL be simply there. With reduced motion a card SHALL keep its size and its curves their place, and a card brought otherwise than by the finger SHALL be there at once; the finger still slides the cards (RG-122, ADR-0051).

#### Scenario: A neighbour grows as it comes in front
- **GIVEN** the cards of two events, open on the first
- **WHEN** the finger brings the second half way, then in front, then back
- **THEN** the second is at 95 %, at 97.5 %, whole, then at 95 % again, and its curves moved with it and are back at their place

#### Scenario: One vibration for each card under the finger
- **GIVEN** the cards of three events
- **WHEN** a swipe brings the second, « Suivante » of the menu the third, then a card is brought less than half way and let back
- **THEN** the iPhone vibrated once

#### Scenario: A text brought in front is simply there
- **GIVEN** an edition of two unread events
- **WHEN** the line of the first is touched, then a swipe made
- **THEN** the parts of the first entered in turn, and those of the second were at their place, whole, from their first drawing

#### Scenario: With reduced motion the menu shows its card at once
- **GIVEN** iOS set to reduce motion
- **WHEN** « Suivante » is chosen in the menu, then a swipe made
- **THEN** the second card is in front without animation, then the third, each at its size all along
