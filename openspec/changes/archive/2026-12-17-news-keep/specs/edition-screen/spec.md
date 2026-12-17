## ADDED Requirements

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
