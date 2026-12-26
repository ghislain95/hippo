# capture-screen Specification

## Purpose
The Capture sheet of the iPhone app and what becomes of a capture until its item arrives: its button, its three forms, the starters of its note, the checks made before anything is kept, the « À envoyer » block with its states and actions, and what the app says of a duplicate or a lost image. How a capture is queued and sent is `offline-writes`.

Terms used below: **the sheet** is the Capture sheet, opened by « Capturer »; **a capture to send** is a capture of the queue whose item the copy does not hold yet; **the block** is « À envoyer »; **the copy** is the app's local copy (`offline-cache`). Every scenario runs in jest on a real SQLite queue and copy, the photo picker, the file system and the clipboard being fakes at their native boundary.

## Requirements

### Requirement: The sheet captures one link, one note or one image
The sheet SHALL offer « Lien », « Note » and « Image », open on « Lien », and capture the visible form only; each form SHALL keep what was entered until the sheet closes. « Enregistrer » MUST be disabled while the visible form is not valid (RG-01, RG-02, RG-07).

#### Scenario: The sheet opens on Lien
- **WHEN** the sheet is opened
- **THEN** « Lien » is selected, its URL field is empty and « Enregistrer » is disabled

#### Scenario: Changing form keeps what was typed and captures the visible form
- **GIVEN** `https://example.com/a` typed in « Lien »
- **WHEN** « Note » is chosen, `Idée` is typed, « Lien » is shown again, then « Note », and « Enregistrer » is pressed
- **THEN** « Lien » still held `https://example.com/a`, and one capture was queued, the note `Idée`, without a URL nor a capture note

### Requirement: A link must be an http or https URL
The sheet SHALL accept as a link only an absolute `http` or `https` URL with a host once trimmed, its `%` escapes well formed outside the query, and otherwise say « Ce n'est pas un lien web. » under a field that is not blank, « Enregistrer » disabled (RG-02, RG-09).

#### Scenario: A text that is not a web link cannot be saved
- **WHEN** `ftp://example.com`, then `pas un lien`, then `https://example.com/100%`, is typed in « Lien »
- **THEN** « Ce n'est pas un lien web. » is shown each time and « Enregistrer » is disabled

#### Scenario: Spaces around a link are removed
- **WHEN** ` https://example.com/a ` is typed and « Enregistrer » is pressed
- **THEN** the queued capture's URL is `https://example.com/a`

### Requirement: « Coller » fills the link from the clipboard
« Coller » SHALL put the trimmed text of the clipboard, or its URL when it holds one without text, in the URL field, reading one content of the clipboard at most, and change nothing when it holds neither or iOS refuses to give it.

#### Scenario: A copied link is pasted
- **GIVEN** a clipboard holding `https://example.com/a`
- **WHEN** « Coller » is pressed
- **THEN** the URL field holds `https://example.com/a` and « Enregistrer » is enabled

#### Scenario: An empty clipboard changes nothing
- **GIVEN** `https://example.com/a` typed and an empty clipboard
- **WHEN** « Coller » is pressed
- **THEN** the URL field still holds `https://example.com/a`

#### Scenario: A URL alone is pasted too
- **GIVEN** a clipboard holding the URL `https://example.com/a` and no text
- **WHEN** « Coller » is pressed
- **THEN** the URL field holds `https://example.com/a`, and the content of the clipboard was read once

### Requirement: A note is its text, without a capture note
« Note » SHALL offer the text of the note only, no « Note (facultative) » field; a text blank once trimmed MUST NOT be saved (RG-02, RG-07, RG-09).

#### Scenario: A blank note cannot be saved
- **WHEN** spaces and line breaks only are typed in « Note »
- **THEN** « Enregistrer » is disabled

### Requirement: A link and an image take an optional capture note
« Lien » and « Image » SHALL offer « Note (facultative) », sent trimmed, and left out when blank (RG-03, RG-09).

#### Scenario: A blank capture note is left out
- **WHEN** a link is saved with the capture note `  `
- **THEN** the queued capture has no capture note

### Requirement: Privé is off at each capture
The sheet SHALL offer a « Privé » switch, off each time it opens, with « Un élément privé attend dans À trier et n'est jamais envoyé à l'IA. » (RG-10, RG-12).

#### Scenario: Privé is off again at the next capture
- **GIVEN** a note saved with « Privé » on
- **WHEN** the sheet is opened again
- **THEN** « Privé » is off, and the first capture was queued as private

### Requirement: An image comes from the photo library, one at a time
« Image » SHALL open the iOS photo picker, for one image, without asking any access to the photos; cancelled, the sheet SHALL offer « Choisir une photo »; a chosen image SHALL offer « Choisir une autre photo »; a photo iOS cannot give SHALL be said, and leave the one chosen before when that one can be saved (RG-01).

#### Scenario: Cancelling the picker offers to choose again
- **WHEN** « Image » is chosen and the picker is cancelled
- **THEN** « Choisir une photo » is shown and « Enregistrer » is disabled

#### Scenario: Another photo replaces the first
- **GIVEN** a chosen HEIC image
- **WHEN** « Choisir une autre photo » is pressed, a PNG image is chosen, and « Enregistrer » is pressed
- **THEN** one capture was queued, with the PNG image

#### Scenario: A photo that cannot be read is said
- **WHEN** the picker fails to give the chosen photo
- **THEN** « Photo illisible. Choisis-en une autre. » is shown and « Enregistrer » is disabled

#### Scenario: A photo that cannot be read leaves the one chosen before
- **GIVEN** a chosen HEIC image
- **WHEN** « Choisir une autre photo » is pressed and the picker fails to give the chosen photo
- **THEN** « Photo illisible. Choisis-en une autre. » is shown with the HEIC image, which « Enregistrer » can still save

### Requirement: The original image is kept, in four formats
The sheet SHALL keep the chosen image as the photo library holds it, never compressed nor converted, when it is a HEIC, PNG, WebP or JPEG, and show « Image · <format> · <size> »; any other format SHALL be refused with « Format non pris en charge : <format>. Hippo garde les photos JPEG, PNG, HEIC et WebP. » (RG-02, RG-38).

#### Scenario: A HEIC photo is kept as it is
- **WHEN** a HEIC photo of 2 500 000 bytes is chosen and saved
- **THEN** « Image · HEIC · 2,4 Mo » was shown, and the queued image holds the same bytes as the photo

#### Scenario: A GIF is refused
- **WHEN** a GIF image is chosen
- **THEN** « Format non pris en charge : GIF. Hippo garde les photos JPEG, PNG, HEIC et WebP. » is shown and « Enregistrer » is disabled

### Requirement: Sizes are checked before anything is queued
The sheet SHALL refuse an image over 20 × 1 048 576 bytes, measured on the file itself, a link or a note whose JSON body exceeds 1 048 576 bytes, an image's capture note over 1 048 576 bytes, and an image whose whole body would exceed 21 × 1 048 576 bytes; nothing SHALL be queued. Sizes SHALL read in megabytes of 1 048 576 bytes, one decimal rounded up (RG-02).

#### Scenario: An image of exactly 20 MB can be saved
- **WHEN** an image of 20 971 520 bytes is chosen
- **THEN** its caption ends with « 20,0 Mo » and « Enregistrer » is enabled

#### Scenario: An image one byte over 20 MB is refused
- **WHEN** an image of 20 971 521 bytes is chosen
- **THEN** « Image trop lourde : 20 Mo au plus. » is shown, its caption ends with « 20,1 Mo » and « Enregistrer » is disabled

#### Scenario: A note over 1 MB is refused
- **WHEN** a note of 1 100 000 bytes in UTF-8 is typed
- **THEN** « Texte trop long : 1,1 Mo, 1 Mo au plus. » is shown and « Enregistrer » is disabled

#### Scenario: An image and its note over the server's limit are refused together
- **GIVEN** an image of 20 971 520 bytes
- **WHEN** a capture note of 1 048 576 bytes is typed
- **THEN** « Texte trop long » is shown under the note and « Enregistrer » is disabled

### Requirement: « Enregistrer » closes the sheet at once
« Enregistrer » SHALL keep the capture on the iPhone, close the sheet without waiting for the network, and start the sending; a second press SHALL NOT make a second capture. While the capture is being kept, nothing in the sheet SHALL be changeable; when it cannot be kept, everything SHALL be again (RG-01, RG-06, RG-10).

#### Scenario: A capture without network closes the sheet
- **GIVEN** a server that does not answer
- **WHEN** a link is typed and « Enregistrer » is pressed twice
- **THEN** the sheet is closed, and the block shows one capture, « Pas encore envoyée »

#### Scenario: A capture that cannot be kept is said
- **GIVEN** an iPhone that refuses to write the capture
- **WHEN** « Enregistrer » is pressed
- **THEN** « Enregistrement impossible » is shown, the sheet stays open with what was typed, and nothing is sent

#### Scenario: Nothing can be changed while the capture is being kept
- **GIVEN** an iPhone slow to write a link, then refusing it
- **WHEN** « Enregistrer » is pressed
- **THEN** « Enregistrer », the forms, the fields, « Coller » and « Privé » are disabled until « Enregistrement impossible » is shown, then enabled, with what was typed

### Requirement: A started capture is not lost by a slip
Closing a sheet that holds a text or an image SHALL ask « Abandonner la capture ? », with « Abandonner » and « Continuer »; an empty sheet SHALL close at once.

#### Scenario: Annuler asks before dropping what was typed
- **GIVEN** a note being typed
- **WHEN** « Annuler » is pressed, then « Continuer », then « Annuler » and « Abandonner »
- **THEN** the note was still there after « Continuer », and the sheet is closed after « Abandonner » with nothing queued

#### Scenario: An empty sheet closes at once
- **WHEN** the sheet is opened and « Annuler » is pressed
- **THEN** the sheet is closed and nothing was asked

### Requirement: A photo chosen and not saved leaves no file
Once the sheet is closed, the app SHALL keep no file of a photo that was not saved (RG-92).

#### Scenario: An abandoned photo leaves no file
- **GIVEN** a chosen photo
- **WHEN** the capture is abandoned
- **THEN** no image file is left in the app's caches

### Requirement: The block lists the captures to send
The block SHALL show « À envoyer » with the number of captures to send, then one line each in the order they were made: the URL without its scheme, the first non-empty line of a note, or « Image · <format> · <size> »; then its state: « Pas encore envoyée · <time> », « Envoi… », « Envoyée », or « Refusée : » and the server's detail; a private capture SHALL say « Privée ». A news item kept from an edition that the copy still holds is told by its event instead, unless it was refused. Without any capture to show it MUST be absent (RG-06, RG-11, RG-125).

#### Scenario: Captures made without network are listed
- **GIVEN** a server that does not answer, a link captured at 9:38, then a private note at 9:40
- **WHEN** Aujourd'hui is shown
- **THEN** « À envoyer · 2 » is shown, the link without `https://` and « Pas encore envoyée · 09:38 », then the first line of the note, « Privée » and « pas encore envoyée · 09:40 »

#### Scenario: A capture being sent says so
- **GIVEN** a server that has received a capture and not answered yet
- **WHEN** the block is shown
- **THEN** its line says « Envoi… »

#### Scenario: No capture to send, no block
- **GIVEN** a queue without any capture
- **WHEN** Aujourd'hui, then the library, is shown
- **THEN** « À envoyer » is not visible

#### Scenario: A kept news item is told by its event, not by the block
- **GIVEN** a server that does not answer, and an article of the edition of the day kept
- **WHEN** Aujourd'hui is shown, then shown again once the copy holds that edition no more
- **THEN** « À envoyer » was absent, then shows the link of the article

### Requirement: A capture leaves the block when its item arrives
A capture the server accepted SHALL stay in the block, « Envoyée », until the copy holds its item, then leave it, never shown both as a line and as an item; it SHALL leave it at the latest at the end of the first successful sync started after the answer (RG-06).

#### Scenario: The line gives way to the card
- **GIVEN** a link captured, accepted with `201`, and a sync that brings its item
- **WHEN** the shelves, then « Tous les éléments », are shown
- **THEN** the block is absent and the list holds the item

#### Scenario: An accepted capture waits for the sync
- **GIVEN** a link accepted with `201` and syncs that fail
- **WHEN** Aujourd'hui is shown
- **THEN** its line says « Envoyée »

### Requirement: A line offers to copy and to remove
Touching a line SHALL offer « Copier le lien » for a link or « Copier le texte » for a note, nothing to copy for an image, and « Retirer », which removes the capture from the iPhone for good; « Retirer » MUST NOT be offered nor applied while the capture is being sent, nor once it is accepted. A removal the iPhone cannot write SHALL be said, « Retrait impossible », the capture being kept (RG-06).

#### Scenario: A refused note is copied, then removed
- **GIVEN** a refused note `Idée corrigée`
- **WHEN** its line is touched and « Copier le texte » chosen, then touched again and « Retirer » chosen
- **THEN** the clipboard holds `Idée corrigée`, the block is absent, and no later replay sends the note

#### Scenario: A removed image leaves no file
- **GIVEN** an image captured without network
- **WHEN** its line is touched and « Retirer » chosen
- **THEN** nothing to copy was offered, the block is absent, and its image file is gone

#### Scenario: A capture whose sending started meanwhile is not removed
- **GIVEN** the choices of a waiting link shown, then its sending started
- **WHEN** « Retirer » is chosen
- **THEN** the capture is still in the block, « Envoi… »

#### Scenario: A removal that fails is said
- **GIVEN** a waiting link and an iPhone that refuses to write
- **WHEN** « Retirer » is chosen
- **THEN** « Retrait impossible » is shown and the capture is still in the block

### Requirement: A refused capture says why
A refused capture SHALL show the server's detail as it is, else « Le serveur a refusé cette capture (HTTP <status>). », and stay until removed; it MUST NOT be sent again (RG-06).

#### Scenario: A refusal shows the server's reason
- **GIVEN** a server that answers a link `400 invalid-url` with the detail `L'URL n'est pas valide.`
- **WHEN** the block is shown, then a sync succeeds
- **THEN** the line says « Refusée : L'URL n'est pas valide. », and the server received the link once

#### Scenario: A refusal without a reason gives its status
- **GIVEN** a server that answers a note `404` with a body that is not a problem
- **WHEN** the block is shown
- **THEN** the line says « Refusée : Le serveur a refusé cette capture (HTTP 404). »

### Requirement: A duplicate link is said once
When a link is answered `200` at its very first sending, or with an item older than the capture as the copy knew it, the app SHALL say once « Déjà dans Hippo » and « Ce lien était déjà enregistré. », adding « Ta note lui a été ajoutée. » when a capture note was sent and « Il est maintenant privé. » when it was captured private; « Ouvrir » SHALL open the item, and be offered only when the copy holds it and no sheet is open (RG-04, RG-15).

#### Scenario: A duplicate is said and opened
- **GIVEN** a copy holding the item of `https://example.com/a`
- **WHEN** that link is captured with a note, the server answers `200` with the item, and « Ouvrir » is pressed
- **THEN** « Déjà dans Hippo » and « Ce lien était déjà enregistré. Ta note lui a été ajoutée. » were shown once, and the item's fiche is shown

#### Scenario: A duplicate the copy lacks has no Ouvrir
- **GIVEN** a copy without the item of the link
- **WHEN** the first sending of the link is answered `200`
- **THEN** « Déjà dans Hippo » is shown without « Ouvrir »

#### Scenario: A duplicate said over a sheet has no Ouvrir, and leaves what is typed there
- **GIVEN** a copy holding the item of `https://example.com/a`, that link captured again, and the sheet opened anew with another link typed
- **WHEN** the sending is answered `200` with the item
- **THEN** « Déjà dans Hippo » is shown without « Ouvrir », and the sheet still holds the other link

#### Scenario: A capture sent again is not called a duplicate
- **GIVEN** a link whose first sending got no answer
- **WHEN** it is sent again and answered `200` with the item that first sending created
- **THEN** « Déjà dans Hippo » is not shown

#### Scenario: A duplicate captured without network is said too
- **GIVEN** a copy holding the item of `https://example.com/a`, and that link captured again without network, its first sending failing
- **WHEN** it is sent again and answered `200` with that item
- **THEN** « Déjà dans Hippo » is shown once

#### Scenario: A capture cut by the end of the app is not called a duplicate
- **GIVEN** a link whose first sending started, then the app was killed
- **WHEN** the app is opened again and the sending is answered `200`
- **THEN** « Déjà dans Hippo » is not shown

### Requirement: A lost image is said once
When iOS deleted the image of a capture to send, the app SHALL remove the capture and say once « Une image n'a pas pu partir », « iOS a fait de la place et l'a effacée avant l'envoi. Elle est toujours dans Photos : capture-la de nouveau. » (RG-06, RG-92).

#### Scenario: An image deleted by iOS is said
- **GIVEN** an image captured without network, its file then deleted
- **WHEN** the app is opened again
- **THEN** « Une image n'a pas pu partir » is shown once, the block is absent and nothing was sent for it

### Requirement: The capture logs nothing
No log line of the app SHALL hold a captured URL, text, note, file name, capture id nor the token, when capturing, sending, refusing or failing (ADR-0027).

#### Scenario: A capture leaves no trace in the logs
- **GIVEN** a private note `marker-note`, a link `https://marker.example/a` and an image whose file is named `marker.heic`, and a server that answers `500`, then `400`
- **WHEN** they are captured and the replay runs
- **THEN** no console output holds `marker`, a capture id nor the token

### Requirement: What became of a capture is said once the sheet is closed
Once « Enregistrer » has closed the sheet, the app SHALL say, above the tabs and to VoiceOver, what became of the capture: « Enregistré. Hippo le range dans la nuit. » when the server accepted it, « Enregistré. Privé : il attend dans À trier. » when it is private, « Hippo a refusé cette capture. La raison est dans « À envoyer ». » when it was refused. Without an answer 1.5 seconds after it was kept, it SHALL say « Envoi en cours… » while the capture is being sent, « Gardé sur l'iPhone. Il partira dès que possible. » when it is not, and nothing when it was taken back. It MUST NOT say that Hippo has a capture the server has not accepted. After « Envoi en cours… », a refusal of that sending SHALL be said by its message, its end without an answer SHALL be said by « Gardé sur l'iPhone. Il partira dès que possible. », and an acceptance SHALL add nothing. A link answered as already in Hippo SHALL be said by « Déjà dans Hippo » alone, and a sending made later SHALL NOT be said again. A touch on the message SHALL close it (RG-01, RG-04, RG-06, RG-12).

#### Scenario: A capture the server accepts is said
- **GIVEN** a server that accepts captures
- **WHEN** a link is saved
- **THEN** « Enregistré. Hippo le range dans la nuit. » is shown once and announced, after the sheet is closed

#### Scenario: A private capture is said without the filing of the night
- **GIVEN** a server that accepts captures
- **WHEN** a note is saved with « Privé » on
- **THEN** « Enregistré. Privé : il attend dans À trier. » is shown, and « Hippo le range dans la nuit » is not

#### Scenario: A capture without answer is said kept on the iPhone
- **GIVEN** a server out of reach
- **WHEN** a link is saved, and the server answers one minute later
- **THEN** « Gardé sur l'iPhone. Il partira dès que possible. » was shown 1.5 seconds after it was kept, and nothing more is said once it is sent

#### Scenario: A photo still being sent is said so
- **GIVEN** a server that takes three seconds to accept a photo
- **WHEN** a photo is saved
- **THEN** « Envoi en cours… » is shown 1.5 seconds after it was kept, « Gardé sur l'iPhone » is not, and nothing more is said once it is accepted

#### Scenario: A photo refused after a while sends to its reason
- **GIVEN** a server that takes three seconds to refuse a photo with `413`
- **WHEN** a photo is saved
- **THEN** « Envoi en cours… » is shown, then « Hippo a refusé cette capture. La raison est dans « À envoyer ». »

#### Scenario: A sending that ends without answer is said kept on the iPhone
- **GIVEN** a server that does not answer
- **WHEN** a link is saved, its request is given up 15 seconds later, and the server accepts the next one
- **THEN** « Envoi en cours… » is shown 1.5 seconds after it was kept, then « Gardé sur l'iPhone. Il partira dès que possible. » once the request is given up, and nothing more is said

#### Scenario: A capture taken back at once is not said kept
- **GIVEN** a server out of reach
- **WHEN** a link is saved, then taken back from « À envoyer » one second later
- **THEN** nothing is said of it

#### Scenario: A refused capture sends to its reason
- **GIVEN** a server that refuses captures with `400`
- **WHEN** a link is saved
- **THEN** « Hippo a refusé cette capture. La raison est dans « À envoyer ». » is shown, and the block shows the reason

#### Scenario: A duplicate has one message only
- **GIVEN** a copy holding the item of `https://example.com/a`, and a server that answers `200` with it
- **WHEN** that link is saved
- **THEN** « Déjà dans Hippo » is shown, and « Enregistré » is not

#### Scenario: Two captures in a row have each their message
- **GIVEN** a server that accepts captures
- **WHEN** a link is saved, then a private note
- **THEN** the message of the note takes the place of the one of the link

### Requirement: The photo chosen is shown whole
« Image » SHALL show the whole photo chosen, never cropped, above « Image · <format> · <size> », so that a wrong choice is seen before « Enregistrer »; the photo SHALL be hidden from VoiceOver, which reads its format and its size (RG-01, RG-38).

#### Scenario: A tall screenshot is seen whole
- **WHEN** a PNG image three times taller than wide is chosen
- **THEN** it is shown whole, above « Image · PNG » and its size, and VoiceOver reads the format and the size only

### Requirement: Four starters help to write the capture note
Under « Note (facultative) », « Lien » and « Image » SHALL offer « Cherche… », « Compare avec… », « Surtout… » and « Sans… ». Touching one SHALL add « Cherche », « Compare avec », « Surtout » or « Sans » and a space at the end of the note, on a new line when it holds a text already, and put the cursor there; the note stays free. The starters SHALL be hidden while « Privé » is on, nothing of the note being taken away. The empty field SHALL ask why the item is kept, and say that the AI takes the note into account only while « Privé » is off. « Note » SHALL offer none (RG-03, RG-07, RG-12, RG-158).

#### Scenario: A starter begins the note
- **GIVEN** the form of a link with an empty note
- **WHEN** « Compare avec… » is pressed
- **THEN** the note is « Compare avec », then a space, and its field has the focus

#### Scenario: A starter goes on a new line
- **GIVEN** the form of an image with the note « pour le salon »
- **WHEN** « Cherche… » is pressed
- **THEN** the note is « pour le salon », a line break, « Cherche », then a space

#### Scenario: A private capture offers no starter
- **GIVEN** the form of a link with the note « Cherche le prix »
- **WHEN** « Privé » is switched on, then off
- **THEN** the starters are hidden, then shown, and the note is unchanged; the empty field says that the AI takes the note into account only while the starters show

#### Scenario: A note offers no starter
- **WHEN** « Note » is chosen
- **THEN** no starter is shown

#### Scenario: Each starter that asks is a request for Hippo
- **GIVEN** a link analysed with a note begun by « Cherche… », and one by « Compare avec… », each followed by « Parlotte »
- **WHEN** each response gives the request that the note asks
- **THEN** each request is kept
