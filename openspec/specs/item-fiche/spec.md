# item-fiche Specification

## Purpose
The fiche screen of the iPhone app: what an item shows (header, notices, the template of its fiche or the reason it has none, code blocks, annotations, capture note, original, image), how its reading is recorded, and every action of its menu, with its confirmation and its behaviour without network (E5-04).

Terms used below: **the copy** is the app's local copy (`offline-cache`); **the queue** is its local queue of writes (`offline-writes`); an item **has a fiche** once analysed, its fiche kept while a new analysis is queued; **offline** is the sync state « offline »; **without network**, every request fails before reaching the server, which records none. The fiches are the examples of `docs/prompt/schemas/examples/`. Every scenario runs in jest on the real routes, with a real SQLite copy and queue filled by fake sync pages, the server's answers to the writes scripted at the generated API client; nothing mocks SQLite.

## Requirements

### Requirement: The fiche shows what the item is
The fiche SHALL show, above its content, the category dot and path « Racine › Sous-catégorie » when the copy holds the category, the title, the line « site · type · N min » without orphan separator, the tags by name, a pin when pinned and a lock when private, all as they stand with the pending writes (RG-11, RG-59, RG-77, RG-102).

#### Scenario: The header tells what the item is
- **GIVEN** a pinned link of spring.io in Dev › Java & Spring, of type Article technique, 8 minutes, tagged `java` and `spring-boot`, with the `tech_article` example fiche
- **WHEN** its fiche is opened
- **THEN** « Dev › Java & Spring », its title, « spring.io · Article technique · 8 min », `java`, `spring-boot` and « Épinglé » are visible

#### Scenario: A private item shows its lock
- **GIVEN** a private note with the `generic` example fiche
- **WHEN** its fiche is opened
- **THEN** « Privé » is visible next to its title

### Requirement: The tech_article template shows every part of its fiche
A fiche of template `tech_article` SHALL show its TL;DR, « Ce qui change », its versions as badges, its detail sections with their code, « Pièges » and « Liens », each list in its order, an empty list without its heading, and every text as written (RG-40, RG-41, RG-43, ADR-0011).

#### Scenario: A tech_article fiche is shown whole
- **GIVEN** an item whose fiche is the `tech_article` example
- **WHEN** its fiche is opened
- **THEN** every text of the fiche is visible, « Spring Boot 3.2 » and « Java 21 » are badges, and `spring.threads.virtual.enabled=true` is in a code block

#### Scenario: An empty list of a tech_article has no heading
- **GIVEN** the `tech_article` example with no pitfall and no link
- **WHEN** its fiche is opened
- **THEN** neither « Pièges » nor « Liens » is visible

### Requirement: The tutorial template shows every part of its fiche
A fiche of template `tutorial` SHALL show « Objectif », « Prérequis », the « Étapes » numbered and all expanded with their code, « Résultat attendu » when there is one, and « Dépannage », every text as written (RG-40, RG-41, RG-43, ADR-0011).

#### Scenario: A tutorial fiche is shown whole
- **GIVEN** an item whose fiche is the `tutorial` example
- **WHEN** its fiche is opened
- **THEN** every text of the fiche is visible, the steps are numbered 1 and 2, and the YAML of the first step is in a code block with its indentation

#### Scenario: A tutorial without expected result has no such heading
- **GIVEN** the `tutorial` example with `expected_result` null
- **WHEN** its fiche is opened
- **THEN** « Résultat attendu » is not visible

### Requirement: The generic template shows every part of its fiche
A fiche of template `generic` SHALL show its summary, its sections with their code, and « Points clés », every text as written (RG-40, RG-41, RG-43, ADR-0011).

#### Scenario: A generic fiche is shown whole
- **GIVEN** an item whose fiche is the `generic` example
- **WHEN** its fiche is opened
- **THEN** every text of the fiche is visible, and « Points clés » comes after the sections

### Requirement: Any other fiche falls back without hiding anything
A fiche whose template has no template in the app, or that the app cannot read as its template, SHALL be shown by the fallback: every string and number of the fiche in its order, its code blocks as code blocks; nothing of the fiche is ever hidden (RG-41, ADR-0011).

#### Scenario: A recipe fiche is shown by the fallback
- **GIVEN** an item whose fiche is the `recipe` example
- **WHEN** its fiche is opened
- **THEN** every string and number of the fiche is visible, in its order

#### Scenario: A fiche the app cannot read is shown by the fallback
- **GIVEN** an item whose fiche says `tech_article` but whose `details` is a text instead of a list
- **WHEN** its fiche is opened
- **THEN** every string of the fiche is visible and the screen shows no error

### Requirement: Inline formatting is shown without its marks
The texts of a fiche SHALL show `**bold**` in bold and `` `code` `` in monospace, without the asterisks and backquotes; any other character, a lone mark included, SHALL be shown as written (RG-40, RG-41).

#### Scenario: Bold and inline code lose their marks only
- **GIVEN** a fiche text « Il faut **Java 21** dans `application.properties`, pas `*` seul. »
- **WHEN** its fiche is opened
- **THEN** « Java 21 » is bold, « application.properties » and « * » are monospace, and no `**` nor backquote is visible

### Requirement: A code block is verbatim and copyable
A code block SHALL show its language, its code verbatim in monospace (spaces, tabs and line breaks kept, long lines scrolled sideways, never wrapped), its caption below, and « Copier », which puts the exact code in the clipboard and reads « Copié » for 2 seconds; its code SHALL be selectable (RG-41).

#### Scenario: A code block keeps its code verbatim
- **GIVEN** a code block in `yaml` with two-space indents, a tab, a line of 300 characters and a caption
- **WHEN** its fiche is opened
- **THEN** « yaml », the code exactly as stored and the caption are visible, and the code is not wrapped

#### Scenario: Copier copies the exact code
- **GIVEN** a fiche with a code block
- **WHEN** « Copier » is pressed, then 2 seconds pass
- **THEN** the clipboard received the exact code, « Copié » was shown, then « Copier » again

### Requirement: The fiche shows its notices
The fiche SHALL show « Contenu partiel » with the AI's reason and « Ouvre l'original pour la suite. » when its content is not complete; « Contenu tronqué » when it was cut; « Réanalyse prévue cette nuit » while a new analysis of an item with a fiche is queued; « Privé · jamais envoyé à l'IA » for a private item (RG-12, RG-24, RG-36, RG-37).

#### Scenario: A partial content is said with its reason
- **GIVEN** an analysed item whose `content_ok` is false with the reason « Seule l'introduction était lisible. »
- **WHEN** its fiche is opened
- **THEN** « Contenu partiel », « Seule l'introduction était lisible. » and « Ouvre l'original pour la suite. » are visible

#### Scenario: A truncated content is said
- **GIVEN** an analysed item whose content was truncated
- **WHEN** its fiche is opened
- **THEN** « Contenu tronqué » and « La page était trop longue : sa fin n'a pas été lue. » are visible

#### Scenario: A queued reanalysis keeps the fiche and says so
- **GIVEN** an item with a fiche, queued again for analysis
- **WHEN** its fiche is opened
- **THEN** its fiche, « Réanalyse prévue cette nuit » and « Cette fiche reste affichée jusque-là. » are visible

#### Scenario: A private item with a fiche says it is never sent
- **GIVEN** a private item that kept its fiche
- **WHEN** its fiche is opened
- **THEN** its fiche and « Privé · jamais envoyé à l'IA » are visible

### Requirement: An item without fiche says why
An item without fiche SHALL show, instead of a template: « Fiche prévue cette nuit » when it waits for the nightly analysis; « Lecture de la page en cours… » while its content is extracted; « Analyse en cours cette nuit » once in tonight's batch; for a private item, that it will have no fiche; for a failed item, « Analyse en échec » with its reason (RG-12, RG-13, RG-33, RG-35, RG-36).

#### Scenario: Each pending status says why there is no fiche
- **GIVEN** items without fiche at `extracted`, `queued` and `submitted`
- **WHEN** each is opened
- **THEN** they show « Fiche prévue cette nuit · Hippo analyse les éléments capturés pendant la nuit. », « Lecture de la page en cours… » and « Analyse en cours cette nuit »

#### Scenario: A private item without fiche says it will have none
- **GIVEN** a private link without fiche
- **WHEN** it is opened
- **THEN** « Privé · jamais envoyé à l'IA » and « Cet élément n'aura pas de fiche : il reste lisible et cherchable. » are visible

#### Scenario: A failed item says its reason
- **GIVEN** failed items whose last errors are `too_long`, `invalid_response`, `request_errored` and `storage_failed`
- **WHEN** each is opened
- **THEN** « Analyse en échec » comes with « Fiche trop longue », « Réponse de l'IA refusée », « Erreur du service d'analyse » and « Enregistrement impossible »

### Requirement: A failed item can be queued again or analysed now
A failed item that is not private SHALL offer « Relancer cette nuit », which sends `POST /api/items/{id}/retry` without confirmation, and « Analyser maintenant · plein tarif », which asks the confirmation of the immediate analysis first; both SHALL be absent for a private item and greyed with « Disponible avec le réseau » offline (RG-12, RG-14, RG-33, RG-35).

#### Scenario: Relancer cette nuit queues the item without confirmation
- **GIVEN** a failed public item, and a server that answers the retry with the item queued
- **WHEN** « Relancer cette nuit » is pressed
- **THEN** the server received `POST /api/items/{id}/retry`, no alert was shown, and a sync was requested after the answer

#### Scenario: A private failed item offers neither
- **GIVEN** a failed private item
- **WHEN** it is opened
- **THEN** neither « Relancer cette nuit » nor « Analyser maintenant · plein tarif » is visible, and no request was sent

#### Scenario: Offline the failed item's buttons wait for the network
- **GIVEN** a failed public item, and the sync state offline
- **WHEN** it is opened
- **THEN** both buttons are disabled with « Disponible avec le réseau », and pressing them sends nothing

### Requirement: Opening a fiche to read starts its reading
Opening an item « À lire » that has a fiche SHALL record the position 0, so that it becomes « En cours »; opening an item « En cours » or « Lu » SHALL record nothing at opening; opening an item without fiche SHALL never record a position (RG-75, RG-76).

#### Scenario: Opening a fiche to read puts it in progress
- **GIVEN** an item to read with a fiche
- **WHEN** its fiche is opened
- **THEN** the server received `PUT /api/items/{id}/progress` with `{"read_progress":0}`, and its card in the library reads « En cours »

#### Scenario: Opening a fiche in progress or read records nothing
- **GIVEN** an item in progress at 40 % and a read item, both with a fiche
- **WHEN** each is opened and left without scrolling
- **THEN** no progress request was sent for them

#### Scenario: Opening an item without fiche records nothing
- **GIVEN** an item to read without fiche
- **WHEN** it is opened and left
- **THEN** no progress request was sent and it is still to read

### Requirement: The position is measured on the template only
The position SHALL be how far the top of the visible area went from the top of the content towards the point where the end of the template shows, from 0 to 1; what lies below the template (annotations, capture note, original) MUST NOT count; a progress bar under the navigation bar SHALL show it (RG-75, RG-76).

#### Scenario: Scrolling to the end of the template is the whole fiche
- **GIVEN** a fiche whose template ends 3 000 points down a content of 4 000, in a visible area of 800
- **WHEN** it is scrolled to 1 100, then to 2 200, then to 3 200
- **THEN** the progress bar shows 50 %, then 100 %, then 100 %

### Requirement: The position is recorded while reading and when leaving
While a fiche is shown, its position SHALL be recorded every 5 seconds when it changed by 1 % or more since the last one recorded, at once when it reaches 95 %, and when the fiche is left; an item read stays read when its position goes back (RG-75, RG-76).

#### Scenario: The position is recorded every five seconds while it changes
- **GIVEN** an item in progress at 10 % with a fiche, opened
- **WHEN** it is scrolled to 40 %, 5 seconds pass, then 5 more seconds pass without scrolling
- **THEN** the server received one progress request with `{"read_progress":0.4}` and no other

#### Scenario: Leaving the fiche records its position
- **GIVEN** an item in progress with a fiche, opened and scrolled to 62 %
- **WHEN** the back button is pressed before 5 seconds
- **THEN** the server received `{"read_progress":0.62}`, and the library card reads « 62 % »

#### Scenario: Reaching 95 % reads the fiche at once
- **GIVEN** an item in progress with a fiche, opened
- **WHEN** it is scrolled to 96 %
- **THEN** the server received `{"read_progress":0.96}` before 5 seconds passed, and « Lu ✓ » is visible below the template

#### Scenario: A fiche whose end shows without scrolling is read when left
- **GIVEN** an item to read whose template ends within the visible area
- **WHEN** its fiche is opened, then left
- **THEN** the server received `{"read_progress":0}` then `{"read_progress":1}`, and the item is read

#### Scenario: A read item stays read when scrolled back
- **GIVEN** a read item with a fiche, opened at its end
- **WHEN** it is scrolled back to 30 % and left
- **THEN** the server received `{"read_progress":0.3}` and its card still reads « Lu »

### Requirement: The read status can be forced from the menu
The menu SHALL offer « Marquer comme lu » for an item not read and « Marquer comme non lu » for a read item, with or without fiche; forcing « Non lu » while the fiche is shown SHALL stop recording its position until the fiche is opened again (RG-75, RG-76).

#### Scenario: Marquer comme lu reads the item
- **GIVEN** an item in progress at 40 % with a fiche
- **WHEN** « Marquer comme lu » is chosen
- **THEN** the server received `{"read_status":"read"}` and « Lu ✓ » is visible

#### Scenario: Marquer comme non lu stops the recording until the fiche is opened again
- **GIVEN** a read item with a fiche, opened
- **WHEN** « Marquer comme non lu » is chosen, the fiche is scrolled to 50 % and left, then opened again
- **THEN** the server received `{"read_status":"to_read"}`, then no position until the second opening, which sent `{"read_progress":0}`

#### Scenario: An item without fiche changes its status only by the gesture
- **GIVEN** an item to read without fiche
- **WHEN** « Marquer comme lu » is chosen
- **THEN** the server received `{"read_status":"read"}` only, and its card reads « Lu »

### Requirement: Reopening a fiche in progress offers to resume
Opening a fiche « En cours » whose position is 1 % or more SHALL show a floating « Reprendre à N % », which scrolls the fiche to that position; its ✕, or any scroll by the user, SHALL remove it (RG-76).

#### Scenario: Reprendre scrolls to the position
- **GIVEN** an item in progress at 40 % with a fiche
- **WHEN** its fiche is opened and « Reprendre à 40 % » is pressed
- **THEN** the fiche is scrolled to 40 % and the offer is gone

#### Scenario: The offer goes with its ✕ or a scroll
- **GIVEN** an item in progress at 40 % opened twice
- **WHEN** the ✕ of the offer is pressed the first time, and the fiche is scrolled the second time
- **THEN** the offer is gone both times, and the fiche was not moved to 40 %

### Requirement: The pin is set and removed from the fiche
The pin button of the header and « Épingler » / « Ne plus épingler » of the menu SHALL pin or unpin the item at once, with or without network (RG-77, RG-102).

#### Scenario: Épingler pins the item at once
- **GIVEN** an item not pinned, and a server that answers the write
- **WHEN** « Épingler » is chosen
- **THEN** the pin is shown, the server received `PATCH /api/items/{id}` with `{"is_pinned":true}`, and the menu now offers « Ne plus épingler »

### Requirement: Annotations are written from the fiche
The fiche SHALL show « Mes annotations » with their text and « Modifier », or « ＋ Ajouter une annotation » without any; « Annoter » and both open the annotations sheet, whose « Enregistrer » saves the text trimmed, a blank text clearing them; closing it with changes SHALL ask « Abandonner les modifications ? » (RG-09, RG-78, RG-102).

#### Scenario: Saved annotations are shown and searchable at once
- **GIVEN** an item without annotations, offline
- **WHEN** « ＋ Ajouter une annotation » is pressed, « \n À relire avant la migration. \n » is typed and « Enregistrer » pressed
- **THEN** « Mes annotations » shows « À relire avant la migration. », and a library search for `migration` finds the item

#### Scenario: Emptying the text clears the annotations
- **GIVEN** an item with annotations, and a server that answers the write
- **WHEN** « Modifier » is pressed, the text is emptied and « Enregistrer » pressed
- **THEN** the server received `{"annotations":null}` and « ＋ Ajouter une annotation » is visible

#### Scenario: Closing with changes asks to abandon them
- **GIVEN** the annotations sheet with a changed text
- **WHEN** « Annuler » is pressed, then « Abandonner »
- **THEN** « Abandonner les modifications ? » was shown, nothing was saved, and the sheet is closed

#### Scenario: Closing without changes asks nothing
- **GIVEN** the annotations sheet with its text unchanged
- **WHEN** « Annuler » is pressed
- **THEN** no alert was shown and the sheet is closed

### Requirement: The Corriger sheet corrects the category, the type and the tags
« Corriger… » SHALL open the sheet « Corriger » with the rows Catégorie, Type and Tags showing their current value; each opens its choice; « OK » writes each changed field alone, with or without network, and « Annuler » writes nothing. The sheet SHALL open for any item of the copy by its id (RG-58, RG-60, RG-73, RG-102).

#### Scenario: Corriger shows the current values
- **GIVEN** an item in Dev › Java & Spring, of type Article technique, tagged `java`
- **WHEN** « Corriger… » is chosen
- **THEN** the sheet shows « Java & Spring », « Article technique » and `java`

#### Scenario: OK writes only the field that changed
- **GIVEN** the Corriger sheet of an item in Dev
- **WHEN** the category Cuisine is chosen and « OK » pressed
- **THEN** the server received exactly one `PATCH /api/items/{id}` with `{"category_id":<Cuisine>}`, and the fiche shows « Cuisine »

#### Scenario: Two changed fields are written apart
- **GIVEN** the Corriger sheet of an item
- **WHEN** another type and another category are chosen and « OK » pressed
- **THEN** the server received two `PATCH /api/items/{id}`, one with `content_type` only and one with `category_id` only

#### Scenario: À trier comes first and clears the category
- **GIVEN** the Corriger sheet of an item in Dev
- **WHEN** the category choice is opened, « À trier » chosen and « OK » pressed
- **THEN** « À trier » was the first choice, and the server received `{"category_id":null}`

#### Scenario: A proposed category is marked and can be chosen
- **GIVEN** a proposed category Kubernetes in the copy
- **WHEN** the category choice is opened and Kubernetes chosen
- **THEN** it carried « Proposée », « Une correction n'est jamais défaite par une réanalyse. » was visible, and « OK » sends it

#### Scenario: The type choice lists the types with their proposals
- **GIVEN** a copy holding the 7 starting types and a proposed type Guide vidéo
- **WHEN** the type choice is opened
- **THEN** the 8 types are listed, Guide vidéo with « Proposé »

#### Scenario: Annuler and an unchanged value write nothing
- **GIVEN** the Corriger sheet of an item
- **WHEN** a category is chosen and « Annuler » pressed, then the sheet is opened again and « OK » pressed without change
- **THEN** no write was sent nor queued

#### Scenario: The sheet opens by an item id
- **GIVEN** an item of the copy and an id the copy does not hold
- **WHEN** the Corriger sheet is opened by the item's id, then by the unknown id
- **THEN** the first shows the item's values, the second « Cet élément n'est plus dans ta bibliothèque. »

### Requirement: Tags are chosen normalised and five at most
The tags choice SHALL show the item's tags with ✕, « Ajouter un tag », the help « 5 tags au plus. Écrits en minuscules, avec des tirets. », and « Tags existants » with their counts, filtered while typing; a typed tag SHALL be normalised as RG-58 says; a tag that stays invalid, a duplicate, or a sixth tag SHALL NOT be added (RG-58, RG-60).

#### Scenario: A typed tag is normalised
- **GIVEN** the tags choice of an item tagged `java`
- **WHEN** « Spring Boot » is added and « OK » pressed in the sheet
- **THEN** `spring-boot` is shown, and the server received `{"tags":["java","spring-boot"]}`

#### Scenario: An invalid, duplicate or sixth tag is not added
- **GIVEN** the tags choice of an item with five tags, one of them `java`
- **WHEN** « Java », « c++ » and « rust » are typed in turn
- **THEN** none can be added and the item keeps its five tags

#### Scenario: Existing tags are filtered while typing
- **GIVEN** the tags `kubernetes` (3 items), `kotlin` (1) and `java` (2) in the copy
- **WHEN** `k` is typed in the tags choice
- **THEN** « Tags existants » lists `kubernetes` with 3 and `kotlin` with 1, not `java`

### Requirement: A reanalysis is asked from the menu, its price said
For an analysed public item, the menu SHALL offer « Réanalyser cette nuit · Tarif du batch », which sends `retry` without confirmation, and « Réanalyser maintenant · Plein tarif », which sends `analyze` only after the confirmation that says its price; `analyze` is never sent again by itself (RG-33, RG-35, RG-36, RG-62, RG-63, RG-81).

#### Scenario: Réanalyser cette nuit queues the item without confirmation
- **GIVEN** an analysed public item, and a server that answers the retry
- **WHEN** « Réanalyser cette nuit » is chosen, and the sync after it answers the item queued
- **THEN** the server received `POST /api/items/{id}/retry`, no alert was shown, and « Réanalyse prévue cette nuit » is visible

#### Scenario: Réanalyser maintenant asks first and says the price
- **GIVEN** an analysed public item
- **WHEN** « Réanalyser maintenant » is chosen, then « Annuler »
- **THEN** « Réanalyser maintenant ? » with « L'analyse part tout de suite, au plein tarif, environ deux fois le prix de la nuit. La fiche sera remplacée et la lecture reprendra au début. Tes corrections et annotations sont gardées. » was shown, and no request was sent

#### Scenario: A confirmed analysis is sent once and followed by a sync
- **GIVEN** an analysed public item, and a server whose answer to `analyze` is held
- **WHEN** « Réanalyser maintenant » is chosen and « Réanalyser » pressed, then the answer is released
- **THEN** « Analyse en cours… » was visible while held, the server received one `POST /api/items/{id}/analyze`, and a sync was requested after the answer

#### Scenario: A refused analysis is said
- **GIVEN** a server that answers `analyze` with `409 analysis-busy`, then `409 budget-exceeded`, then `503 analysis-unavailable`
- **WHEN** the analysis is confirmed three times
- **THEN** « Une analyse est déjà en cours, réessaie plus tard. », « Budget du mois atteint. » and « Service d'analyse indisponible, rien n'a changé. » were shown in turn

#### Scenario: An analysis without answer is never sent again
- **GIVEN** a server that does not answer `analyze`
- **WHEN** the analysis is confirmed and its time runs out
- **THEN** the server received exactly one `analyze`, an alert said so, and a sync was requested

### Requirement: The menu offers an analysis only where the server accepts one
The menu SHALL offer no reanalysis for a private item, an item whose content is still extracted, an item in tonight's batch, or an item whose new analysis is already queued (RG-12, RG-14, RG-33, RG-36).

#### Scenario: A private item offers no reanalysis
- **GIVEN** a private item that kept its fiche
- **WHEN** its menu is read
- **THEN** neither « Réanalyser cette nuit » nor « Réanalyser maintenant » is offered, and no request reached `analyze` nor `retry`

#### Scenario: An item already on its way offers no reanalysis
- **GIVEN** items at `queued`, at `submitted`, and with a fiche and a reanalysis queued
- **WHEN** their menus are read
- **THEN** none offers a reanalysis

### Requirement: An item is deleted after a confirmation, with the network
« Supprimer » SHALL ask « Supprimer cet élément ? » with « La fiche, le contenu extrait et les images sont supprimés pour de bon. »; once the server answered, the item SHALL leave the copy at once, its pending writes dropped, and the screen go back; without answer nothing changes and it is said (RG-79, RG-102).

#### Scenario: A confirmed deletion removes the item at once
- **GIVEN** an item opened from the library, and a server that answers the deletion with `204`
- **WHEN** « Supprimer » is chosen and « Supprimer » pressed
- **THEN** the server received `DELETE /api/items/{id}`, the library is shown again, and the item is no longer listed before any sync

#### Scenario: Annuler keeps the item
- **WHEN** « Supprimer » is chosen and « Annuler » pressed
- **THEN** no request was sent and the fiche is still shown

#### Scenario: A deletion without answer is said and changes nothing
- **GIVEN** a server that does not answer
- **WHEN** the deletion is confirmed
- **THEN** « Suppression impossible : serveur injoignable. Réessaie avec le réseau. » is shown and the fiche is still shown

### Requirement: Offline the fiche says what waits and what needs the network
With the sync state offline, the fiche SHALL show « Hors ligne · N modifications en attente » under its title when the item has pending writes, and the menu SHALL grey the reanalyses and « Supprimer » with « Disponible avec le réseau », while every write of RG-102 stays available (RG-102).

#### Scenario: Offline the pending writes are counted
- **GIVEN** an item, the sync state offline, and a server that does not answer
- **WHEN** it is pinned and its annotations written
- **THEN** the pin is shown, and « Hors ligne · 2 modifications en attente » is visible under the title

#### Scenario: Offline the network actions are greyed
- **GIVEN** an analysed public item and the sync state offline
- **WHEN** its menu is read
- **THEN** « Réanalyser cette nuit », « Réanalyser maintenant » and « Supprimer » are disabled with « Disponible avec le réseau », and « Épingler », « Annoter », « Marquer comme lu » and « Corriger… » are enabled

### Requirement: An image item shows its image, loaded on demand
An image item SHALL show its image on top, loaded from `/api/assets/{asset_id}` with the build's token and kept by the system's cache; not loaded, it SHALL say « Image disponible avec le réseau »; pressed, it SHALL show full screen (RG-45, RG-90, ADR-0016, ADR-0018).

#### Scenario: The image is asked with the token
- **GIVEN** an image item with the asset A1
- **WHEN** its fiche is opened
- **THEN** its image is asked at `<server>/api/assets/A1` with the header `Authorization: Bearer <token>`

#### Scenario: An image that does not load says so
- **GIVEN** an image item whose image fails to load
- **WHEN** its fiche is opened
- **THEN** « Image disponible avec le réseau » is visible

#### Scenario: Pressing the image shows it full screen
- **WHEN** the image of an image item is pressed
- **THEN** it is shown full screen, and closing it shows the fiche again

### Requirement: The fiche shows the capture note and the text of a note whole
The fiche SHALL show the capture note under « Note de capture », and the text of a note item whole under « Texte de la note », selectable, never cut (RG-03, RG-45).

#### Scenario: A capture note is shown
- **GIVEN** a link with a capture note
- **WHEN** its fiche is opened
- **THEN** « Note de capture » and the note are visible

#### Scenario: A long note is shown whole
- **GIVEN** a note item whose text has 25 000 characters
- **WHEN** it is opened
- **THEN** « Texte de la note » and its whole text are visible

### Requirement: A fiche that is not in the copy says so
Opening an id the copy does not hold, or an item removed by a sync while shown, SHALL show « Cet élément n'est plus dans ta bibliothèque. » and record nothing (RG-79, RG-97).

#### Scenario: An item removed while open says so
- **GIVEN** an item opened
- **WHEN** a sync removes it
- **THEN** « Cet élément n'est plus dans ta bibliothèque. » is visible, and leaving records no position

#### Scenario: An unknown item says so
- **WHEN** an id the copy does not hold is opened
- **THEN** « Cet élément n'est plus dans ta bibliothèque. » is visible

### Requirement: The fiche logs nothing
No log line of the app SHALL hold a fiche text, an annotation, a tag typed, a capture note or the token, on any action of the fiche (ADR-0027).

#### Scenario: The fiche logs no content
- **GIVEN** an item titled « Tarte tatin » with annotations « secret », and a server that answers every write with `500`
- **WHEN** the fiche is opened, scrolled, annotated, corrected and left
- **THEN** no console output holds « Tarte tatin », « secret », a tag typed nor the token
