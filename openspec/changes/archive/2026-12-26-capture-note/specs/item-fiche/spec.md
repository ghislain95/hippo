# item-fiche Delta

## ADDED Requirements

### Requirement: What the note adds is said at the top of the fiche
Under the line that says what the AI read, and above the content, the fiche SHALL show what the capture note adds, whole at any text size, in a tinted block that starts with the words « Noté par toi : ». Without addition nothing SHALL show in its place. While a change of the note waits for the server, the block SHALL show only when the new note starts with the former one whole. It is read from the copy, also offline (RG-45, RG-97, RG-145, RG-155).

#### Scenario: What the note adds is between the origin and the content
- **GIVEN** a link with a fiche whose `note_added` is « Fictor déjà testé, trop lent sur ton portable. »
- **WHEN** its fiche is opened, the sync state offline
- **THEN** « Noté par toi : Fictor déjà testé, trop lent sur ton portable. » is visible under « Écrit par l'IA d'après la page » and above the first part of its content

#### Scenario: VoiceOver reads the addition as one text
- **GIVEN** the same fiche
- **WHEN** VoiceOver reaches the block
- **THEN** it reads « Noté par toi : Fictor déjà testé, trop lent sur ton portable. » at once, and the block is not a heading

#### Scenario: A fiche without addition shows no block
- **GIVEN** a link with a capture note, annotations and a fiche, whose `note_added` is null
- **WHEN** its fiche is opened
- **THEN** « Noté par toi : » is not shown, and « Noté par toi » is still the heading above « Mes annotations » and « Note de capture »

#### Scenario: The addition leaves at once with the note it came from
- **GIVEN** a link with the note « testé » and « Noté par toi : Tu as testé Fictor. », without network
- **WHEN** its note is changed to « testé, cherche le prix », or to « pas testé »
- **THEN** the block is still shown in the first case, and is gone at once in the second

#### Scenario: An item kept before the update shows neither text
- **GIVEN** an item of the copy that an older server answered, without `note_added` nor `note_left_out`
- **WHEN** its fiche is opened
- **THEN** the fiche is shown whole, without « Noté par toi : » nor « Laissé de côté »

### Requirement: What the note left out is one line after the fiche
After the last section of the content and before « Lu ✓ », the fiche SHALL show, under a thin rule, « Laissé de côté à ta demande : » and what the capture note left out, then where it still is: « La transcription garde tout. » when the copy holds a transcript of the item that its fiche was written from, « Ton image garde tout. » for an image, « L'original garde tout. » otherwise. The line SHALL NOT count in the reading position, nor have a line in the « Sommaire » (RG-75, RG-76, RG-149, RG-155).

#### Scenario: A reel says that its transcript keeps everything
- **GIVEN** a reel with its transcript and a fiche, whose `note_left_out` is « le bootcamp »
- **WHEN** its fiche is opened
- **THEN** « Laissé de côté à ta demande : le bootcamp. La transcription garde tout. » is visible after its last section and above « Lu ✓ »

#### Scenario: A page and an image say what keeps everything
- **GIVEN** a link without transcript, a reel listened to only after its fiche was written, and an image, each with a fiche and the same `note_left_out`
- **WHEN** each is opened
- **THEN** the first two end with « L'original garde tout. », and the image with « Ton image garde tout. »

#### Scenario: A line that was cut has one sign at its end
- **GIVEN** a link whose `note_left_out` ends with « … »
- **WHEN** its fiche is opened
- **THEN** « … L'original garde tout. » is visible, without a full stop after « … »

#### Scenario: Nothing left out shows no line
- **GIVEN** a link with a capture note and a fiche, whose `note_left_out` is null
- **WHEN** its fiche is opened
- **THEN** « Laissé de côté » is not shown, and there is no rule in its place

#### Scenario: The line changes neither the position nor the table of contents
- **GIVEN** a fiche of three sections, with a `note_left_out` and a `note_added`
- **WHEN** it is scrolled to the end of its last section, then its « Sommaire » opened
- **THEN** the position shown is 100 %, and the « Sommaire » lists its three sections and what is below, neither « Noté par toi : » nor « Laissé de côté »

### Requirement: What the note asked to search is answered apart
Below « Lu ✓ » and before « Trouvé sur le web », the fiche of an item whose note asked for a search SHALL show, in a green block, the heading « Cherché à ta demande » and the question exactly as it left; then, once answered, « Recherché et écrit par l'IA le … » with the date in full, each sentence, and « Source : » or « Sources : » with the sites, which open their page as those of the supplement do. It is read from the copy, also offline, and for a private item too. Without request, or without fiche, nothing SHALL show (RG-14, RG-45, RG-97, RG-145, RG-158).

#### Scenario: An answered search is shown with its question
- **GIVEN** a link with a fiche, a `note_left_out`, a supplement and an answered search of 26 December 2026, « Quelles alternatives à Fictor existent en 2026 ? », whose sentence « Trivio est gratuit. » cites `trivio.example`
- **WHEN** its fiche is opened, the sync state offline
- **THEN** « Cherché à ta demande », the question, « Recherché et écrit par l'IA le 26 décembre 2026 », the sentence and « Source : trivio.example » are visible in this order, after « Laissé de côté à ta demande » and before « Trouvé sur le web »

#### Scenario: A site of a requested search opens its page
- **WHEN** « trivio.example » is pressed, then a site whose address is `javascript:alert(1)`
- **THEN** the iPhone is asked to open the first only

#### Scenario: A former answer is shown under its own question
- **GIVEN** an answered search « Quel est le prix ? », and a new question that waits
- **WHEN** the fiche is opened
- **THEN** the former question is above its sentences and its date, and the new question is below them with its state

### Requirement: What the note asked to compare is a table
After the requested search, the fiche SHALL show, in a violet block, the heading « Comparé à ta demande », « Écrit par l'IA d'après tes fiches, le … », and for each other fiche a table of three columns: the aspect, « Ici », and the title of the other fiche, which opens it; an empty side SHALL read « Ne le dit pas ». At the text sizes where three columns do not fit, each row SHALL be stacked, every side under its name; nothing SHALL be cut. VoiceOver SHALL read a row at once. A fiche that the copy does not hold SHALL NOT be shown (RG-45, RG-145, RG-158).

#### Scenario: A comparison is shown side by side
- **GIVEN** a link compared with « Parlotte, dictée vocale » on « Taille », with both sides, and on « Prix », « 12 € par mois » and an empty side
- **WHEN** its fiche is opened
- **THEN** « Comparé à ta demande », « Ici », « Parlotte, dictée vocale », « Prix », « 12 € par mois » and « Ne le dit pas » are visible, and VoiceOver reads « Prix. Ici : 12 € par mois. Parlotte, dictée vocale : ne le dit pas. »

#### Scenario: The other fiche opens from the table
- **WHEN** « Parlotte, dictée vocale » is pressed
- **THEN** its fiche is opened, and back shows the first one

#### Scenario: At the largest text size the rows are stacked
- **GIVEN** the same comparison at the largest text size
- **WHEN** its fiche is opened
- **THEN** each side is whole, under « Ici » or the title of the other fiche

#### Scenario: A compared fiche the copy does not hold is not shown
- **GIVEN** a comparison with two fiches, one of which the copy does not hold
- **WHEN** the fiche is opened
- **THEN** only the other table is shown

### Requirement: A request without answer says where it stands
The block of a request SHALL say its state in words, with its question or its words to compare: « Hippo cherche. Réponse dans le quart d'heure. », or « La réponse arrivera dès que possible. » once it has waited more than 30 minutes; « Budget du mois atteint. Hippo cherchera le 1er … » with the next month, or, once this month has come, the sentence of a request that has waited more than 30 minutes; « Rien de sûr trouvé le … »; « Aucune de tes fiches publiques ne parle de … »; « Cette demande n'a pas pu partir. Tu peux l'écrire autrement dans ta note. ». A comparison SHALL say « compare » and « comparera ». No colour SHALL be the only sign of a state (RG-81, RG-158). A private item SHALL show no request that waits, is put off or could not leave, since nothing of it leaves (RG-12). While a cleared note waits for the server, the requests without answer SHALL no longer show; the answers stay. A note changed otherwise keeps them as they were until the next sync: only the server knows what it still asks.

#### Scenario: Each state has its words
- **GIVEN** in turn a request to search and one to compare with « Parlotte », in each state that has no answer, begun on 26 December 2026
- **WHEN** the fiche is opened five minutes later
- **THEN** the sentence of the state is visible under the heading of its kind, with « le 1er janvier » for a postponed one

#### Scenario: A private item says of no request that it leaves
- **GIVEN** a private item whose request, in turn, waits, is put off, could not leave, and found nothing
- **WHEN** the fiche is opened
- **THEN** only « Rien de sûr trouvé le … » is shown

#### Scenario: A note cleared takes its requests without answer with it
- **GIVEN** an item with a search that waits and an answered comparison, the network off
- **WHEN** its note is cleared
- **THEN** the search no longer shows, and the comparison stays

#### Scenario: A request that waits for long does not promise a quarter of an hour
- **GIVEN** a request that waits since 31 minutes, the sync state offline
- **WHEN** the fiche is opened
- **THEN** « Hippo cherche. La réponse arrivera dès que possible. » is visible

#### Scenario: A postponed request promises no date once its month has come
- **GIVEN** a search postponed on 26 December 2026, the sync state offline
- **WHEN** the fiche is opened on 1 January 2027
- **THEN** « Hippo cherche. La réponse arrivera dès que possible. » is visible, and nothing is said of the budget

### Requirement: The requests move nothing in the fiche
A request that comes, changes or leaves while the fiche is open SHALL NOT move the text being read, the reading position nor the read status, which are measured on the template only (RG-75, RG-76, RG-158).

#### Scenario: An answer that comes while reading moves nothing
- **GIVEN** a fiche open and read to its middle, whose request waits
- **WHEN** a sync brings its answer
- **THEN** the answer is in its block, and the position shown, the scroll offset and the read status are unchanged

### Requirement: An answer is removed from the fiche, with the network
A block with an answer SHALL have one button « Retirer », that VoiceOver reads « Retirer la réponse à ta recherche » or « Retirer la comparaison », which asks « Retirer cette réponse ? » with « La fiche et ta note restent. Hippo ne refera pas cette demande tant que ta note la pose avec les mêmes mots. ». The request SHALL give the date of the answer shown, so that one the user has not read is never removed. Once the server answered `204` or `404` the answer SHALL leave the fiche, with the state of a request for the same words, and a sync be asked; without answer nothing changes and it is said. Offline the button SHALL be disabled with « Disponible avec le réseau ». A request without answer SHALL have no such button (RG-102, RG-158).

#### Scenario: A confirmed removal takes the answer away
- **GIVEN** the fiche of an item with an answered search and an answered comparison, and a server that answers `204`
- **WHEN** « Retirer » of « Cherché à ta demande » is pressed, then « Retirer » in the confirmation
- **THEN** the server received `DELETE /api/items/{item_id}/requests/web` with the date of this answer in `answered_at`, this block is no longer shown before any sync, and the comparison still is

#### Scenario: An answer that came meanwhile is not removed
- **GIVEN** the same fiche, and a server that holds a later answer and answers `404`
- **WHEN** the removal is confirmed
- **THEN** a sync is asked, and the later answer is shown

#### Scenario: The request for the words of a removed answer leaves with it
- **GIVEN** an answered search whose question waits again, in the same words
- **WHEN** its answer is removed
- **THEN** the whole block is gone before any sync

#### Scenario: Annuler keeps the answer
- **WHEN** « Retirer » is pressed, then « Annuler »
- **THEN** no request was sent and the answer is still shown

#### Scenario: A removal of an answer without network
- **GIVEN** in turn a server that does not answer the removal, and the sync state offline
- **WHEN** the removal is confirmed, then the fiche opened offline
- **THEN** « Retrait impossible : serveur injoignable. Réessaie avec le réseau. » is shown and the answer still is, then « Retirer » is disabled with « Disponible avec le réseau »

#### Scenario: A request that waits has nothing to remove
- **GIVEN** a request that waits, without a former answer
- **WHEN** the fiche is opened
- **THEN** its block has no « Retirer »

### Requirement: The capture note is changed from the fiche
The menu SHALL offer « Ma note » for every item, or « Le texte de la note » for a note item, and « Note de capture » and « Texte de la note » SHALL have « Modifier »; both open the sheet « Ma note », with « Annuler » and « Enregistrer », which behaves as the annotations sheet does: the last text written, a trimmed text, the question before losing changes, a text the iPhone could not keep said and left there. For a link or an image a blank text SHALL clear the note, and the four starters SHALL be offered unless the item is private or kept as a link (RG-125): no AI will read its note. The text of a note item SHALL NOT be saved blank. For an item kept from the AI, the sheet SHALL say « Un élément privé n'est jamais envoyé à l'IA, sa note non plus. » (RG-02, RG-03, RG-09, RG-12, RG-102, RG-158).

#### Scenario: A changed note is shown at once
- **GIVEN** a link with the note « à lire », offline
- **WHEN** « Modifier » is pressed, « à lire, cherche le prix » is typed and « Enregistrer » pressed
- **THEN** « Note de capture » shows « à lire, cherche le prix », a library search for `prix` finds the item, and the write is pending

#### Scenario: A first note is written from the menu
- **GIVEN** a link without note
- **WHEN** « Ma note » is chosen, « Cherche… » pressed, « le prix » typed and « Enregistrer » pressed
- **THEN** « Note de capture » shows « Cherche le prix »

#### Scenario: The text of a note cannot be saved blank
- **GIVEN** a note item
- **WHEN** its sheet is opened and its text emptied
- **THEN** « Enregistrer » is disabled, and no starter is shown

#### Scenario: A private item says that its note stays home
- **GIVEN** a private link with a note
- **WHEN** its sheet is opened
- **THEN** « Un élément privé n'est jamais envoyé à l'IA, sa note non plus. » is visible, and no starter is

#### Scenario: An item kept as a link promises nothing of its note
- **GIVEN** a public item kept as a link, with a note
- **WHEN** its sheet is opened
- **THEN** no starter is shown, and nothing says that the note will count at the next analysis

#### Scenario: Closing the note with changes asks first
- **GIVEN** the sheet with a changed text
- **WHEN** « Annuler » is pressed, then « Abandonner »
- **THEN** « Abandonner les modifications ? » was shown, nothing was written, and the sheet is closed

### Requirement: A changed note offers a new analysis, and starts none
Once a changed note is kept, with the network and for an analysed public item, the app SHALL ask « Relancer l'analyse avec cette note ? », say « La fiche sera remplacée et la lecture reprendra au début. », and offer « Cette nuit », « Maintenant, plein tarif » and « Plus tard ». Only the first two SHALL send something, once the server has the note. Otherwise nothing SHALL be asked, and the sheet SHALL have said « Ta note comptera à la prochaine analyse. », or, for an item in tonight's batch, « L'analyse de cette nuit est partie avec l'ancienne note. », or nothing for an item kept as a link. An unchanged note SHALL ask nothing (RG-26, RG-33, RG-62, RG-63, RG-102, RG-155).

#### Scenario: Cette nuit queues the item after its note
- **GIVEN** an analysed public link, and a server that answers
- **WHEN** its note is changed and « Cette nuit » chosen
- **THEN** the server received the note, then `POST /api/items/{id}/retry`, once each

#### Scenario: Maintenant analyses at once without a second question
- **WHEN** its note is changed and « Maintenant, plein tarif » chosen
- **THEN** the server received the note, then one `POST /api/items/{id}/analyze`, no other alert was shown, and a sync was asked after the answer

#### Scenario: Plus tard sends the note only
- **WHEN** its note is changed and « Plus tard » chosen
- **THEN** the server received the note, and neither `retry` nor `analyze`

#### Scenario: Nothing is asked where an analysis cannot be
- **GIVEN** in turn a private item, one kept as a link, one not analysed yet, one in tonight's batch, and an analysed one offline
- **WHEN** the note of each is changed
- **THEN** no question is asked and nothing but the note is sent

#### Scenario: The sheet and the requests log nothing
- **WHEN** a note is changed, the analysis asked, an answer shown, a site pressed and the answer removed, with a server that answers `500`
- **THEN** no console output holds a word of the note, a question, a sentence, a row, an address nor the name of a site
