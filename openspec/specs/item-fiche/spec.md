# item-fiche Specification

## Purpose
The fiche screen of the iPhone app: what an item shows (cover, header, what the AI read to write the fiche, notices, the template of its fiche by content type, its free sections after it, or the fallback, or the reason it has none, coloured and copyable code blocks, the recipe's ingredient ticks, the way into « Pas à pas » (`step-by-step`), « Ouvrir dans Plans », « Ranger », which files it in its categories and gives its type from its header, what its other fiches bring (`related-items`), what the user noted, original, image, what a reel was written from and its transcript, what the item has cost), how its reading is recorded, and every action of its menu, with its confirmation and its behaviour without network (E5-04).

Terms used below: **the copy** is the app's local copy (`offline-cache`); **the queue** is its local queue of writes (`offline-writes`); an item **has a fiche** once analysed, its fiche kept while a new analysis is queued; **offline** is the sync state « offline »; **without network**, every request fails before reaching the server, which records none. The fiches are the examples of `docs/prompt/schemas/examples/`. Every scenario runs in jest on the real routes, with a real SQLite copy and queue filled by fake sync pages, the server's answers to the writes scripted at the generated API client; nothing mocks SQLite.

## Requirements

### Requirement: The fiche shows what the item is
The fiche SHALL show, above its content, the icon of the category (`app-shell`) and its whole path, from the root down (« Racine › Sous-catégorie »), when the copy holds the category, « Aussi dans » and the names of its other categories when there are some, the title, the line « site · type · N min » without orphan separator, the tags by name, a pin when pinned and a lock when private, all as they stand with the pending writes (RG-11, RG-50, RG-59, RG-77, RG-102, RG-130).

#### Scenario: The header tells what the item is
- **GIVEN** a pinned link of spring.io in Dev › Java & Spring, of type Article technique, 8 minutes, tagged `java` and `spring-boot`, with the `tech_article` example fiche
- **WHEN** its fiche is opened
- **THEN** « Dev › Java & Spring », its title, « spring.io · Article technique · 8 min », `java`, `spring-boot` and « Épinglé » are visible

#### Scenario: A private item shows its lock
- **GIVEN** a private note with the `generic` example fiche
- **WHEN** its fiche is opened
- **THEN** « Privé » is visible next to its title

#### Scenario: The header shows the whole path of a category at any level
- **GIVEN** an item in Spring Boot, under Java & Spring, under Dev, under Tech
- **WHEN** its fiche is opened
- **THEN** « Tech › Dev › Java & Spring › Spring Boot » is visible

#### Scenario: The header names the other categories
- **GIVEN** an item in Tech › IA, and in Infra and Dev, under Tech, as other categories, Infra arranged before Dev
- **WHEN** its fiche is opened
- **THEN** « Tech › IA » and « Aussi dans Infra, Dev » are visible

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
A fiche of template `generic` SHALL show its summary, « Points clés », then its sections with their code, every text as written (RG-40, RG-41, RG-43, ADR-0011).

#### Scenario: A generic fiche is shown whole
- **GIVEN** an item whose fiche is the `generic` example
- **WHEN** its fiche is opened
- **THEN** every text of the fiche is visible, and « Points clés » comes after the summary and before the sections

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
Opening an item « À lire » that has a fiche SHALL record the position 0, so that it becomes « En cours », unless the queue of writes already says that it is read, or how far this same analysis was read; opening an item « En cours » or « Lu » SHALL record nothing at opening; opening an item without fiche SHALL never record a position (RG-75, RG-76).

#### Scenario: Opening a fiche to read puts it in progress
- **GIVEN** an item to read with a fiche
- **WHEN** its fiche is opened
- **THEN** the server received `PUT /api/items/{id}/progress` with `{"read_progress":0}`, and its row in the library is read « en cours »

#### Scenario: Opening a fiche in progress or read records nothing
- **GIVEN** an item in progress at 40 % and a read item, both with a fiche
- **WHEN** each is opened and left without scrolling
- **THEN** no progress request was sent for them

#### Scenario: Opening an item without fiche records nothing
- **GIVEN** an item to read without fiche
- **WHEN** it is opened and left
- **THEN** no progress request was sent and it is still to read

#### Scenario: Opened again before the copy has its last position, the fiche keeps it
- **GIVEN** an item to read, its fiche scrolled to 50 % and left, the copy busy
- **WHEN** its fiche is opened again, still shown « À lire »
- **THEN** the queue still holds the position 50 %, and no position 0

#### Scenario: A fiche opened again does not take back what the queue says of its reading
- **GIVEN** a queue that holds a position of 60 % for one item, and « Lu » for another
- **WHEN** both fiches are opened to read
- **THEN** the queue still says 60 % and « Lu »

#### Scenario: A position on a fiche replaced since does not count for the new one
- **GIVEN** a queue that holds a position of 60 % recorded on an earlier analysis of an item
- **WHEN** its new fiche is opened to read
- **THEN** the position 0 is recorded on the new analysis

### Requirement: The position is measured on the template only
The position SHALL be how far the top of the visible area went from the top of the content towards the point where the end of the template shows, from 0 to 1; what lies below the template (annotations, capture note, original) MUST NOT count; the ring of the reading bar (`fiche-contents`) SHALL show it or, in a fiche that has none, a thin progress bar right under the navigation bar whatever the scroll, never both (RG-75, RG-76, RG-149).

#### Scenario: Scrolling to the end of the template is the whole fiche
- **GIVEN** a fiche whose template ends 3 000 points down a content of 4 000, in a visible area of 800
- **WHEN** it is scrolled to 1 100, then to 2 200, then to 3 200
- **THEN** the progress bar shows 50 %, then 100 %, then 100 %

#### Scenario: The progress bar stays under the native bar
- **GIVEN** a fiche of two sections, without a reading bar, taller than the screen, opened under a native bar
- **WHEN** it is scrolled down
- **THEN** the progress bar is right under the native bar, as before the scroll

#### Scenario: One progress at a time
- **GIVEN** a fiche of two sections, then one of five
- **WHEN** each is scrolled to 50 %
- **THEN** the first shows 50 % under the native bar, and the second 50 % on the ring of its reading bar alone

### Requirement: The position is recorded while reading and when leaving
While a fiche is shown, its position SHALL be recorded every 5 seconds when it changed by 1 % or more since the last one recorded, at once when it reaches 95 %, and when the fiche is left; an item read stays read when its position goes back (RG-75, RG-76).

#### Scenario: The position is recorded every five seconds while it changes
- **GIVEN** an item in progress at 10 % with a fiche, opened
- **WHEN** it is scrolled to 40 %, 5 seconds pass, then 5 more seconds pass without scrolling
- **THEN** the server received one progress request with `{"read_progress":0.4}` and no other

#### Scenario: Leaving the fiche records its position
- **GIVEN** an item in progress with a fiche, opened and scrolled to 62 %
- **WHEN** the back button is pressed before 5 seconds
- **THEN** the server received `{"read_progress":0.62}`, and its row in the library shows « 62 % »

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
Opening a fiche « En cours » whose position is 1 % or more SHALL show « Reprendre à N % » over the bottom of the fiche, above its reading bar and the bar of the review when they are there, covering neither; it scrolls the fiche to that position. Its ✕, any scroll by the user, or a jump of the « Sommaire » SHALL remove it, and so SHALL another analysis that replaces the open fiche. Its coming and its leaving MUST NOT move the content. The position resumed SHALL be the one recorded, not the rounded percentage shown: resuming alone MUST NOT mark the fiche « Lu ». What the fiche passes by on its way there MUST NOT be read: the position kept stays the one resumed until the fiche is there or, when a finger stops it on its way, until the user has scrolled a screen from where it stopped, as after a jump (RG-62, RG-75, RG-76, RG-149).

#### Scenario: Reprendre scrolls to the position
- **GIVEN** an item in progress at 40 % with a fiche
- **WHEN** its fiche is opened and « Reprendre à 40 % » is pressed
- **THEN** the fiche is scrolled to 40 % and the offer is gone

#### Scenario: The height of the offer does not move the position resumed
- **GIVEN** an item in progress at 50 % whose fiche is barely taller than the visible area
- **WHEN** its fiche is opened and « Reprendre à 50 % » is pressed
- **THEN** the fiche is at 50 % once the offer is gone

#### Scenario: Resuming near the end does not read the fiche
- **GIVEN** an item in progress at 94.6 % whose fiche is barely taller than the visible area
- **WHEN** its fiche is opened, « Reprendre à 95 % » is pressed and the fiche is left
- **THEN** no position is sent to the server and the item is still « En cours »

#### Scenario: Leaving while the fiche goes back keeps the position
- **GIVEN** an item in progress at 40 % whose « Reprendre à 40 % » was just pressed
- **WHEN** the fiche is left while it scrolls by 5 %
- **THEN** no position is sent, and the item is still at 40 %

#### Scenario: A finger that stops the way back reads from there after a screen
- **GIVEN** an item in progress at 40 %, its fiche ten screens long, whose « Reprendre à 40 % » was just pressed
- **WHEN** a finger stops the fiche at 4 % and scrolls it by less than a screen, then by a whole one
- **THEN** the position is still 40 % the first time, and the second time the one shown

#### Scenario: The offer goes with its ✕ or a scroll
- **GIVEN** an item in progress at 40 % opened twice
- **WHEN** the ✕ of the offer is pressed the first time, and the fiche is scrolled the second time
- **THEN** the offer is gone both times, and the fiche was not moved to 40 %

#### Scenario: The offer goes when the fiche is analysed again
- **GIVEN** an item in progress at 40 % whose fiche is open, « Reprendre à 40 % » shown
- **WHEN** a sync brings another analysis of the item, its position back to 0
- **THEN** the offer is gone, and no position is sent to the server when the fiche is left

#### Scenario: Nothing moves when the offer leaves
- **GIVEN** a fiche opened with « Reprendre à 40 % »
- **WHEN** the user scrolls it by a few points
- **THEN** the offer is gone, and every part of the fiche has the same place in the content as before

### Requirement: The pin is set and removed from the fiche
The pin button of the header and « Épingler » / « Ne plus épingler » of the menu SHALL pin or unpin the item at once, with or without network (RG-77, RG-102).

#### Scenario: Épingler pins the item at once
- **GIVEN** an item not pinned, and a server that answers the write
- **WHEN** « Épingler » is chosen
- **THEN** the pin is shown, the server received `PATCH /api/items/{id}` with `{"is_pinned":true}`, and the menu now offers « Ne plus épingler »

### Requirement: Annotations are written from the fiche
The fiche SHALL show « Mes annotations » with their text and « Modifier », or « ＋ Ajouter une annotation » without any; « Annoter » and both open the annotations sheet, whose « Enregistrer » saves the text trimmed, a blank text clearing them; closing it with changes SHALL ask « Abandonner les modifications ? ». The sheet SHALL start from the last text written, even before the copy has it. While the text is being kept, nothing SHALL change in the sheet. It SHALL stay open, with its text, when the iPhone could not keep it, which « Enregistrement impossible » says, and when the item was deleted elsewhere, where it can no longer be saved (RG-09, RG-78, RG-102).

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

#### Scenario: Opened again before the copy has the last text, the sheet starts from it
- **GIVEN** an item annotated « À relire. », a new text « À relire avant la migration. » written, the copy busy
- **WHEN** « Modifier » is pressed
- **THEN** the sheet shows « À relire avant la migration. », and still does once the copy is free

#### Scenario: A text the iPhone could not keep is said, and stays in the sheet
- **GIVEN** the annotations sheet with a changed text, on an iPhone that cannot write it
- **WHEN** « Enregistrer » is pressed, then pressed again once the iPhone can write
- **THEN** « Enregistrement impossible » is shown and the sheet keeps the text, then the text is saved and the sheet closed

#### Scenario: Back to the first text after one the iPhone could not keep, it is written again
- **GIVEN** a changed text the iPhone could not keep
- **WHEN** the first text is typed again and « Enregistrer » pressed
- **THEN** the first text is written

#### Scenario: Nothing changes in the sheet while the text is being kept
- **GIVEN** the annotations sheet with a changed text, the copy busy
- **WHEN** « Enregistrer » is pressed
- **THEN** the text cannot be edited and « Annuler » and « Enregistrer » are disabled, until it is kept and the sheet closes

#### Scenario: An item deleted meanwhile leaves the text, which cannot be saved
- **GIVEN** the annotations sheet with a changed text
- **WHEN** a sync brings the deletion of the item
- **THEN** the sheet still shows the text, and « Enregistrer » is disabled

#### Scenario: A sheet covered while its text was kept can be used again
- **GIVEN** the annotations sheet covered by another screen while its text was being kept
- **WHEN** that screen is closed
- **THEN** the sheet shows the text, it can be edited, and « Annuler » closes it without asking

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

### Requirement: A fiche without its own template falls back without hiding anything
A fiche whose template has no template in the app, or that the app cannot read as its template, SHALL be shown by the fallback: every string and number of the fiche in its order, its code blocks as code blocks; nothing of the fiche is ever hidden (RG-41, ADR-0011).

#### Scenario: A fiche of a template the app does not know is shown by the fallback
- **GIVEN** an item whose fiche says `event`, with a text, a number and a list of texts
- **WHEN** its fiche is opened
- **THEN** every string and number of the fiche is visible, in its order

#### Scenario: A fiche the app cannot read is shown by the fallback
- **GIVEN** an item whose fiche says `tech_article` but whose `details` is a text instead of a list
- **WHEN** its fiche is opened
- **THEN** every string of the fiche is visible and the screen shows no error

#### Scenario: A recipe the app cannot read is shown by the fallback
- **GIVEN** an item whose fiche is the `recipe` example with `ingredients` as a text
- **WHEN** its fiche is opened
- **THEN** every string and number of the fiche is visible, and no ingredient can be ticked

### Requirement: The tip template shows every part of its fiche
A fiche of template `tip` SHALL show « Astuce », « Précautions », « Matériel », then the « Étapes » numbered, each list in its order, an empty list without its heading, every text as written (RG-40, RG-41, RG-42, RG-43, ADR-0011).

#### Scenario: A tip fiche is shown whole
- **GIVEN** an item whose fiche is the `tip` example
- **WHEN** its fiche is opened
- **THEN** every text of the fiche is visible under « Astuce », « Précautions », « Matériel » and « Étapes », in this order, and the steps are numbered 1 to 3

#### Scenario: A tip in one sentence has only its tip
- **GIVEN** the `tip` example with no step, no material and no warning
- **WHEN** its fiche is opened
- **THEN** « Astuce » and its text are visible, and neither « Étapes », « Matériel » nor « Précautions » is

### Requirement: The recipe template shows every part of its fiche
A fiche of template `recipe` SHALL show its portions in the control of `recipe-portions`, « Préparation » and « Cuisson » (in minutes, « N min ») when not null, « Ingrédients » with each quantity, name and note, the « Étapes » numbered and « Conseils », every text and number as written until the portions are changed, an empty list or a null time without its label (RG-40, RG-41, RG-42, RG-43, RG-108, ADR-0011).

#### Scenario: A recipe fiche is shown whole
- **GIVEN** an item whose fiche is the `recipe` example
- **WHEN** its fiche is opened
- **THEN** « Portions » « 2 personnes », « Préparation » « 5 min », « Cuisson » « 10 min », every ingredient with its quantity and its note, the steps numbered 1 to 3 and « Conseils » with its text are visible

#### Scenario: Unknown times are left out
- **GIVEN** the `recipe` example with `servings`, `prep_minutes` and `cook_minutes` null and no tip
- **WHEN** its fiche is opened
- **THEN** neither « Préparation », « Cuisson » nor « Conseils » is visible, and « Portions non précisées » is

### Requirement: The ingredients of a recipe are grouped as in its export
The ingredients SHALL keep their order; each run of consecutive ingredients of the same non-null group SHALL be under the group's name; once the fiche has a group, each run without group (null or blank) SHALL be under « Autres ingrédients »; a recipe without any group SHALL show one list without sub-heading (RG-41, RG-43).

#### Scenario: Grouped ingredients are under their group
- **GIVEN** a recipe whose ingredients are farine and beurre in « Pâte », pommes in « Garniture », then sel without group
- **WHEN** its fiche is opened
- **THEN** « Pâte » comes before farine and beurre, « Garniture » before pommes, and « Autres ingrédients » before sel

#### Scenario: A recipe without group has no sub-heading
- **GIVEN** the `recipe` example, whose ingredients have no group
- **WHEN** its fiche is opened
- **THEN** « Autres ingrédients » is not visible and the four ingredients follow « Ingrédients »

### Requirement: An ingredient is ticked while the fiche is open
Pressing an ingredient's row SHALL tick it, shown checked and struck through, and pressing it again SHALL untick it; ticks SHALL last while the fiche stays open, the app in the background included, SHALL never be sent to the server nor written to the copy or the queue, and SHALL be gone when the fiche is opened again (RG-44, decided by Ghislain on 7 December 2026).

#### Scenario: Pressing an ingredient ticks and unticks it
- **GIVEN** the fiche of the `recipe` example
- **WHEN** « spaghetti » is pressed, then pressed again
- **THEN** it is announced checked, then not checked, and no request was sent

#### Scenario: Ticks are forgotten when the fiche is left
- **GIVEN** the fiche of the `recipe` example with « spaghetti » ticked
- **WHEN** the fiche is left, then opened again
- **THEN** no ingredient is ticked

### Requirement: The place template shows every part of its fiche
A fiche of template `place` SHALL show « Lieu », « Type de lieu », « Ville » and « Adresse » (a null value without its label), « Ouvrir dans Plans » (which carries `maps_query`, a search text, as the export's link does), « À faire », « Infos pratiques », « Meilleur moment » and « Site » with its label and URL, every text as written, an empty list or a null value without its label (RG-40, RG-41, RG-42, RG-43, ADR-0011).

#### Scenario: A place fiche is shown whole
- **GIVEN** an item whose fiche is the `place` example
- **WHEN** its fiche is opened
- **THEN** « Café Exemple », « café, brunch », « Lille », « Ouvrir dans Plans » and every text of the fiche but `maps_query` (carried by the button) are visible, and neither « Adresse » nor « Site » is

#### Scenario: A place with an address and a website shows both
- **GIVEN** the `place` example with an address and the website « Site officiel » `https://example.com/cafe`
- **WHEN** its fiche is opened
- **THEN** « Adresse » with the address, « Site », « Site officiel » and `https://example.com/cafe` are visible

### Requirement: Ouvrir dans Plans opens Apple Plans on the place
« Ouvrir dans Plans » SHALL open `https://maps.apple.com/?q=` followed by the fiche's `maps_query`, percent-encoded, outside the app; a failure to open SHALL be said under the button (RG-45, ADR-0011).

#### Scenario: Ouvrir dans Plans opens the search of the place
- **GIVEN** the fiche of the `place` example
- **WHEN** « Ouvrir dans Plans » is pressed
- **THEN** the app asks iOS to open `https://maps.apple.com/?q=Caf%C3%A9%20Exemple%20Vieux-Lille%20Lille`

#### Scenario: A failed opening is said
- **GIVEN** the fiche of the `place` example and iOS refusing to open the URL
- **WHEN** « Ouvrir dans Plans » is pressed
- **THEN** a message says the link could not be opened, and the fiche stays shown

### Requirement: The resource template shows every part of its fiche
A fiche of template `resource` SHALL show « Nom », « Lien » with the URL (opened outside the app when `http` or `https`), « Prix ou licence », « C'est quoi », « Cas d'usage », « Quand l'utiliser » and « Alternatives », each alternative's name followed by its note when there is one, every text as written, a null value or an empty list without its label (RG-40, RG-41, RG-42, RG-43, ADR-0011).

#### Scenario: A resource fiche is shown whole
- **GIVEN** an item whose fiche is the `resource` example
- **WHEN** its fiche is opened
- **THEN** every text of the fiche is visible, `https://example.com/sqlite-inspect` is under « Lien », « sqlite3 » is followed by its note, and « Prix ou licence » is not visible

#### Scenario: A resource without link nor alternatives hides their labels
- **GIVEN** the `resource` example with `url`, `when_to_use` null and no alternative
- **WHEN** its fiche is opened
- **THEN** neither « Lien », « Quand l'utiliser » nor « Alternatives » is visible

#### Scenario: The link of a resource opens outside the app
- **GIVEN** the fiche of the `resource` example
- **WHEN** its link is pressed
- **THEN** the app asks iOS to open `https://example.com/sqlite-inspect`

### Requirement: The note template shows every part of its fiche
A fiche of template `note` SHALL show « L'idée », « Points clés » and « Pistes », every text as written, an empty list without its heading; the text of a note item SHALL stay shown whole below it (RG-40, RG-41, RG-42, RG-43, RG-45, ADR-0011).

#### Scenario: A note fiche is shown whole
- **GIVEN** a note item whose fiche is the `note` example
- **WHEN** its fiche is opened
- **THEN** every text of the fiche is visible under « L'idée », « Points clés » and « Pistes », and « Texte de la note » with the note's text follows

#### Scenario: A note in one idea has only its idea
- **GIVEN** the `note` example with no key point and no lead
- **WHEN** its fiche is opened
- **THEN** neither « Points clés » nor « Pistes » is visible

### Requirement: Code is coloured by its language
A code block whose language the app knows SHALL colour its keywords, strings, comments, numbers, types and functions, with colours readable in the light and dark themes; a block whose language the app does not know, or `text`, SHALL be shown plain; colouring SHALL never change the code shown, selected or copied (RG-41, ADR-0011, decided by Ghislain on 7 December 2026).

#### Scenario: A Go block is coloured and unchanged
- **GIVEN** a code block in `go` « // ok\nfunc main() { return \"x\" } »
- **WHEN** its fiche is opened
- **THEN** the code shown is exactly the stored code, and `func`, the string `"x"` and the comment each have a colour other than the text's

#### Scenario: A block in an unknown language is plain
- **GIVEN** a code block in `text` and one in `brainfuck`
- **WHEN** its fiche is opened
- **THEN** both show their code exactly as stored, in the text's colour

#### Scenario: Copier copies the exact code of a coloured block
- **GIVEN** a fiche with a code block in `java`
- **WHEN** « Copier » is pressed
- **THEN** the clipboard received the exact code

#### Scenario: The colours follow the theme
- **GIVEN** a code block in `go`, shown in the light theme then in the dark theme
- **WHEN** its fiche is opened in each
- **THEN** the colour of `func` differs between the two themes, and each differs from the text's colour of its theme

### Requirement: The title moves to the bar once the header is scrolled past
The native bar of a fiche SHALL show the title of the item once the end of the fiche's header (category path, title, meta line, tags) is under the bar, and SHALL show no title while any of that header is visible below it.

#### Scenario: The title comes to the bar when the header goes under it
- **GIVEN** a fiche opened under a native bar, its header visible
- **WHEN** the fiche is scrolled until the end of the header is level with the bottom of the bar, then one point further
- **THEN** the bar shows no title the first time, and the title of the item the second time

#### Scenario: The title leaves the bar when the header comes back
- **GIVEN** a fiche scrolled past its header, its title in the bar
- **WHEN** the fiche is scrolled back to its top
- **THEN** the bar shows no title

### Requirement: Free sections are shown after the template
A `tutorial`, `tip`, `recipe`, `place`, `resource` or `note` fiche that has free sections SHALL show each one after the last part of its template, in their order: its heading, its text, then its code blocks, copyable and verbatim; without them, nothing more SHALL be shown (RG-41, RG-42, RG-43, RG-103, ADR-0011).

#### Scenario: Free sections close each of the six templates
- **GIVEN** in turn the `tutorial`, `tip`, `recipe`, `place`, `resource` and `note` examples with the free sections « Compatibilité » and « Configuration »
- **WHEN** the fiche is opened
- **THEN** the labels of the template are shown as without them, then « Compatibilité » and « Configuration » as headings, each with its text, after the last part of the template

#### Scenario: The code of a free section is copied exactly
- **GIVEN** a `resource` fiche with a free section that holds a code block of two indented lines
- **WHEN** « Copier » is pressed on this block
- **THEN** the clipboard holds the two lines, byte for byte

#### Scenario: A fiche without free sections shows nothing more
- **GIVEN** the `tip` example, which has no free section
- **WHEN** its fiche is opened
- **THEN** its only headings are « Astuce », « Étapes », « Matériel » and « Précautions »

#### Scenario: The free sections of a note come before its text
- **GIVEN** a note item whose fiche has a free section « Liste »
- **WHEN** its fiche is opened
- **THEN** « Liste » comes after « Pistes » and before « Texte de la note »

#### Scenario: Pas à pas shows no free section
- **GIVEN** the `recipe` example, with three steps and a free section « Accord vin »
- **WHEN** « Pas à pas » is opened and read to its last page
- **THEN** its pages are « Ingrédients » and the three steps, and « Accord vin » is shown on the fiche only

#### Scenario: Free sections the app cannot read are shown by the fallback
- **GIVEN** a `resource` fiche whose `extra_sections` is a text instead of a list
- **WHEN** its fiche is opened
- **THEN** every string of the fiche is visible and the screen shows no error

### Requirement: The fiche ends with what its item has cost
The fiche SHALL end with « Coût de l'analyse : » and the cost of the item in dollars with four decimals, « 0,0001 $ » at least, with or without a fiche to read, and SHALL show nothing when the item has no cost (RG-97, RG-105).

#### Scenario: The cost closes the fiche
- **GIVEN** an analysed link with a cost of 1 400 millionths
- **WHEN** its fiche is opened
- **THEN** « Coût de l'analyse : 0,0014 $ » is visible, after « Ouvrir l'original »

#### Scenario: The cost has four decimals and is never zero
- **WHEN** costs of 1 400, 28 600, 1 234 567 and 12 millionths are written
- **THEN** they read « 0,0014 $ », « 0,0286 $ », « 1,2346 $ » and « 0,0001 $ »

#### Scenario: An item without cost shows no line
- **GIVEN** an analysed item whose cost is null, and another one that a server without costs answered
- **WHEN** each fiche is opened
- **THEN** « Coût de l'analyse » is not shown

#### Scenario: An item in failure shows what it cost
- **GIVEN** a failed item without fiche, with a cost of 4 200 millionths
- **WHEN** it is opened
- **THEN** « Analyse en échec » and « Coût de l'analyse : 0,0042 $ » are visible

#### Scenario: VoiceOver reads the cost in one piece
- **GIVEN** an item with a cost of 1 400 millionths
- **WHEN** its fiche is opened
- **THEN** one element is labelled « Coût de l'analyse : 0,0014 $ », with plain spaces

#### Scenario: The cost is shown offline
- **GIVEN** a copy holding an item with a cost of 1 400 millionths, and no network
- **WHEN** its fiche is opened
- **THEN** « Coût de l'analyse : 0,0014 $ » is visible

### Requirement: An item kept as a link says why it has no fiche
A link-only item SHALL show, instead of a template, « Pas de fiche », « Son site refuse l'IA, ou Hippo n'a pas pu le vérifier. Seuls le titre et le lien sont gardés. », and no button of analysis, in the page nor in its menu. A private one SHALL say the same (RG-112, RG-125).

#### Scenario: A link-only item offers its original and no analysis
- **GIVEN** a link-only item, then the same made private
- **WHEN** it is opened and its menu read
- **THEN** each time « Pas de fiche » and « Son site refuse l'IA, ou Hippo n'a pas pu le vérifier. Seuls le titre et le lien sont gardés. » are visible with the link to its original, « Corriger… » is offered, and no analysis is

### Requirement: An item waiting for the night can be analysed now
A public item at `extracted` without a fiche SHALL offer « Analyser maintenant · plein tarif » under « Fiche prévue cette nuit », after a confirmation that says its price, disabled offline with « Disponible avec le réseau ». A failed item without a fiche SHALL ask the same confirmation, which does not speak of a fiche to replace (RG-33, RG-81).

#### Scenario: A waiting item is analysed at once
- **GIVEN** a public link at `extracted` without a fiche, and a server that answers the analysis with the analysed item
- **WHEN** « Analyser maintenant · plein tarif » is pressed and confirmed
- **THEN** the server received one `POST /api/items/{id}/analyze`, and the fiche is shown after the sync

#### Scenario: Offline a waiting item cannot be analysed
- **GIVEN** the same item, and a server that does not answer
- **WHEN** it is opened
- **THEN** the button is disabled, with « Disponible avec le réseau »

#### Scenario: A failed item is told of a fiche replaced only when it has one
- **GIVEN** a failed public item without a fiche, then one that kept its fiche
- **WHEN** « Analyser maintenant · plein tarif » is pressed
- **THEN** « Analyser maintenant ? » is asked for the first, without « La fiche sera remplacée », and « Réanalyser maintenant ? » with it for the second

### Requirement: The fiche of a reel says what it was written from
For an item that has a fiche and `reel_sources`, the app SHALL show one line just above its cost: « Sources : » and what the fiche was written from, in this order, caption, voice, then « écran », or « couverture » for a cover; then why the voice or the screen is missing, each after « · ». It SHALL name the voice, the screen or the cover only when the fiche was written after it was read, say nothing of a voice or a screen that is null, and show nothing for any other item (RG-97, RG-106, RG-107).

#### Scenario: A reel read and heard shows both sources
- **GIVEN** an analysed reel with its caption, its voice `read` and a cost
- **WHEN** its fiche is opened
- **THEN** « Sources : légende, voix » is visible after « Ouvrir l'original » and before « Coût de l'analyse »

#### Scenario: A missing voice says why
- **WHEN** the sources of a reel with its caption are written for each voice outcome
- **THEN** they read « Sources : légende · pas de voix dans ce reel » for `no_speech`, and « Sources : légende · voix non écoutée (…) » with « vidéo non disponible » for `no_video`, « plus de 5 minutes » for `too_long`, « vidéo trop lourde » for `too_large`, « son illisible » for `unreadable`, « service indisponible » for `unavailable` and « budget du mois atteint » for `budget`

#### Scenario: A reel without caption names its voice alone
- **GIVEN** two reels without caption, one whose voice is `read`, the other `unavailable`
- **WHEN** their fiches are opened
- **THEN** « Sources : voix » is visible on the first, « Voix non écoutée (service indisponible) » on the second, and « légende » on neither

#### Scenario: A fiche older than its voice does not claim it
- **GIVEN** an analysed reel with its caption, its voice `read` with `in_fiche` false, and its transcript
- **WHEN** its fiche is opened
- **THEN** « Sources : légende » is visible without « voix », and « Lire la transcription » is offered

#### Scenario: An outcome the app does not know is still said
- **GIVEN** a reel with its caption and a voice outcome of a newer server
- **WHEN** its fiche is opened
- **THEN** « Sources : légende · voix non écoutée » is visible

#### Scenario: An item without sources shows no line
- **GIVEN** a web page whose `reel_sources` is null, and a reel that a server without voices answered
- **WHEN** each fiche is opened
- **THEN** neither « Sources » nor « Lire la transcription » is shown

#### Scenario: A reel read, heard and looked at shows three sources
- **GIVEN** an analysed reel with its caption, its voice `read`, its screen `read`, both in its fiche, and a cost
- **WHEN** its fiche is opened
- **THEN** « Sources : légende, voix, écran » is visible after « Lire la transcription et l'écran » and before « Coût de l'analyse »

#### Scenario: A missing screen says why
- **WHEN** the sources of a reel with its caption and its voice `read` in its fiche are written for each screen outcome
- **THEN** they read « Sources : légende, voix · rien à lire à l'écran » for `blank`, and « Sources : légende, voix · écran non lu (…) » with « vidéo non disponible » for `no_video`, « plus de 5 minutes » for `too_long`, « vidéo trop lourde » for `too_large`, « vidéo illisible » for `unreadable`, « service indisponible » for `unavailable` and « budget du mois atteint » for `budget`

#### Scenario: A cover is named as such
- **GIVEN** an analysed reel with its caption, its voice `no_video` and its screen `cover` in its fiche
- **WHEN** its fiche is opened
- **THEN** « Sources : légende, couverture · voix non écoutée (vidéo non disponible) » is visible

#### Scenario: A reel without speech names its screen
- **GIVEN** an analysed reel with its caption, its voice `no_speech` and its screen `read` in its fiche
- **WHEN** its fiche is opened
- **THEN** « Sources : légende, écran · pas de voix dans ce reel » is visible

#### Scenario: A reel looked at without a voice says nothing of the voice
- **GIVEN** an analysed reel with its caption, its voice null and its screen `read` in its fiche
- **WHEN** its fiche is opened
- **THEN** « Sources : légende, écran » is visible, without « voix »

#### Scenario: A fiche older than its screen does not claim it
- **GIVEN** an analysed reel with its caption, its voice `read` in its fiche, and its screen `read` with `screen_in_fiche` false
- **WHEN** its fiche is opened
- **THEN** « Sources : légende, voix » is visible without « écran », and « Lire la transcription et l'écran » is offered

#### Scenario: A screen outcome the app does not know is still said
- **GIVEN** a reel with its caption, its voice `read` in its fiche, and a screen outcome of a newer server
- **WHEN** its fiche is opened
- **THEN** « Sources : légende, voix · écran non lu » is visible

#### Scenario: A reel without caption nor voice names its screen alone
- **GIVEN** two reels without caption whose voices are null, one whose screen is `read` in its fiche, the other `unavailable`
- **WHEN** their fiches are opened
- **THEN** « Sources : écran » is visible on the first, « Écran non lu (service indisponible) » on the second

### Requirement: The transcript of a reel can be read
A reel with a transcript and without screen text SHALL offer « Lire la transcription », which opens a sheet headed « Transcription automatique, elle peut contenir des erreurs. » with the whole text, whatever its length and the text size, selectable, offline too, without recording any reading (RG-75, RG-97, RG-106, RG-107). « OK » SHALL close it, and it SHALL never be empty.

#### Scenario: The transcript opens in its sheet
- **GIVEN** an analysed reel with a transcript of three sentences
- **WHEN** « Lire la transcription » is pressed
- **THEN** a sheet « Transcription » shows « Transcription automatique, elle peut contenir des erreurs. », then the three sentences, selectable

#### Scenario: The transcript is read offline
- **GIVEN** a copy that holds a reel with its transcript, and no network
- **WHEN** « Lire la transcription » is pressed
- **THEN** the whole transcript is visible

#### Scenario: A reel without transcript offers none
- **GIVEN** reels whose voices are `no_speech` and `unavailable`
- **WHEN** their fiches are opened
- **THEN** « Lire la transcription » is not shown

#### Scenario: Reading the transcript keeps the reading position
- **GIVEN** a reel in progress at 40 %
- **WHEN** its transcript is opened, then closed
- **THEN** the fiche is still at 40 %, and no reading position was written

#### Scenario: A transcript opened for an item that is gone says so
- **GIVEN** an item the copy does not hold
- **WHEN** its transcript sheet is opened by its address
- **THEN** the sheet says that the item is gone, as its fiche does

#### Scenario: A transcript opened for a reel that has none is not an empty sheet
- **GIVEN** a reel without transcript
- **WHEN** its transcript sheet is opened by its address
- **THEN** the sheet says the same as for an item that is gone

#### Scenario: A long transcript is drawn whole
- **GIVEN** a reel whose transcript has 20 000 characters
- **WHEN** « Lire la transcription » is pressed
- **THEN** its whole text is shown in order, in selectable texts of 4 000 characters at most

#### Scenario: OK closes the transcript
- **GIVEN** the transcript sheet of a reel, opened from its fiche
- **WHEN** « OK » is pressed
- **THEN** the sheet is closed and the fiche is shown

### Requirement: An analysis that listens says it takes longer
While an immediate analysis asked from the fiche waits for its answer, the fiche SHALL add one line under « Analyse en cours… » for a public reel or post of Instagram: « Hippo écoute la voix et lit l'écran, c'est un peu plus long. » when both are still to be done, « Hippo écoute aussi la voix, c'est un peu plus long. » when only the voice is, « Hippo lit aussi l'écran, c'est un peu plus long. » when only the screen is. A voice is still to be done when the reel has no sources, or a voice that may be tried again; a screen, when the reel has no sources, a null screen or a screen that may be tried again (RG-33, RG-106, RG-107).

#### Scenario: A reel not listened to yet says it takes longer
- **GIVEN** an analysed public reel whose `reel_sources` is null, and a server whose answer to `analyze` is held
- **WHEN** the analysis is confirmed
- **THEN** « Analyse en cours… » and « Hippo écoute la voix et lit l'écran, c'est un peu plus long. » are visible, announced once, then gone with the answer

#### Scenario: A reel heard before the screen says it reads the screen
- **GIVEN** an analysed public reel whose voice is `read` and whose screen is null, and a server whose answer to `analyze` is held
- **WHEN** the analysis is confirmed
- **THEN** « Hippo lit aussi l'écran, c'est un peu plus long. » is visible

#### Scenario: A reel whose voice is tried again says it listens
- **GIVEN** an analysed public reel whose voice is `unavailable` and whose screen is `read`
- **WHEN** the analysis is confirmed
- **THEN** « Hippo écoute aussi la voix, c'est un peu plus long. » is visible

#### Scenario: A reel already heard says nothing more
- **GIVEN** public reels whose voices are `read`, `no_speech`, `no_video`, `too_long`, `too_large` or null, and whose screens are `read`, `cover`, `blank`, `no_video`, `too_long` and `too_large`, and a web page
- **WHEN** their analyses are confirmed
- **THEN** « Analyse en cours… » is visible alone

### Requirement: The screen text of a reel can be read
A reel with a screen text SHALL offer « Lire la transcription et l'écran », or « Lire l'écran » without transcript, which opens one sheet titled « Transcription et écran », or « Lu à l'écran » without transcript, headed « Écrit par une machine, à partir du son et des images : il peut contenir des erreurs. », or « Écrit par une machine, à partir des images : il peut contenir des erreurs. » without transcript; then the parts « Voix », « Lu à l'écran » and « Montré », each only with its text, whole, selectable, offline too, without any link, without recording any reading (RG-75, RG-97, RG-106, RG-107). « OK » SHALL close it, and it SHALL never be empty.

#### Scenario: The transcript and the screen open in one sheet
- **GIVEN** an analysed reel with a transcript, a written text and a shown text
- **WHEN** « Lire la transcription et l'écran » is pressed
- **THEN** a sheet « Transcription et écran » shows « Écrit par une machine, à partir du son et des images : il peut contenir des erreurs. », then « Voix » and the transcript, « Lu à l'écran » and the written text, « Montré » and the shown text, selectable

#### Scenario: A reel without voice opens the screen alone
- **GIVEN** an analysed reel whose voice is `no_speech`, with a written text and a shown text
- **WHEN** « Lire l'écran » is pressed
- **THEN** a sheet « Lu à l'écran » shows « Écrit par une machine, à partir des images : il peut contenir des erreurs. », the written and the shown texts, and no « Voix »

#### Scenario: A part without text is not shown
- **GIVEN** a reel with a transcript, and a screen `read` with a shown text and no written text
- **WHEN** its sheet is opened
- **THEN** « Voix » and « Montré » are visible, « Lu à l'écran » is not

#### Scenario: An address read on screen is not a link
- **GIVEN** a reel whose written text holds `https://depot.example/grivelle`
- **WHEN** its sheet is opened and the address is pressed
- **THEN** nothing is opened, and the address can be selected

#### Scenario: The screen is read offline
- **GIVEN** a copy that holds a reel with its screen text, and no network
- **WHEN** « Lire l'écran » is pressed
- **THEN** the whole written and shown texts are visible

#### Scenario: A long screen text is drawn whole
- **GIVEN** a reel whose written text has 20 000 characters
- **WHEN** its sheet is opened
- **THEN** its whole text is shown in order, in selectable texts of 4 000 characters at most

#### Scenario: Reading the screen keeps the reading position
- **GIVEN** a reel in progress at 40 %
- **WHEN** its sheet is opened, then closed with « OK »
- **THEN** the fiche is still at 40 %, and no reading position was written

#### Scenario: A sheet opened for a reel without any text is not an empty sheet
- **GIVEN** a reel whose voice is `no_speech` and whose screen is `blank`
- **WHEN** its fiche is opened, and its sheet is opened by its address
- **THEN** no button opens the sheet, and the sheet says the same as for an item that is gone

### Requirement: An item is filed from its fiche
Touching the category of the header, « À trier » included, or « Aussi dans », SHALL open the sheet « Ranger » of the item, for any item of the copy, private ones included. Each change made in it SHALL be saved at once, with or without network, and the sheet SHALL stay open until it is closed. It SHALL open on the item as its last write makes it, even before the copy shows that write, and show what the item has again once the server refused one (RG-13, RG-50, RG-60, RG-73, RG-102).

#### Scenario: Touching the category opens Ranger and a change is saved at once
- **GIVEN** the fiche of an item in Dev, with network
- **WHEN** its category is touched, then Cuisine checked
- **THEN** « Ranger » is still open, and the server received one `PATCH /api/items/{id}` with `{"category_id":<Dev>,"secondary_category_ids":[<Cuisine>]}` before the sheet was closed

#### Scenario: An item in À trier is filed without network
- **GIVEN** the fiche of a private item without category, and a server that does not answer
- **WHEN** « À trier » is touched, then Maison checked, and the sheet closed
- **THEN** the header shows « Maison », and the queue holds one pending write of the category

#### Scenario: Unfolding and closing write nothing
- **GIVEN** the sheet « Ranger » of an item in Dev, under Tech, and Maison holding Jardin
- **WHEN** Maison is unfolded, Tech folded, and the sheet closed
- **THEN** nothing was sent nor queued, and no message is shown

#### Scenario: Ranger opened again at once starts from the last choice
- **GIVEN** « Ranger » opened on an item in IA, Cuisine checked, IA unchecked and the sheet closed
- **WHEN** « Ranger » is opened again at once, then Dev checked
- **THEN** it opened with Cuisine alone checked, and the last request received is `{"category_id":<Cuisine>,"secondary_category_ids":[<Dev>]}`

#### Scenario: A change the server refuses leaves the box as it was
- **GIVEN** « Ranger » opened on an item in IA, and a server that refuses the next write
- **WHEN** Dev is checked, the refusal received, and the sheet closed
- **THEN** Dev was no longer checked before the sheet was closed, the item is in IA only, and no « Rangé dans » is shown

### Requirement: Ranger shows the tree of the library with a box on each category
« Ranger » SHALL show the categories as the shelves of the library do (`library-shelves`), in the order of the user, with their icon, their number and « Proposée », each with a box at its left, in the colour of the category, checked when the item is in it. When the sheet opens, the branches that hold a checked category SHALL be unfolded, and the others folded. On a category that has subcategories, the box SHALL check it, and the rest of the row and its arrow unfold it or fold it; on another, the whole row SHALL check it. What is unfolded in the sheet MUST NOT change the shelves (RG-50, RG-51, RG-59, RG-73, RG-130, RG-131, RG-132).

#### Scenario: The branches of the item are unfolded, the others folded
- **GIVEN** Tech holding Dev, which holds Java & Spring, Maison holding Jardin, and an item in Java & Spring
- **WHEN** « Ranger » is opened, then Maison touched on its name
- **THEN** Java & Spring was visible under Dev, under Tech, and checked, and Jardin was not visible; Jardin is then under Maison, Maison is not checked, and nothing was written

#### Scenario: A category that has subcategories is checked by its box
- **GIVEN** « Ranger » opened on an item in Cuisine, and Tech, folded, holding Dev
- **WHEN** the box of Tech is touched
- **THEN** Tech is checked and still folded, and Dev is not among the categories of the item

#### Scenario: A category without subcategory is checked by its whole row
- **GIVEN** « Ranger » opened on an item in Cuisine, and Maison without subcategory
- **WHEN** Maison is touched on its name, then on its box
- **THEN** it was checked, then no longer is

#### Scenario: The shelves stay as they were
- **GIVEN** the shelves with every category folded
- **WHEN** Tech is unfolded in « Ranger », and the sheet closed
- **THEN** Tech is folded on the shelves

#### Scenario: VoiceOver says what is checked and names the gestures
- **GIVEN** « Ranger » opened on an item in Dev, under Tech, and in Cuisine, without subcategory, as another category
- **WHEN** the rows are read
- **THEN** Dev is read with its place and its number, checked, « catégorie principale »; Cuisine checked, with the action « En principale »; the box of Tech is read « Tech », not checked, apart from its row, read folded or unfolded; and each has a target of 44 points at least

### Requirement: The categories of an item are checked, one of them the main one
In « Ranger », checking a category SHALL put the item in it and unchecking it take the item out, as many as wanted: only a category beyond the 50 others the server takes SHALL be refused, in words, before anything is written. The first one checked SHALL be the main one and carry « Principale »; each other one checked SHALL carry « En principale », which exchanges the two, the former main one then coming first among the others. Unchecking the main one SHALL make the first of the others the main one: those the item had when the sheet opened, in the order of the tree, then those checked since, in the order they were. Without any left, the item SHALL go to À trier, and the sheet SHALL say « Sans catégorie, l'élément est dans À trier. » (RG-13, RG-50, RG-60).

#### Scenario: Categories are checked and unchecked
- **GIVEN** « Ranger » opened on an item in IA
- **WHEN** Infra is checked, then Dev, then Infra unchecked
- **THEN** the last request received is `{"category_id":<IA>,"secondary_category_ids":[<Dev>]}`, IA carries « Principale », Dev « En principale », and the header reads « Aussi dans Dev »

#### Scenario: More than three categories are accepted
- **GIVEN** « Ranger » opened on an item in IA, and four other categories
- **WHEN** the four are checked
- **THEN** the item is in the five, IA is still the main one, and no message limits their number

#### Scenario: One category more than the server takes is refused in words
- **GIVEN** « Ranger » opened on an item in IA, and in 50 other categories
- **WHEN** Dev is touched
- **THEN** « 51 catégories au plus » is said, Dev is not checked, and nothing was sent; once one of the others is unchecked, Dev can be checked

#### Scenario: En principale exchanges the two
- **GIVEN** « Ranger » opened on an item in IA, and in Infra as another category
- **WHEN** « En principale » is pressed on Infra
- **THEN** the last request received is `{"category_id":<Infra>,"secondary_category_ids":[<IA>]}`, Infra carries « Principale » and IA « En principale »

#### Scenario: Unchecking the main category makes the first of the tree the main one
- **GIVEN** an item in IA, and in Maison and Dev as other categories, Dev before Maison in the tree
- **WHEN** « Ranger » is opened and IA unchecked
- **THEN** Dev is the main category and Maison another one

#### Scenario: Those checked in the sheet come after, in the order they were
- **GIVEN** « Ranger » opened on an item in IA, and in Maison as another category, Cuisine and Dev being before Maison in the tree
- **WHEN** Dev is checked, then Cuisine, then IA, Maison and Dev unchecked, in that order
- **THEN** the main category was Maison, then Dev, then Cuisine

#### Scenario: Unchecking the last category puts the item in À trier and says it
- **GIVEN** « Ranger » opened on an item in IA only
- **WHEN** IA is unchecked, then Cuisine checked
- **THEN** « Sans catégorie, l'élément est dans À trier. » was shown and `{"category_id":null,"secondary_category_ids":[]}` received, then Cuisine carries « Principale » and the sentence is gone

### Requirement: Ranger also gives the type
Under the categories, « Ranger » SHALL show the types under « Type », the current one marked, the proposed ones with « Proposé », then « Nouveau type », which opens the creation of a type (`classification-actions`). A touch on another type SHALL save it at once, with or without network, and the sheet SHALL stay open; for an item with a fiche it SHALL say « La fiche garde sa mise en forme. » (RG-57, RG-60, RG-63, RG-102).

#### Scenario: A category and a type are given in one sheet
- **GIVEN** « Ranger » opened on an item in Dev, of type Astuce
- **WHEN** Cuisine is checked, then Tuto touched
- **THEN** the server received two `PATCH /api/items/{id}`, one with the categories only and one with `{"content_type":"tutorial"}`, Tuto is marked, and « Ranger » is still open

#### Scenario: A type created from Ranger can be given at once
- **GIVEN** « Ranger » opened on an item of type Astuce, with network
- **WHEN** « Nouveau type » is touched, the type Podcast created, and its form closed
- **THEN** « Ranger » lists Podcast, the item is still of type Astuce, and a touch on Podcast gives it

### Requirement: The type is chosen from the header
Touching the type in the header, or « Choisir un type » when the item has none, SHALL open the list of the types, the current one marked, the proposed ones with « Proposé »; a touch on another one SHALL save it at once, with or without network, and close the sheet. For an item with a fiche, it SHALL say « La fiche garde sa mise en forme. », and MUST NOT propose an analysis (RG-57, RG-60, RG-63, RG-73, RG-102).

#### Scenario: A type is chosen in two touches
- **GIVEN** the fiche of an item of type Astuce, with the `tip` example fiche
- **WHEN** Astuce is touched in the header, then Tuto
- **THEN** « La fiche garde sa mise en forme. » was visible, the server received one `PATCH /api/items/{id}` with `{"content_type":"tutorial"}`, the sheet is closed, the header shows « Tuto » and the fiche is unchanged

#### Scenario: An item without a type is given one
- **GIVEN** the fiche of a private item without type
- **WHEN** « Choisir un type » is touched, then Note
- **THEN** the header shows « Note », and nothing else than this write was sent for the item

#### Scenario: Touching the current type writes nothing
- **GIVEN** the choice of the type of an item of type Astuce
- **WHEN** Astuce is touched
- **THEN** the sheet is closed, and nothing was sent nor queued

### Requirement: A filing made from the fiche can be undone
Once « Ranger » or the choice of the type is closed after a change, a message SHALL say what the item is now, « Rangé dans <main category>. » or « Dans À trier. » when its categories changed, followed by « Type : <type>. » when its type did, with « Annuler », which SHALL write back what it was just before the first change made in the sheet. An item that is no longer where the last change put it, moved from elsewhere or that change refused, SHALL get no message for it. A type given to an item that had none is said without « Annuler », or stays and is said to when « Annuler » brings back the categories. When one of the categories to bring back no longer exists, nothing SHALL be written for them and a message SHALL say it (RG-60, RG-74, RG-102).

#### Scenario: Annuler brings back every category
- **GIVEN** an item in IA, and in Infra as another category, both unchecked in « Ranger », then Cuisine checked, and the sheet closed
- **WHEN** « Annuler » is pressed in « Rangé dans Cuisine. »
- **THEN** the header shows IA and « Aussi dans Infra », and the last request received is `{"category_id":<IA>,"secondary_category_ids":[<Infra>]}`

#### Scenario: A filing that ends as it began says nothing
- **GIVEN** « Ranger » opened on an item in Dev
- **WHEN** Cuisine is checked, then unchecked, and the sheet closed
- **THEN** the item is in Dev only, and no message is shown

#### Scenario: An item moved from elsewhere after the last gesture is not said
- **GIVEN** « Ranger » opened on an item in IA, and Cuisine checked
- **WHEN** a sync brings the item moved to Maison, and the sheet is closed
- **THEN** no message is shown, the item is in Maison, and nothing else was sent

#### Scenario: Annuler brings back the type
- **GIVEN** an item of type Astuce given the type Tuto from the header
- **WHEN** « Annuler » is pressed in « Type : Tuto. »
- **THEN** the header shows « Astuce », and the last request received is `{"content_type":"tip"}`

#### Scenario: Annuler brings back the categories and the type
- **GIVEN** an item in Dev, of type Astuce, put in Cuisine only and given the type Tuto in one opening of « Ranger »
- **WHEN** « Annuler » is pressed in « Rangé dans Cuisine. Type : Tuto. »
- **THEN** the header shows Dev and « Astuce »

#### Scenario: A first type is said without Annuler
- **GIVEN** an item without type given the type Note from the header
- **WHEN** the message « Type : Note. » is shown
- **THEN** it has no « Annuler »

#### Scenario: Annuler brings back the categories and leaves a first type
- **GIVEN** an item in Dev, without type, put in Cuisine too and given the type Note in one opening of « Ranger »
- **WHEN** « Annuler » is pressed in « Rangé dans Dev. Type : Note. »
- **THEN** the item is in Dev only, « Le type reste : Note. » is said, and no write of the type was sent

#### Scenario: A category deleted meanwhile is not brought back
- **GIVEN** an item moved from IA to Cuisine in « Ranger », the sheet closed, then IA deleted from elsewhere and the copy synced
- **WHEN** « Annuler » is pressed
- **THEN** « Une de ces catégories n'existe plus. L'élément reste où il est. » is said, nothing is sent, and the header shows Cuisine

#### Scenario: A message stands above what floats over a fiche
- **GIVEN** a fiche with its button « Sommaire » at the bottom
- **WHEN** its item is filed from « Ranger », the sheet is closed, then the user goes back to the list
- **THEN** the message stands above the button as soon as it is shown, and above the tabs alone once on the list

### Requirement: The Corriger sheet corrects the categories, the type and the tags
« Corriger… » SHALL open the sheet « Corriger » with the rows Catégorie, Type and Tags showing their current value; each opens its choice, that of the category being the tree of « Ranger », with the same gestures; « OK » writes each changed field alone, with or without network, and « Annuler » writes nothing. A category that leaves the copy while the sheet is open SHALL leave the draft alone, the rest of it staying: the one it was merged into takes its place when the item was in it, else the main one gives its place to the first of the others. A draft left without any by this SHALL go back to the categories of the item; one the user emptied SHALL stay in À trier. When « OK » could not keep a change on the iPhone, « Enregistrement impossible » SHALL be said and the sheet SHALL stay open with its draft; « OK » again SHALL write only what was not kept. The sheet SHALL open for any item of the copy by its id (RG-50, RG-58, RG-60, RG-73, RG-102).

#### Scenario: Corriger shows the current values
- **GIVEN** an item in Dev › Java & Spring, of type Article technique, tagged `java`
- **WHEN** « Corriger… » is chosen
- **THEN** the sheet shows « Java & Spring », « Article technique » and `java`

#### Scenario: OK writes only the field that changed
- **GIVEN** the Corriger sheet of an item in Dev
- **WHEN** Dev is unchecked, Cuisine checked and « OK » pressed
- **THEN** the server received exactly one `PATCH /api/items/{id}` with `{"category_id":<Cuisine>,"secondary_category_ids":[]}`, and the fiche shows « Cuisine »

#### Scenario: Two changed fields are written apart
- **GIVEN** the Corriger sheet of an item
- **WHEN** another type is chosen, another category checked and « OK » pressed
- **THEN** the server received two `PATCH /api/items/{id}`, one with `content_type` only and one with the categories only

#### Scenario: A proposed category is marked and can be chosen
- **GIVEN** a proposed category Kubernetes in the copy
- **WHEN** the category choice is opened and Kubernetes checked
- **THEN** it carried « Proposée », « Une correction n'est jamais défaite par une réanalyse. » was visible, and « OK » sends it

#### Scenario: The type choice lists the types with their proposals
- **GIVEN** a copy holding the 7 starting types and a proposed type Guide vidéo
- **WHEN** the type choice is opened
- **THEN** the 8 types are listed, Guide vidéo with « Proposé »

#### Scenario: Annuler and an unchanged value write nothing
- **GIVEN** the Corriger sheet of an item
- **WHEN** a category is checked and « Annuler » pressed, then the sheet is opened again and « OK » pressed without change
- **THEN** no write was sent nor queued

#### Scenario: The sheet opens by an item id
- **GIVEN** an item of the copy and an id the copy does not hold
- **WHEN** the Corriger sheet is opened by the item's id, then by the unknown id
- **THEN** the first shows the item's values, the second « Cet élément n'est plus dans ta bibliothèque. »

#### Scenario: The category choice tells apart two categories of the same name
- **GIVEN** a copy holding Tech, Dev under it and Outils under Dev, and Maison, with its own subcategory Outils, and an item
- **WHEN** « Corriger… » is chosen on the item, the category choice opened, and Tech, Dev and Maison unfolded
- **THEN** one is read « Outils, dans Tech › Dev » and the other « Outils, dans Maison », both show « Outils » only, and Maison is read without a place

#### Scenario: Unchecking its only category puts the item in À trier with OK
- **GIVEN** the Corriger sheet of an item in Dev
- **WHEN** Dev is unchecked in the category choice, then « OK » pressed
- **THEN** the row Catégorie read « À trier », and the server received `{"category_id":null,"secondary_category_ids":[]}` after « OK », nothing before

#### Scenario: Several categories are corrected at once with OK
- **GIVEN** the Corriger sheet of an item in IA
- **WHEN** Infra is checked in the category choice, « Corriger » pressed to go back, then « OK »
- **THEN** the row Catégorie read « IA, Infra », and the server received one `PATCH /api/items/{id}` with `{"category_id":<IA>,"secondary_category_ids":[<Infra>]}`

#### Scenario: A category of the draft deleted meanwhile leaves the others
- **GIVEN** the Corriger sheet of an item in IA, where Cuisine, Infra then Dev were checked and IA unchecked
- **WHEN** a sync takes Infra out of the copy, then another one Cuisine, and « OK » is pressed
- **THEN** the row Catégorie read « Cuisine, Dev », then « Dev », and the server received `{"category_id":<Dev>,"secondary_category_ids":[]}`

#### Scenario: A draft left without any category goes back to those of the item
- **GIVEN** the Corriger sheet of an item in IA, where Cuisine was checked and IA unchecked
- **WHEN** a sync takes Cuisine out of the copy, and « OK » is pressed
- **THEN** the row Catégorie read « IA », and nothing was sent

#### Scenario: OK that could not be kept leaves the sheet open with its draft
- **GIVEN** the Corriger sheet of an item in Dev, where Cuisine was checked and the type Tutoriel chosen, and an iPhone that cannot keep the categories
- **WHEN** « OK » is pressed, then « OK » again once it can
- **THEN** « Enregistrement impossible » was said, the sheet still showing « Dev, Cuisine » and « Tutoriel », then it is closed, and the server received the type once and the categories once

#### Scenario: A category merged meanwhile gives its place in the draft
- **GIVEN** the Corriger sheet of an item in IA, where Cuisine was checked
- **WHEN** a sync brings IA merged into Infra, and « OK » is pressed
- **THEN** the row Catégorie read « Infra, Cuisine », and the server received `{"category_id":<Infra>,"secondary_category_ids":[<Cuisine>]}`

### Requirement: A fiche opened from a card of the review can be settled there
A fiche opened from a card of the review SHALL show « Corriger » and « Bien rangé » in a bar at its bottom, whatever the scroll, as long as the copy holds the item; at the accessibility text sizes, the bar SHALL end the fiche instead of covering it; opened from anywhere else, the list of the review included, it MUST NOT show them. « Bien rangé » SHALL close the fiche, then, once it is closed, pass its card (`review-screen`), without waiting more than a second for iOS to tell it; « Corriger » SHALL open the sheet « Corriger » above the fiche, which stays open and is not left for it; pressed while that sheet opens, « Bien rangé » SHALL do nothing. Two quick presses on what opens a sheet, here or anywhere in a fiche, SHALL open it once. The bar MUST NOT hide the end of the fiche, which SHALL be counted as seen only above it. Nothing else changes: the whole fiche is there, opening it starts its reading, closing it records its position (RG-60, RG-75, RG-76, RG-148).

#### Scenario: Bien rangé in the fiche closes it and passes the card
- **GIVEN** a review showing the card of Helm, then Tarte tatin, and the fiche of Helm opened from its card
- **WHEN** « Bien rangé » is pressed in the fiche
- **THEN** the review is shown again on the card of Tarte tatin, and the server received no `POST /api/review/done`

#### Scenario: The card leaves once the fiche is closed
- **GIVEN** the fiche of Helm opened from its card, Tarte tatin being next
- **WHEN** « Bien rangé » is pressed, and the fiche has started to close
- **THEN** the card of Helm is still the one shown, then Tarte tatin once the fiche is closed, or within a second when iOS does not tell it

#### Scenario: Corriger in the fiche opens the sheet and keeps the fiche
- **GIVEN** the fiche of Helm opened from its card, and a server that accepts writes
- **WHEN** « Corriger » is pressed, the type changed to Article technique, and « OK » pressed
- **THEN** the fiche of Helm is still shown, with « Article technique » and its two buttons, and going back shows the card of Helm with « Article technique »

#### Scenario: Bien rangé pressed while Corriger opens does nothing, and answers once it is closed
- **GIVEN** the fiche of Helm opened from its card
- **WHEN** « Corriger » then « Bien rangé » are pressed before the sheet covers them, the sheet closed with « Annuler », and « Bien rangé » pressed again
- **THEN** the sheet « Corriger » was shown, then the fiche of Helm, then the review on its next card

#### Scenario: Two presses on Corriger open one sheet
- **GIVEN** the card of Helm, then its fiche opened from it
- **WHEN** « Corriger » is pressed twice in a row on each, and « Annuler » once
- **THEN** each time, the screen « Corriger » was pressed on is shown again

#### Scenario: Corriger in a short fiche does not mark it as read, going back does
- **GIVEN** the fiche of an item to read, opened from its card, whose end shows without scrolling
- **WHEN** « Corriger » is pressed, the sheet closed with « Annuler », then « Bien rangé » pressed
- **THEN** the item was still in progress once the sheet was closed, and is read once the fiche is

#### Scenario: At the largest text sizes the bar ends the fiche instead of covering it
- **GIVEN** the fiche of Helm opened from its card
- **WHEN** it is shown at a standard text size, then at an accessibility size
- **THEN** « Corriger » and « Bien rangé » are over the bottom of the screen, their height left free under the fiche, then are the last lines of the fiche, nothing being covered

#### Scenario: A fiche opened from elsewhere has no such bar
- **GIVEN** the same item in « À lire », in the Bibliothèque and in the list of the review
- **WHEN** its fiche is opened from each
- **THEN** « Bien rangé » is absent from the three

#### Scenario: The fiche opened from a card is whole
- **GIVEN** the example fiche of each content type, in a review
- **WHEN** each is opened from its card
- **THEN** each shows every section it shows when opened from the Bibliothèque

#### Scenario: The bar does not count as fiche already seen
- **GIVEN** a fiche opened from its card, whose template ends 3 000 points down a content of 4 000, in a visible area of 800 of which the bar covers 80
- **WHEN** it is scrolled to 2 200, then to 2 280
- **THEN** the progress shown is less than 100 %, then 100 %

#### Scenario: An item whose last analysis failed is settled the same way
- **GIVEN** a review showing the card of an item whose last analysis failed after an earlier one, with « Échec »
- **WHEN** its card is touched
- **THEN** its earlier fiche is shown whole with its notice, « Corriger » and « Bien rangé » at its bottom

#### Scenario: An item the copy does not hold yet has no bar
- **GIVEN** a review showing the card of an item the copy does not hold yet
- **WHEN** its card is touched
- **THEN** its screen says that it is not in the copy, without « Corriger » nor « Bien rangé », and going back shows the same card

#### Scenario: Opening a fiche from a card starts its reading
- **GIVEN** a review showing the card of an item to read, with a fiche
- **WHEN** the card is touched, then the user goes back
- **THEN** the item is in progress, and the card alone, before the touch, had changed nothing

### Requirement: The essential comes first in every fiche
A fiche SHALL show, in this order: its essential, in larger text and without a box; its facts; its main gesture, when it has one; its sections. The essential SHALL be « TL;DR » (`tech_article`), « Objectif » (`tutorial`), « Astuce » (`tip`), « À faire » (`place`), « C'est quoi » (`resource`), « L'idée » (`note`) and the summary (`generic`); a recipe SHALL start with its portions and its times. An essential of more than 240 characters SHALL be shown whole, in the size of the text. A type created by the user or proposed by the AI, whose fiche is `generic`, SHALL be shown the same way as any other (RG-41, RG-42, RG-43, ADR-0011).

#### Scenario: The essential is above everything else of the fiche
- **GIVEN** in turn the example fiche of each content type
- **WHEN** it is opened
- **THEN** its essential, or the portions of a recipe, comes before any fact, any gesture and any section title of the fiche

#### Scenario: What a place is for comes before where it is
- **GIVEN** an item whose fiche is the `place` example
- **WHEN** its fiche is opened
- **THEN** « À faire » and its text come first, then « Café Exemple », « café, brunch » and « Lille », then « Ouvrir dans Plans », then « Infos pratiques »

#### Scenario: A long essential is whole
- **GIVEN** a `generic` fiche whose summary has 1 200 characters
- **WHEN** its fiche is opened
- **THEN** the whole summary is visible, in the size of the text of the sections

#### Scenario: A type the user created is shown as the others
- **GIVEN** an item of a type created by the user, with a `generic` fiche of four sections and « Points clés »
- **WHEN** its fiche is opened
- **THEN** its summary comes first, in larger text, then « Points clés », then its four sections, with a « Sommaire »

### Requirement: The main gesture of a fiche is at its top
« Pas à pas » for a recipe or a tutorial with steps and « Ouvrir dans Plans » for a place SHALL be a full button under the facts, before the first section. « Pas à pas » SHALL also stay beside « Étapes ». The other gestures stay where what they act on is: the shopping list under the ingredients, « Copier » on its block, a link on its line (RG-43, RG-109, RG-150, ADR-0011).

#### Scenario: Pas à pas is at the top and beside the steps
- **GIVEN** the fiche of the `recipe` example, then the one of the `tutorial` example
- **WHEN** each is opened
- **THEN** one « Pas à pas » is above « Ingrédients », or above « Prérequis », and one beside « Étapes »

#### Scenario: Both buttons open the whole Pas à pas
- **GIVEN** the fiche of the `recipe` example, « spaghetti » ticked and the portions changed to « 3 personnes »
- **WHEN** « Pas à pas » is opened from the top, « parmesan râpé » ticked, « Suivante » and « Fermer » pressed, then « Reprendre à l'étape 1 » pressed beside « Étapes » and followed to « Terminé »
- **THEN** the first opening starts on « Ingrédients » and the second on « Étape 1 sur 3 », both with the ticks and « 3 personnes », the steps are shown whole with « L'écran reste allumé », the screen is kept awake once per opening and released at each closing, and the fiche then shows both ingredients ticked, « 3 personnes », and the reading position it had

#### Scenario: A recipe without step has no Pas à pas
- **GIVEN** the `recipe` example without step
- **WHEN** its fiche is opened
- **THEN** « Pas à pas » is not shown

### Requirement: A fiche reads well with one section as with fifteen
Every text of a fiche SHALL be shown without any gesture to unfold it, and without a limit of lines, at any text size. A running text SHALL have the whole width of the screen but its two margins, less the column of its number or mark, which SHALL go above the text at the accessibility text sizes. Two sections SHALL be told apart by a title that VoiceOver reads as a heading. A place kept for a part that is absent MUST NOT be shown (RG-41, RG-42).

#### Scenario: One section leaves no empty place
- **GIVEN** a `generic` fiche with a summary, one section and no key point
- **WHEN** it is opened
- **THEN** its template shows one heading, the title of that section, and neither « Points clés », « Sommaire » nor a line between parts is shown

#### Scenario: Fifteen sections are all open
- **GIVEN** a `generic` fiche of fifteen sections
- **WHEN** it is opened
- **THEN** the fifteen texts are on the screen, and nothing offers to show more

#### Scenario: Every title is a heading
- **GIVEN** in turn the example fiche of each content type with two free sections where its template allows them
- **WHEN** VoiceOver goes from heading to heading
- **THEN** it finds each title the « Sommaire » would list, in the same order

#### Scenario: Nothing is cut at the largest text size
- **GIVEN** the example fiche of each content type, at the largest accessibility text size
- **WHEN** it is opened
- **THEN** no text of the fiche has a limit of lines, and the numbers of the steps are above their text

### Requirement: The fiche says in words where each thing comes from
Under its header, an item with a fiche SHALL say « Écrit par l'IA d'après … », followed by what the AI really read: « l'article » for a `tech_article` fiche and « la page » for another link; « l'aperçu de la page » when only the preview of the page could be read; « la description de la vidéo » for a YouTube video, a channel or a list being a page as any other; « le reel » or « la publication Instagram » with the parts that « Sources : » names, « la légende du reel » when only its caption was read, « l'aperçu du reel » when nothing of it was; « ta note »; « ton image ». For a link to `http` or `https` this line SHALL open the original, a failure being said under it. Below the fiche, the annotations and the note SHALL be under « Noté par toi », and « Ouvrir l'original » and what a machine read from it under « L'original ». None of these words SHALL say whether the site accepts the AI (RG-22, RG-23, RG-45, RG-104, RG-106, RG-107, RG-145).

#### Scenario: An article says it was read by the AI
- **GIVEN** a link read whole with a `tech_article` fiche, then one with a `resource` fiche
- **WHEN** each is opened
- **THEN** « Écrit par l'IA d'après l'article » is under the header of the first, and « Écrit par l'IA d'après la page » under the one of the second

#### Scenario: The line opens the original
- **GIVEN** the fiche of a link to `https://example.com/a`
- **WHEN** « Écrit par l'IA d'après la page » is pressed, then again on an iPhone that refuses to open it
- **THEN** the iPhone is asked to open `https://example.com/a`, then « Impossible d'ouvrir l'original. » is visible under the line

#### Scenario: A page that could not be read is not claimed
- **GIVEN** a link whose extraction is `fallback`, with a fiche
- **WHEN** it is opened
- **THEN** « Écrit par l'IA d'après l'aperçu de la page » is visible, and neither « l'article » nor « la page » alone is said

#### Scenario: A video is said to be known by its description
- **GIVEN** links to a video of `youtube.com`, `m.youtube.com` and `youtu.be`, each with a fiche
- **WHEN** each is opened
- **THEN** « Écrit par l'IA d'après la description de la vidéo » is visible

#### Scenario: A channel is not said to be a video
- **GIVEN** a link to a channel of `youtube.com` whose extraction is `fallback`, with a fiche
- **WHEN** it is opened
- **THEN** « Écrit par l'IA d'après l'aperçu de la page » is visible

#### Scenario: A link that cannot be opened is not a button
- **GIVEN** an item with a fiche whose address is neither `http` nor `https`
- **WHEN** it is opened
- **THEN** its origin is said, is not a button, and « Ouvrir l'original » is not shown

#### Scenario: A reel names what was read of it
- **GIVEN** a reel whose fiche was written from its caption, its voice and its screen, one whose voice was heard after its fiche, and one with a caption that was never listened to nor looked at
- **WHEN** each is opened
- **THEN** the first says « Écrit par l'IA d'après le reel : légende, voix, écran », the second does not name the voice, and the third says « Écrit par l'IA d'après la légende du reel »

#### Scenario: A note and an image say so without a link
- **GIVEN** a note and an image, each with a fiche
- **WHEN** each is opened
- **THEN** « Écrit par l'IA d'après ta note » and « Écrit par l'IA d'après ton image » are visible, and neither is a button

#### Scenario: What the user wrote is apart
- **GIVEN** a link with a fiche, annotations and a capture note
- **WHEN** it is opened
- **THEN** « Noté par toi » is below the fiche and above « Mes annotations » and « Note de capture », and « L'original » is above « Ouvrir l'original »

#### Scenario: Without fiche nothing is said to be written
- **GIVEN** an item without fiche, waiting, private or kept as a link
- **WHEN** it is opened
- **THEN** « Écrit par l'IA » is not shown

### Requirement: The cover of a fiche fills the width and follows the scroll
The cover of a fiche SHALL be as wide as the screen, right under the native bar. Pulled down at the top, it SHALL grow from its lower edge to fill the space opened, and come back with the finger; scrolled, its image SHALL leave slower than the text, inside its frame. The place of the text below it MUST NOT depend on any of this. It SHALL stay still with reduced motion, and MUST NOT grow in a fiche that grew from a card (`card-opening`), where pulling down closes the fiche. Without a cover, the pattern of the item SHALL do the same (`item-covers`); the fiche of a captured image has neither: it shows the image itself, which does not follow the scroll (RG-76, RG-147, ADR-0051).

#### Scenario: The cover grows when the fiche is pulled
- **GIVEN** the fiche of a link with a cover drawn 200 points high
- **WHEN** it is pulled 50 points below its rest
- **THEN** the cover is drawn 250 points high from the same lower edge, and the header keeps its place in the content

#### Scenario: The cover leaves slower than the text
- **GIVEN** the same fiche
- **WHEN** it is scrolled by 100 points
- **THEN** the image moved less than the header, and nothing is drawn outside its frame

#### Scenario: The cover stays still with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** the fiche is pulled, then scrolled
- **THEN** the cover keeps its size, and moves with the text

#### Scenario: A fiche opened from a card of the review does not stretch its cover
- **GIVEN** a link with a cover, opened from a card of the review
- **WHEN** it is pulled down
- **THEN** its cover keeps its size

#### Scenario: A fiche opened from « Reprendre la lecture » does not stretch its cover
- **GIVEN** a link in progress with a cover, opened from « Reprendre la lecture »
- **WHEN** it is pulled down
- **THEN** its cover keeps its size, and the bar of the review is not shown

#### Scenario: The cover still stretches in a fiche opened by a push
- **GIVEN** a link to read with a cover, on a card of « À lire » and on a row of a list
- **WHEN** it is opened from the card, from « Ouvrir » of its menu, then from the row, and pulled down each time
- **THEN** its cover keeps its size the first time, and grows the two others

### Requirement: A scroll does not redraw the fiche
The whole fiche SHALL be drawn at its opening, whatever its length, so that its text can be selected, read by VoiceOver, measured and gone to. While it is scrolled, only the progress, the percentage said by its header, the reading bar and the title of the native bar SHALL be drawn again, each only when what it says changes; no part of the fiche SHALL be (RG-41, RG-75, RG-149).

#### Scenario: Scrolling redraws no section
- **GIVEN** a fiche of fifteen sections, open
- **WHEN** it is scrolled by the user in sixty steps from 0 to 100 %
- **THEN** none of its sections was drawn again, and its ring shows 100 %

#### Scenario: A fiche of 40,000 characters is whole
- **GIVEN** a `generic` fiche of 40 000 characters in thirty sections
- **WHEN** it is opened
- **THEN** every text of the thirty sections is on the screen, and its « Sommaire » lists the thirty

### Requirement: The fiche shows what the other fiches bring
Below its template and « Lu ✓ », apart from what comes from its own source, the fiche of a linked item SHALL show the heading « Dans tes autres fiches », the words « Lien trouvé et phrase écrite par l'IA » (« Liens trouvés et phrases écrites par l'IA » from two), then for each link the sentence and the title of the other fiche: « Complétée par « … » » when the other is newer, « Complète « … » » when it is older. Beyond three, the first three SHALL show and « Voir les N autres » (« Voir l'autre lien » for one) the rest. Without link nothing SHALL show (RG-144, RG-145).

#### Scenario: The older fiche shows what the newer one brings
- **GIVEN** the fiche of « Installer Orane », linked to the newer « Orane sur un NAS » with « Donne la commande de sauvegarde. »
- **WHEN** it is opened
- **THEN** « Dans tes autres fiches », « Lien trouvé et phrase écrite par l'IA », « Donne la commande de sauvegarde. » and « Complétée par « Orane sur un NAS » » are visible below the template

#### Scenario: The newer fiche shows the older one
- **GIVEN** the same link
- **WHEN** the fiche of « Orane sur un NAS » is opened
- **THEN** « Donne la commande de sauvegarde. » and « Complète « Installer Orane » » are visible

#### Scenario: More than three links are folded
- **GIVEN** an item with five links
- **WHEN** its fiche is opened, then « Voir les 2 autres » pressed
- **THEN** three links are visible, then the five

#### Scenario: An item without link shows no block
- **WHEN** the fiche of an item without link is opened
- **THEN** « Dans tes autres fiches » is not shown

#### Scenario: An item of an older server or copy shows no block
- **GIVEN** an item of the copy without the `related` member
- **WHEN** its fiche is opened
- **THEN** the fiche is shown whole, without the block

#### Scenario: A link to an item that is not in the copy is not shown
- **GIVEN** an item with two links, one of them to an item the copy does not hold
- **WHEN** its fiche is opened
- **THEN** one link is visible, and nothing says that another is missing

#### Scenario: A link follows the title of its fiche
- **GIVEN** a link to an item whose title then changes in the copy
- **WHEN** the fiche is opened
- **THEN** the link shows the new title

### Requirement: A link opens the other fiche
Pressing a link SHALL open the other fiche from the copy, also offline, and going back SHALL show the first fiche where it was left. VoiceOver SHALL read a link as one button, the relation and the title, then the sentence (RG-97, RG-102, RG-145).

#### Scenario: A link opens its fiche offline
- **GIVEN** the sync state offline and two linked items in the copy
- **WHEN** the link is pressed
- **THEN** the other fiche is shown

#### Scenario: A link is read as one button
- **WHEN** the fiche of « Installer Orane » of the scenarios above is read by VoiceOver
- **THEN** a button is named « Complétée par Orane sur un NAS. Donne la commande de sauvegarde. »

### Requirement: The links move nothing in the fiche
A link that comes, changes or leaves while the fiche is open SHALL NOT move the text being read, the reading position nor the read status, which are measured on the template only (RG-75, RG-76, RG-144).

#### Scenario: A link that comes while reading moves nothing
- **GIVEN** a fiche open and read to its middle
- **WHEN** a sync brings a link
- **THEN** the block is there below the template, and the position shown, the scroll offset and the read status are unchanged

### Requirement: A link is removed from the fiche, with the network
Each link SHALL have a button « Retirer », named « Retirer le lien avec … » for VoiceOver, which asks « Retirer ce lien ? » with « Les deux fiches restent. Hippo ne les reliera plus, même après une nouvelle analyse. ». Once the server answered `204` or `404` the link SHALL leave the fiche and a sync be asked; without answer nothing changes and it is said. Offline the button SHALL be disabled with « Disponible avec le réseau » (RG-102, RG-144).

#### Scenario: A confirmed removal takes the link away
- **GIVEN** the fiche of a linked item and a server that answers `204`
- **WHEN** « Retirer » is pressed, then « Retirer » in the confirmation
- **THEN** the server received `DELETE /api/items/{item_id}/related/{other_id}`, and the link is no longer shown before any sync

#### Scenario: Annuler keeps the link
- **WHEN** « Retirer » is pressed, then « Annuler »
- **THEN** no request was sent and the link is still shown

#### Scenario: A link already gone leaves without a message
- **GIVEN** a server that answers `404`
- **WHEN** the removal is confirmed
- **THEN** the link is no longer shown, no error is said, and a sync is asked

#### Scenario: A removal without answer is said
- **GIVEN** a server that does not answer
- **WHEN** the removal is confirmed
- **THEN** « Retrait impossible : serveur injoignable. Réessaie avec le réseau. » is shown and the link is still shown

#### Scenario: Offline a link cannot be removed
- **GIVEN** the sync state offline
- **WHEN** the fiche of a linked item is opened
- **THEN** its links are visible, and « Retirer » is disabled with « Disponible avec le réseau »

#### Scenario: The links log nothing
- **WHEN** the fiche of a linked item is opened, a link pressed, then removed with a server that answers `500`
- **THEN** no console output holds a title nor the sentence

### Requirement: The fiche shows what was found on the web, apart
Below its template and « Lu ✓ », before « Dans tes autres fiches », the fiche of an item with a supplement SHALL show the heading « Trouvé sur le web », the words « Recherché et écrit par l'IA le … » with the date of the search in full, then each sentence, followed by « Source : » or « Sources : » and the name of each site, with its rank when several pages of a sentence are on the same site. Without supplement nothing SHALL show, neither a waiting state nor a failure (RG-143, RG-145).

#### Scenario: A supplement is shown below the fiche
- **GIVEN** an item with a supplement of 22 December 2026: « Orane est sous licence MIT. », cited from `orane.example`
- **WHEN** its fiche is opened
- **THEN** « Trouvé sur le web », « Recherché et écrit par l'IA le 22 décembre 2026 », « Orane est sous licence MIT. » and « Source : orane.example » are visible below the template

#### Scenario: A sentence with several pages names them all
- **GIVEN** a sentence cited from `orane.example` and `tyl.example`
- **WHEN** the fiche is opened
- **THEN** « Sources : », `orane.example` and `tyl.example` are visible under it

#### Scenario: Two pages of the same site are told apart
- **GIVEN** a sentence cited from two pages of `orane.example` and one of `tyl.example`
- **WHEN** the fiche is opened
- **THEN** « orane.example (1) », « orane.example (2) » and « tyl.example » are visible, and VoiceOver reads the second as « Source : orane.example, page 2 sur 2, ouvre le navigateur »

#### Scenario: The web comes before the other fiches
- **GIVEN** an item with a supplement and a link to another fiche
- **WHEN** its fiche is opened
- **THEN** the order is the template, « Trouvé sur le web », « Dans tes autres fiches », then the annotations

#### Scenario: An item without supplement shows no block
- **GIVEN** two items, one without supplement and one of an older server or copy, without the `web_supplement` member
- **WHEN** their fiches are opened
- **THEN** both are shown whole, without « Trouvé sur le web »

#### Scenario: An item without fiche shows no supplement
- **GIVEN** an item with a supplement and without fiche
- **WHEN** it is opened
- **THEN** « Trouvé sur le web » is not shown

#### Scenario: A private item shows the supplement it has
- **GIVEN** a private item with a supplement
- **WHEN** its fiche is opened
- **THEN** the supplement is visible

### Requirement: A site opens its page
Pressing the name of a site SHALL open the cited page outside the app, whatever the sync state, and SHALL say « Impossible d'ouvrir le lien. » when it cannot. VoiceOver SHALL read the heading as a heading, each sentence, then each site as a link named « Source : orane.example, ouvre le navigateur » (RG-45, RG-145).

#### Scenario: A site opens its page
- **GIVEN** the sync state offline, and a sentence cited from `https://orane.example/licence`
- **WHEN** « orane.example » is pressed
- **THEN** the iPhone is asked to open `https://orane.example/licence`

#### Scenario: A page that cannot be opened is said
- **GIVEN** an iPhone that refuses to open the address
- **WHEN** the site is pressed
- **THEN** « Impossible d'ouvrir le lien. » is visible

#### Scenario: An address that is not a web page is not opened
- **GIVEN** a supplement of a faulty server whose address is `javascript:alert(1)`
- **WHEN** the fiche is opened
- **THEN** the sentence is visible, the site is named without a link, and nothing can be opened

#### Scenario: A site is read as a link
- **WHEN** the fiche of the first scenario is read by VoiceOver
- **THEN** a link is named « Source : orane.example, ouvre le navigateur »

### Requirement: The supplement moves nothing in the fiche
A supplement that comes, changes or leaves while the fiche is open SHALL NOT move the text being read, the reading position nor the read status, which are measured on the template only (RG-75, RG-76, RG-143).

#### Scenario: A supplement that comes while reading moves nothing
- **GIVEN** a fiche open and read to its middle
- **WHEN** a sync brings a supplement
- **THEN** the block is there below the template, and the position shown, the scroll offset and the read status are unchanged

### Requirement: The supplement is removed from the fiche, with the network
The block SHALL have one button « Retirer », named « Retirer ce qui a été trouvé sur le web » for VoiceOver, which asks « Retirer ce qui a été trouvé sur le web ? » with « La fiche reste. Hippo ne cherchera plus sur internet pour cet élément, même après une nouvelle analyse. ». Once the server answered `204` or `404` the block SHALL leave the fiche and a sync be asked; without answer nothing changes and it is said. Offline the button SHALL be disabled with « Disponible avec le réseau » (RG-102, RG-143).

#### Scenario: A confirmed removal takes the supplement away
- **GIVEN** the fiche of an item with a supplement, and a server that answers `204`
- **WHEN** « Retirer » is pressed, then « Retirer » in the confirmation
- **THEN** the server received `DELETE /api/items/{item_id}/web-supplement`, and « Trouvé sur le web » is no longer shown before any sync

#### Scenario: Annuler keeps the supplement
- **WHEN** « Retirer » is pressed, then « Annuler »
- **THEN** no request was sent and the supplement is still shown

#### Scenario: A supplement already gone leaves without a message
- **GIVEN** a server that answers `404`
- **WHEN** the removal is confirmed
- **THEN** the supplement is no longer shown, no error is said, and a sync is asked

#### Scenario: A removal of the supplement without answer is said
- **GIVEN** a server that does not answer
- **WHEN** the removal is confirmed
- **THEN** « Retrait impossible : serveur injoignable. Réessaie avec le réseau. » is shown and the supplement is still shown

#### Scenario: Offline the supplement cannot be removed
- **GIVEN** the sync state offline
- **WHEN** the fiche of an item with a supplement is opened
- **THEN** the supplement is visible, and « Retirer » is disabled with « Disponible avec le réseau »

#### Scenario: The supplement logs nothing
- **WHEN** the fiche of an item with a supplement is opened, a site pressed, then the supplement removed with a server that answers `500`
- **THEN** no console output holds a sentence, an address nor the name of a site

### Requirement: The titles of a fiche rise at its first reading
In a fiche that arrives (« The first screen of a fiche arrives once »), the title of the item SHALL rise from behind its line with its header, and the title of each section further down SHALL rise as its section enters, once each. Where the first screen does not arrive, a fiche opened from the review included, its titles SHALL be at their place at once. In a fiche already read, or opened again, every title SHALL be at its place and every stroke whole, at once; where nothing was read when the item was opened, the scroll SHALL draw the strokes, whatever the opening. A title SHALL stay what the « Sommaire » and VoiceOver go to, and the one of the item SHALL still be copied by a long press (RG-76, RG-149, ADR-0051).

#### Scenario: The titles of a fiche rise at its first reading
- **GIVEN** a `tech_article` fiche never read, longer than the screen
- **WHEN** it is opened, then scrolled to its end by the user
- **THEN** the title of the item rose with its header, then the one of each section once, as it came into view

#### Scenario: The titles of a fiche already read are simply there
- **GIVEN** a fiche read up to 40 %, another one « Lu », and one never read, opened from a card of the review
- **WHEN** each is opened
- **THEN** no title of its first screen rises; in the first two no title further down does either and every stroke is whole, in the third the scroll draws the strokes

#### Scenario: The « Sommaire » finds titles at their place
- **GIVEN** a fiche at its first reading, its sections not reached yet
- **WHEN** a section is chosen in the « Sommaire »
- **THEN** every title is at its place before the page moves, and VoiceOver is on the title chosen

### Requirement: The first screen of a fiche arrives once
A fiche opened before any of it was read SHALL bring in turn its header with its origin, then its essential (the portions of a recipe), then its facts: each rises by 24 points and fades in, in 400 ms, 60 ms after the one before; with reduced motion they only fade in, together, in 160 ms. Everything else is there at once. A fiche of which 1 % or more was read, or that is « Lu », SHALL be simply there, its sections further down too, as SHALL a fiche opened again since the app started, even left unread, one that another analysis brings while the item is open, and the first screen of a fiche opened from a card of the review. One that grows from another card SHALL arrive as it grows. What arrives MUST be visible by default: a movement that does not start hides nothing (RG-76, ADR-0051).

#### Scenario: The first screen arrives in turn
- **GIVEN** a `place` fiche never read
- **WHEN** it is opened
- **THEN** its header and its origin arrive at once, « À faire » 60 ms later and its facts 120 ms later, and each is visible even if its movement does not start

#### Scenario: A fiche already read does not arrive again
- **GIVEN** a fiche read up to 40 %, another one « Lu », one just read up to 40 % and left, and one just opened and left unread
- **WHEN** each is opened
- **THEN** its first screen and every section further down are at their place, fully visible, and none moves when scrolled into view

#### Scenario: A fiche that comes while the item is open is simply there
- **GIVEN** an item open without fiche, and a fiche open that a sync replaces by another analysis
- **WHEN** the fiche comes
- **THEN** no part of it arrives nor waits for the scroll

#### Scenario: A fiche never read arrives as its card grows
- **GIVEN** the app just started, a fiche in progress at 0 %, one to read and a forgotten one, never read
- **WHEN** each is opened from its card of Aujourd'hui, then another from a card of the review
- **THEN** the first screen of the three arrives in turn, and that of the last is at its place at once
