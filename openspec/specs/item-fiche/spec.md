# item-fiche Specification

## Purpose
The fiche screen of the iPhone app: what an item shows (cover, the shared preview of a post of Reddit, header, what the AI read to write the fiche, notices, the template of its fiche by content type, its free sections after it, or the fallback, or the reason it has none, coloured and copyable code blocks, the recipe's ingredient ticks, the way into « Pas à pas » (`step-by-step`), « Ouvrir dans Plans », the ways into « Ranger » (`filing-sheet`), which files it and gives its type, what its other fiches bring (`related-items`), what the capture note left out, added and asked (`note-requests`), and the sheet « Ma note » that changes it, what the user noted, original, image and how it is looked at closely, what a reel was written from and its transcript, what the item has cost), how its text takes its ink and what is under it enters at the first reading, how its end is told, how it is said to be read and what is offered next, how its reading is recorded, and every action of its menu, with its confirmation and its behaviour without network (E5-04).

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
Opening an item « À lire » that has a fiche SHALL record the position 0, so that it is read from then on, unless the queue of writes already says that it is read, or how far this same analysis was read; opening an item already read, its place kept or not, SHALL record nothing at opening; opening an item without fiche SHALL never record a position (RG-75, RG-76).

#### Scenario: Opening a fiche to read puts it in progress
- **GIVEN** an item to read with a fiche
- **WHEN** its fiche is opened
- **THEN** the server received `PUT /api/items/{id}/progress` with `{"read_progress":0}`, and its row in the library is read « lu »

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
While a fiche is shown, its position SHALL be recorded every 5 seconds when it changed by 1 % or more since the last one recorded, at once when it reaches 95 %, at once too when it first rounds to 1 % in a fiche whose end was not reached, and when the fiche is left. A place kept SHALL go when its fiche is left at its very top, under 1 %, or goes to the background there, not while it is still read. A fiche whose end does not show without scrolling, pulled down at its top and never scrolled below it since its opening, MUST NOT be read for it: nothing SHALL be recorded, and its place SHALL be kept. The screens SHALL show the last place once the fiche is left, with or without network. Leaving a fiche whose end does not show without scrolling, and that was not scrolled since its last position was recorded, SHALL record nothing. An item read stays read when its position goes back (RG-75, RG-76).

#### Scenario: The position is recorded every five seconds while it changes
- **GIVEN** an item in progress at 10 % with a fiche, opened
- **WHEN** it is scrolled to 40 %, 5 seconds pass, then 5 more seconds pass without scrolling
- **THEN** the server received one progress request with `{"read_progress":0.4}` and no other

#### Scenario: Leaving the fiche records its position
- **GIVEN** an item in progress with a fiche, opened and scrolled to 62 %
- **WHEN** the back button is pressed before 5 seconds
- **THEN** the server received `{"read_progress":0.62}`, and its row in the library shows « 62 % » beside its check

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

#### Scenario: The first lines scrolled keep the place at once
- **GIVEN** an item to read with a fiche, just opened
- **WHEN** it is scrolled to 3 %
- **THEN** before 5 seconds passed, the server received `{"read_progress":0}` then `{"read_progress":0.03}`, and the menu of the fiche offers « Ne plus reprendre »

#### Scenario: A fiche left back at its very top has no place any more
- **GIVEN** an item in progress at 20 % with a fiche, opened from « Reprendre la lecture »
- **WHEN** it is scrolled to 30 %, back to its top, then left
- **THEN** the last progress request the server received is `{"read_progress":0}`, and « Reprendre la lecture » is absent

#### Scenario: A place is kept while its fiche shows its top, until it is left
- **GIVEN** an item in progress at 45 % with a fiche, opened from « Reprendre la lecture » without network
- **WHEN** it is scrolled to 0.3 % and 10 seconds pass, then it is left
- **THEN** nothing was recorded before it was left, and « Reprendre la lecture » is absent once it is

#### Scenario: A fiche pulled down at its top keeps its place and the offer
- **GIVEN** an item in progress at 85 % with a fiche, opened from « Reprendre la lecture »
- **WHEN** it is pulled down twice without closing, 10 seconds pass, the app goes to the background, and it is left
- **THEN** « Reprendre à 85 % » was still shown, no position was recorded, and « Reprendre la lecture » still shows it

#### Scenario: A fiche pulled down, then scrolled, is read from there
- **GIVEN** an item in progress at 85 % with a fiche, opened and pulled down
- **WHEN** it is scrolled to 30 % and left
- **THEN** « Reprendre à 85 % » was gone from the first scroll below its top, and the server received `{"read_progress":0.3}`

#### Scenario: Left without network after a pause, the place shown is the last one
- **GIVEN** an item to read with a fiche, just opened without network
- **WHEN** it is scrolled little by little to 45 %, 5 seconds pass without scrolling, and it is left
- **THEN** its row in the library shows « 45 % » beside its check, and its fiche opened again offers « Reprendre à 45 % »

#### Scenario: Leaving a fiche read further on the other iPhone meanwhile changes nothing
- **GIVEN** an item with a fiche, opened, scrolled to 45 %, that position recorded
- **WHEN** a sync brings it at 80 %, and it is left without another scroll
- **THEN** no other position was recorded, and its row in the library shows « 80 % »

### Requirement: The read status can be forced from the menu
The menu SHALL offer « Marquer comme lu » for an item to read, and « Marquer comme non lu » for any other, a fiche just opened included, with or without fiche. While the place of the fiche is kept it SHALL also offer « Ne plus reprendre », right after, which makes the item read without a place. Neither is followed by a message, the fiche showing it; forcing « Non lu » while the fiche is shown SHALL stop recording its position until the fiche is opened again (RG-75, RG-76).

#### Scenario: Marquer comme lu reads the item
- **GIVEN** an item with a fiche, opened, and « Marquer comme non lu » just chosen
- **WHEN** « Marquer comme lu » is chosen
- **THEN** the last progress request the server received is `{"read_status":"read"}`, and « Lu ✓ » is visible

#### Scenario: Marquer comme non lu stops the recording until the fiche is opened again
- **GIVEN** a read item with a fiche, opened
- **WHEN** « Marquer comme non lu » is chosen, the fiche is scrolled to 50 % and left, then opened again
- **THEN** the server received `{"read_status":"to_read"}`, then no position until the second opening, which sent `{"read_progress":0}`

#### Scenario: An item without fiche changes its status only by the gesture
- **GIVEN** an item to read without fiche
- **WHEN** « Marquer comme lu » is chosen
- **THEN** the server received `{"read_status":"read"}` only, and its card reads « Lu »

#### Scenario: A fiche opened by mistake goes back to À lire
- **GIVEN** an item to read with a fiche, just opened from « À lire »
- **WHEN** « Marquer comme non lu » is chosen in its menu, and the fiche left
- **THEN** « À lire » shows the item, and the last progress request the server received is `{"read_status":"to_read"}`

#### Scenario: Ne plus reprendre is in the menu of a fiche left in the middle
- **GIVEN** an item in progress at 40 % with a fiche, and one at 0 %
- **WHEN** each is opened, and « Ne plus reprendre » chosen in the menu of the first
- **THEN** the server received `{"read_status":"read"}`, « Lu ✓ » is visible, « Ne plus reprendre » is no longer in its menu, and never was in that of the second

### Requirement: Reopening a fiche in progress offers to resume
Opening a fiche whose place is kept SHALL show « Reprendre à N % » over the bottom of the fiche, above its reading bar and the bar of the review when they are there, covering neither; it scrolls the fiche to that position. Its ✕, any scroll by the user below the top of the fiche, or a jump of the « Sommaire » SHALL remove it, and so SHALL « Ne plus reprendre », « Marquer comme non lu », and another analysis that replaces the open fiche. Its coming and its leaving MUST NOT move the content. The position resumed SHALL be the one recorded, not the rounded percentage shown: resuming alone MUST NOT mark the fiche « Lu ». What the fiche passes by on its way there MUST NOT be read: the position kept stays the one resumed until the fiche is there or, when a finger stops it on its way, until the user has scrolled a screen from where it stopped, as after a jump (RG-62, RG-75, RG-76, RG-149).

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

#### Scenario: The offer goes once the place is no longer kept
- **GIVEN** an item in progress at 40 % opened, « Reprendre à 40 % » shown, then another the same
- **WHEN** « Ne plus reprendre » is chosen in the menu of the first, « Marquer comme non lu » in that of the second
- **THEN** the offer is gone both times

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
- **THEN** « Réanalyser cette nuit », « Réanalyser maintenant » and « Supprimer » are disabled with « Disponible avec le réseau », and « Épingler », « Annoter », « Marquer comme non lu » and « Corriger… » are enabled

### Requirement: An image item shows its image, loaded on demand
An image item SHALL show its image on top, loaded from `/api/assets/{asset_id}` with the build's token and kept by the system's cache; not loaded, it SHALL say « Image disponible avec le réseau » in the place of the image, a square at most, so that an image no taller than wide comes back without moving the text; pressed, it SHALL show full screen, growing from its place on the fiche. There, a pinch SHALL enlarge it, a double tap SHALL enlarge it where it is touched then give it back its size, and a pull down, a button « Fermer » or the escape gesture of VoiceOver SHALL close it, the image going back to its place. With reduced motion it SHALL fade instead of growing (RG-45, RG-76, RG-90, ADR-0016, ADR-0018).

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

#### Scenario: A pull down closes the image
- **GIVEN** an image shown full screen, at its size
- **WHEN** it is pulled down and let go
- **THEN** it goes back to its place, and the fiche is there

#### Scenario: A double tap enlarges the image where it is touched
- **GIVEN** a long screenshot shown full screen
- **WHEN** it is touched twice
- **THEN** it is as wide as the screen at least, and two more touches give it back its size

#### Scenario: The image fades with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** the image is pressed, then closed
- **THEN** it comes and leaves without growing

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
Pressing the circle of an ingredient SHALL tick it, shown checked and struck through, and pressing it again SHALL untick it, its words being a passage that lifts (RG-164); ticks SHALL last while the fiche stays open, the app in the background included, SHALL never be sent to the server nor written to the copy or the queue, and SHALL be gone when the fiche is opened again (RG-44, decided by Ghislain on 7 December 2026, the circle on 28 December 2026).

#### Scenario: Pressing an ingredient ticks and unticks it
- **GIVEN** the fiche of the `recipe` example
- **WHEN** the circle of « spaghetti » is pressed, then pressed again
- **THEN** it is announced checked, then not checked, and no request was sent

#### Scenario: Ticks are forgotten when the fiche is left
- **GIVEN** the fiche of the `recipe` example with « spaghetti » ticked
- **WHEN** the fiche is left, then opened again
- **THEN** no ingredient is ticked

#### Scenario: A change keeps the ticks
- **GIVEN** the same fiche with « spaghetti » ticked, for « 3 personnes »
- **WHEN** another ingredient is changed, and one is added above « spaghetti »
- **THEN** « spaghetti » alone is ticked, and « 3 personnes » is still visible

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

### Requirement: A fiche opened from a card of the review can be settled there
A fiche opened from a card of the review SHALL show « Plus tard », « Corriger » and « Bien rangé » in a bar at its bottom, whatever the scroll, as long as the copy holds the item; at the accessibility text sizes, the bar SHALL end the fiche instead of covering it; opened from anywhere else, the list of the review included, it MUST NOT show them. « Bien rangé » SHALL close the fiche, then, once it is closed, pass its card (`review-screen`), without waiting more than a second for iOS to tell it; « Plus tard » SHALL do the same and put its card off; « Corriger » SHALL open the sheet « Corriger » (`filing-sheet`) above the fiche, which stays open and is not left for it, whatever is filed: filing passes no card there; pressed while that sheet opens, « Plus tard » and « Bien rangé » SHALL do nothing. Once the server has accepted to analyse the item again tonight, that fiche SHALL close by itself, if it is still the screen shown; opened from anywhere else, it stays. Two quick presses on what opens a sheet, here or anywhere in a fiche, SHALL open it once. The bar MUST NOT hide the end of the fiche, which SHALL be counted as seen only above it. Nothing else changes: the whole fiche is there, opening it starts its reading, closing it records its position (RG-33, RG-60, RG-75, RG-76, RG-148).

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
- **WHEN** « Corriger » is pressed, the type changed to Article technique, and the button of the sheet pressed
- **THEN** the fiche of Helm is still shown, with « Article technique » and its three buttons, and going back shows the card of Helm with « Article technique »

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
- **THEN** « Plus tard », « Corriger » and « Bien rangé » are over the bottom of the screen, their height left free under the fiche, then are the last lines of the fiche, nothing being covered

#### Scenario: A fiche opened from elsewhere has no such bar
- **GIVEN** the same item in « À lire », in the Bibliothèque and in the list of the review
- **WHEN** its fiche is opened from each
- **THEN** « Bien rangé » and « Plus tard » are absent from the three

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

#### Scenario: Plus tard in the fiche closes it and puts the card off
- **GIVEN** a review of Helm, then Tarte tatin, and the fiche of Helm opened from its card
- **WHEN** « Plus tard » is pressed in the fiche
- **THEN** the card of Helm is still shown as the fiche closes, then Tarte tatin with « 1 sur 2 » and « Remise en bas de la pile. »

#### Scenario: A fiche to be analysed again tonight closes only over its card
- **GIVEN** the same analysed item opened from its card, then from the Bibliothèque
- **WHEN** « Réanalyser cette nuit » is chosen in each and accepted
- **THEN** the first fiche closed by itself, and the second is still shown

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
Under its header, an item with a fiche SHALL say « Écrit par l'IA d'après … », followed by what the AI really read: « l'article » for a `tech_article` fiche and « la page » for another link; « l'aperçu de la page » when only the preview of the page could be read; « l'adresse de la publication Reddit » for a post of Reddit never opened (RG-154); « la description de la vidéo » for a YouTube video, a channel or a list being a page as any other; « le reel » or « la publication Instagram » with the parts that « Sources : » names, « la légende du reel » when only its caption was read, « l'aperçu du reel » when nothing of it was; « ta note »; « ton image ». For a link to `http` or `https` this line SHALL open the original, a failure being said under it. Below the fiche, the annotations and the note SHALL be under « Noté par toi », and « Ouvrir l'original » and what a machine read from it under « L'original ». None of these words SHALL say whether the site accepts the AI (RG-22, RG-23, RG-45, RG-104, RG-106, RG-107, RG-145).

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
The cover of a fiche SHALL be as wide as the screen, right under the native bar. Pulled down at the top, it SHALL grow from its lower edge to fill the space opened, and come back with the finger; scrolled, its image SHALL leave slower than the text, inside its frame. As it goes under the bar it SHALL darken little by little, and be as it was once back. The place of the text below it MUST NOT depend on any of this. It SHALL stay still with reduced motion, and MUST NOT grow in a fiche that grew from a card (`card-opening`), where pulling down closes the fiche. Without a cover, the pattern of the item SHALL do the same (`item-covers`), its curves leaving slower still than its colour and always covering its frame; the fiche of a captured image has neither: it shows the image itself, which does not follow the scroll (RG-76, RG-147, ADR-0051).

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
- **THEN** the cover keeps its size, moves with the text, and is not darkened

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

#### Scenario: The cover darkens as it leaves
- **GIVEN** the fiche of a link with a cover
- **WHEN** it is scrolled until half of the cover has left, then until all of it has, then back to its top
- **THEN** the cover is darkened by 14 %, then by 28 %, then not at all

#### Scenario: The curves leave slower than their colour
- **GIVEN** the fiche of a link without a cover
- **WHEN** it is scrolled by the height of its band
- **THEN** its curves moved more than its colour did, down in the frame, and still cover the whole of it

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
In a fiche that arrives (« The first screen of a fiche arrives once »), the title of the item SHALL rise from behind its line with its header, and the title of each section further down, then of each block under the fiche, SHALL rise as it enters, once each. Where the first screen does not arrive, a fiche opened from the review included, its titles SHALL be at their place at once. In a fiche already read, or opened again, every title SHALL be at its place at once. The scroll SHALL draw the strokes under the titles, and take them back, whatever the opening and whatever was read (`ink-drawings`). A title SHALL stay what the « Sommaire » and VoiceOver go to, and the one of the item SHALL still be copied by a long press (RG-76, RG-149, ADR-0051).

#### Scenario: The titles of a fiche rise at its first reading
- **GIVEN** a `tech_article` fiche never read, longer than the screen
- **WHEN** it is opened, then scrolled to its end by the user
- **THEN** the title of the item rose with its header, then the one of each section once, as it came into view

#### Scenario: The titles of a fiche already read are simply there
- **GIVEN** a fiche read up to 40 %, another one « Lu », and one never read, opened from a card of the review
- **WHEN** each is opened
- **THEN** no title of its first screen rises; in the first two no title further down does either; in all three the scroll draws the strokes

#### Scenario: The « Sommaire » finds titles at their place
- **GIVEN** a fiche at its first reading, its sections not reached yet
- **WHEN** a section is chosen in the « Sommaire »
- **THEN** every title is at its place before the page moves, and VoiceOver is on the title chosen

### Requirement: The first screen of a fiche arrives once
A fiche opened before any of it was read SHALL bring in turn its header with its origin, then its essential (the portions of a recipe), then its facts: each rises by 24 points and fades in, in 400 ms, 60 ms after the one before; the essential also takes its ink from its first line to its last, in 620 ms; with reduced motion they only fade in, together, in 160 ms. Everything else is there at once. A fiche of which 1 % or more was read, or that was finished or marked as read, SHALL be simply there, its sections further down too, as SHALL a fiche opened again since the app started, even left at once, one that another analysis brings while the item is open, and the first screen of a fiche opened from a card of the review. One that grows from another card SHALL arrive as it grows. What arrives MUST be visible by default: a movement that does not start hides nothing (RG-76, ADR-0051).

#### Scenario: The first screen arrives in turn
- **GIVEN** a `place` fiche never read
- **WHEN** it is opened
- **THEN** its header and its origin arrive at once, « À faire » 60 ms later and its facts 120 ms later, and each is visible even if its movement does not start

#### Scenario: A fiche already read does not arrive again
- **GIVEN** a fiche read up to 40 %, another one « Lu », one just read up to 40 % and left, and one just opened and left at once
- **WHEN** each is opened
- **THEN** its first screen and every section further down are at their place, fully visible, and none moves when scrolled into view

#### Scenario: A fiche that comes while the item is open is simply there
- **GIVEN** an item open without fiche, and a fiche open that a sync replaces by another analysis
- **WHEN** the fiche comes
- **THEN** no part of it arrives nor waits for the scroll

#### Scenario: A fiche never read arrives as its card grows
- **GIVEN** the app just started, a fiche to read and a forgotten one, never opened
- **WHEN** each is opened from its card of Aujourd'hui, then another from a card of the review
- **THEN** the first screen of the two arrives in turn, and that of the last is at its place at once

#### Scenario: The essential takes its ink from its first line to its last
- **GIVEN** a `tip` fiche never read, then the same one opened again
- **WHEN** each is opened
- **THEN** the first time a veil of the colour of the page goes down off its essential, whose text is one text, selectable and whole for VoiceOver from the start; the second time there is no veil, nor with reduced motion

### Requirement: The fiche opens the sheet that files its item
Touching the category of the header, « À trier » included, or « Aussi dans », SHALL open the sheet « Ranger » of the item on « Catégorie » (`filing-sheet`), for any item of the copy, private ones included. Touching the type, or « Choisir un type » when the item has none, SHALL open it on « Type ». « Corriger… » in the menu SHALL open the same sheet on « Catégorie », titled « Corriger ». The fiche SHALL then show the item as filed, with or without network, and MUST NOT propose an analysis (RG-13, RG-50, RG-57, RG-60, RG-63, RG-102).

#### Scenario: Each way in opens the sheet on its kind
- **GIVEN** the fiche of an item in Dev, and in Infra as another category, of type Astuce
- **WHEN** its category, « Aussi dans Infra », its type, then « Corriger… » of the menu are touched, the sheet closed each time
- **THEN** the sheet was « Ranger » on « Catégorie », « Ranger » on « Catégorie », « Ranger » on « Type », then « Corriger » on « Catégorie », and nothing was written

#### Scenario: An item in À trier is filed without network
- **GIVEN** the fiche of a private item without category, and a server that does not answer
- **WHEN** « À trier » is touched, then Maison, then « Ranger dans Maison »
- **THEN** the header shows « Maison », and the queue holds one pending write of the category

#### Scenario: A type is chosen from the header
- **GIVEN** the fiche of an item of type Astuce, with the `tip` example fiche
- **WHEN** Astuce is touched in the header, then Tuto, then the button of the sheet
- **THEN** « La fiche garde sa mise en forme. » was visible, the server received one `PATCH /api/items/{id}` with `{"content_type":"tutorial"}`, the header shows « Tuto » and the fiche is unchanged

#### Scenario: An item without a type is given one
- **GIVEN** the fiche of a private item without type
- **WHEN** « Choisir un type » is touched, then Note, then the button of the sheet
- **THEN** the header shows « Note », and nothing else than this write was sent for the item

### Requirement: The fiche of a post of Reddit says what little was known
Under its header, the fiche of a post of Reddit that was never opened SHALL say « Écrit par l'IA d'après l'aperçu de la publication Reddit » when the analysis that wrote it came after a shared preview, whatever the status of the item since, and « Écrit par l'IA d'après l'adresse de la publication Reddit » otherwise. Such a post SHALL be told by its shared preview, which no other link holds, or by its site name « Reddit · … »; one captured before Hippo named the posts of Reddit, whose page was asked, SHALL keep the words of any other page until its preview is read. When its content is partial, the notice SHALL add after the usual advice, in the first case, « Hippo n'a que l'aperçu de cette publication : partage une capture d'écran pour une fiche plus complète. », in the second, « Hippo ne lit pas Reddit : partage une capture d'écran de la publication pour une fiche plus complète. » (RG-37, RG-145, RG-154).

#### Scenario: A post of Reddit says it was written from its address
- **GIVEN** posts of Reddit captured by a long and by a short address, never opened, each with a fiche
- **WHEN** each is opened
- **THEN** « Écrit par l'IA d'après l'adresse de la publication Reddit » is visible, and « l'aperçu de la page » is not

#### Scenario: A post of Reddit says it was written from its preview
- **GIVEN** posts of Reddit whose shared preview came before their analysis: one `analyzed`, one waiting for a new analysis, one whose new analysis failed, and one captured before Hippo named the posts of Reddit
- **WHEN** each is opened
- **THEN** « Écrit par l'IA d'après l'aperçu de la publication Reddit » is visible

#### Scenario: A preview not read yet is not named as the origin
- **GIVEN** posts of Reddit analysed from their address, whose preview came since: one that waits for the night, and one made private meanwhile, `analyzed` again without any request
- **WHEN** each is opened
- **THEN** the preview is visible, and « Écrit par l'IA d'après l'adresse de la publication Reddit » too

#### Scenario: A partial post of Reddit advises a screenshot
- **GIVEN** the fiche of a post of Reddit whose `content_ok` is false with a reason, one written from its preview, and the one of another page
- **WHEN** each is opened
- **THEN** the first shows the reason, « Ouvre l'original pour la suite. » and the advice that says Hippo does not read Reddit, the second the advice that says Hippo has the preview only, and the third no such advice

### Requirement: A fiche opened is read, and its place is kept
An item whose fiche was opened SHALL be shown read wherever the app says where an item stands, at once and however the fiche is left, with or without network: neither a delay nor a share of the scroll is asked. While its end was not reached, the place it was left at SHALL be kept, once it rounds to 1 % or more. An item « in progress », in every spec, is one opened whose end was not reached: a read item for the user, never one apart (RG-62, RG-75, RG-76, RG-101, RG-102).

#### Scenario: A fiche opened and left at once is read
- **GIVEN** an item to read with a fiche longer than the screen
- **WHEN** its fiche is opened, and the back button pressed without a scroll
- **THEN** its row in the library has a check, a muted title and the label « lu », without a percentage; « À lire » does not list it, « Lu » does, and neither « En cours » nor « Reprendre la lecture » has it

#### Scenario: A fiche is read even when the app is closed on it
- **GIVEN** an item to read with a fiche, opened, and a server that does not answer
- **WHEN** the app is closed on it without going back, then started again
- **THEN** the item is read, and « À lire » does not show it

#### Scenario: A fiche left in the middle is read and keeps its place
- **GIVEN** an item to read with a fiche
- **WHEN** its fiche is opened, scrolled to 45 % and left, then opened again
- **THEN** « Reprendre la lecture » showed it at 45 %, its row in the library was read « lu, laissé à 45 % », and its fiche offers « Reprendre à 45 % »

#### Scenario: The fiches opened before the update are read with their place
- **GIVEN** a copy filled by the app before this change, with an item in progress at 45 % and one at 0 %
- **WHEN** the app is started, and « Lu » then « En cours » are opened in the library
- **THEN** « Lu » lists both, « En cours » the first only, and no reading write was queued

#### Scenario: A fiche finished then opened again has no place to go back to
- **GIVEN** an item read to its end
- **WHEN** its fiche is opened again, scrolled back to 30 % and left
- **THEN** its row is read « lu » without a percentage, and neither « En cours » nor « Reprendre la lecture » has it

#### Scenario: Another analysis takes the place away, not the reading
- **GIVEN** an item in progress at 45 %, in « Reprendre la lecture »
- **WHEN** a sync brings another analysis of it, `in_progress` with `read_progress` 0
- **THEN** « Reprendre la lecture » is absent, its row is read « lu » without a percentage, and « À lire » does not show it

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

### Requirement: A link shows its shared preview
The fiche of a link that holds a shared preview SHALL show the picture on top, whole, in place of its cover, as the one of an image item: loaded with the token, « Image disponible avec le réseau » when it is not, full screen when pressed. A preview that a sync brings to a fiche being read SHALL wait for its next opening, as a cover does, so that the picture does not push the text; without a fiche to read it SHALL show at once (RG-154, RG-45, RG-76, RG-147).

#### Scenario: The preview takes the place of the cover
- **GIVEN** a post of Reddit that holds a preview and its cover, and another link with a cover alone
- **WHEN** each fiche is opened
- **THEN** the first shows the preview whole and not its cover, the second its cover, and pressing the preview shows it full screen

#### Scenario: A preview that comes while reading waits
- **GIVEN** a post of Reddit without image, whose fiche is open
- **WHEN** a sync brings its preview, then the fiche is closed and opened again
- **THEN** the fiche kept its cover on top while it was open, and shows the preview instead at the second opening

#### Scenario: A post waiting for the night shows its preview
- **GIVEN** a post of Reddit without fiche yet that holds a preview
- **WHEN** it is opened
- **THEN** the preview is visible

### Requirement: A paragraph of a fiche takes its ink the first time it is reached
In a fiche of which nothing was read when its item was opened, each paragraph laid out below the visible area at the opening SHALL be pale, at 16 % of its ink, and take the rest the first time a scroll by the user brings its top into view: by itself in 520 ms, and at the latest once its top has gone up by a fifth of the screen, whatever the speed. A paragraph is a text, a row of a list, a step, an ingredient, a link, a warning or a block of code of any template, and under the fiche a sentence, a row, a link or the user's own text. It SHALL take its ink once, and MUST NOT lose any when the fiche is scrolled back.

It SHALL be whole at once when it was visible at the opening, even behind the bars at the bottom, when it is taller than the visible area, when its place is not known, with reduced motion, when VoiceOver runs, when a sync brings it, and in a fiche already read, even in part, or opened again. Any scroll made by the fiche itself SHALL first make every paragraph whole. A paragraph that the user passed MUST be whole at the latest when the finger lets the fiche go, even if the engine of the movements was told nothing of the scroll. The title of a section or of a block, a button that stands alone and the box around a list MUST NOT be pale; what is in a paragraph is pale with it: the title of a step, « Copier » of a block of code, « Retirer » of a linked fiche. Taking ink MUST NOT change any height nor move any text: the place kept, « Reprendre », the « Sommaire » and its jumps are the same with and without it (RG-41, RG-75, RG-76, RG-149, ADR-0051).

#### Scenario: A paragraph takes its ink when it is reached
- **GIVEN** a section whose second paragraph is below the visible area
- **WHEN** the user scrolls until its top comes into view, then rests the finger
- **THEN** it goes from 16 % to the whole of its ink in 520 ms, without moving, while the one below stays pale

#### Scenario: A fast scroll leaves no paragraph pale
- **WHEN** the user scrolls by a quarter of the screen in 40 ms past the top of a paragraph
- **THEN** it is whole at once, before its 520 ms

#### Scenario: Scrolling back takes no ink away
- **GIVEN** a paragraph halfway through its ink
- **WHEN** the user scrolls back, then down again, a second later
- **THEN** it never lost any, and does not take it again

#### Scenario: What was visible at the opening has its ink
- **WHEN** a fiche opens with a section cut by the lower edge of the screen
- **THEN** its paragraphs above the edge, and those behind the bar, are whole, and only those wholly below are pale

#### Scenario: A paragraph taller than the screen has its ink
- **GIVEN** a paragraph of 2 000 points in a visible area of 800
- **WHEN** the scroll reaches it
- **THEN** it is whole from the first frame

#### Scenario: A scroll made by the fiche leaves no paragraph pale
- **GIVEN** a fiche at its first reading, its last section not reached
- **WHEN** it is chosen in the « Sommaire »
- **THEN** every paragraph is whole before the page moves

#### Scenario: With reduced motion or VoiceOver every paragraph has its ink
- **GIVEN** iOS set to reduce motion, then VoiceOver running
- **WHEN** a fiche never read is opened, then scrolled
- **THEN** every paragraph is whole at once and none changes

#### Scenario: A scroll that only JavaScript is told of leaves no paragraph pale
- **GIVEN** a fiche whose scroll the engine of the movements is never told of
- **WHEN** the user scrolls by 700 points, then lets go
- **THEN** every paragraph whose top was passed is whole

#### Scenario: Every template has paragraphs that take their ink
- **WHEN** the example of each template, a fiche of an unknown one included, is opened for the first time
- **THEN** each of its texts further down than the first screen is in a paragraph that takes its ink, and its texts are those of the same fiche already read, in the same order

#### Scenario: A fiche already read has all its ink
- **GIVEN** a fiche read up to 40 %, and another opened a moment ago
- **WHEN** each is opened and scrolled to its end
- **THEN** no paragraph is pale, and nothing listens to the scroll for one

#### Scenario: Only what is on the screen is worked out
- **GIVEN** a fiche of forty sections of five paragraphs, at its first reading
- **WHEN** it is scrolled inside one section, then back to its top, then down to the same place
- **THEN** only the paragraphs of the sections crossed were worked out, and none on the way back

### Requirement: What is under a fiche comes as its sections do
At the first reading of a fiche, « Cherché à ta demande », « Comparé à ta demande », « Trouvé sur le web », « Dans tes autres fiches », « Noté par toi », the user's annotations and note, and « L'original » SHALL enter as a section does (`app-motion`), each title with its stroke of ink (`ink-drawings`), and the texts they hold SHALL take their ink. Their buttons SHALL be there with them. None of it MUST move the text above, change the end of the reading, or what the « Sommaire » and VoiceOver go to. A block that a sync brings while the user reads, and all of them in a fiche already read, SHALL be simply there, their strokes alone following the scroll (RG-75, RG-143, RG-144, RG-145, RG-149, RG-155, RG-158).

#### Scenario: The blocks under a fiche enter when the scroll reaches them
- **GIVEN** a fiche never read, with an answer searched, one compared, a web supplement, a linked fiche, annotations and a note, all below the first screen
- **WHEN** the user scrolls to its end
- **THEN** each of these blocks entered once, its title risen from its line with its stroke

#### Scenario: A block that a sync brings while the user reads is simply there
- **GIVEN** a fiche at its first reading, scrolled by the user
- **WHEN** a sync brings its web supplement
- **THEN** the supplement is at its place, its title and its sentences whole

#### Scenario: What is under a fiche does not change its reading
- **GIVEN** the same fiche with and without what is under it, at its first reading
- **WHEN** each is scrolled to the end of its template
- **THEN** both are read to 100 %, and the « Sommaire » goes to each block at its place

### Requirement: The end of a fiche is told by its ring and by the mascot
When the reading reaches the end of a fiche, its ring closes and SHALL draw a check in the reading bar, from left to right in 360 ms; the check goes if the user scrolls back up, as the ring opens. The first time the end of a fiche is reached, the mascot SHALL come up over the bar at its bottom, from behind the middle of its ink button (« J'ai lu », or « Bien rangé » in the review), look around, then sink in less than 3 seconds until its crest and its eye alone are above it, and stay there as long as the end is shown: it bobs and blinks for a minute at most, then is still. Where it is cut MUST NOT be seen, neither beside the round ends of that button nor through the glass beside it. It SHALL go under as the user scrolls back up, before the button is round again, and come back to that place, without its greeting, when the end is reached again. When « J'ai lu » is pressed while it is there, it SHALL jump, with bubbles, and the fiche closes once it did, less than a second later; what the button does is done before.

The mascot MUST NOT come in a fiche already finished or marked as read when it was opened, for a fiche whose end shows without scrolling, when the « Sommaire » leads to the end, nor for the first time while the reading is not recorded (an item opened before its analysis, or marked « Non lu » while it is open); « Garder à lire », pressed once it came, does not send it away. Nor MUST it come with reduced motion, nor at the accessibility text sizes. It takes no touch and says nothing: the percentage of the bar and « Lu ✓ » say the end. With reduced motion the check SHALL be there at once (RG-75, RG-149, RG-162, ADR-0051, ADR-0056).

#### Scenario: The mascot looks over the bar once
- **GIVEN** a fiche to read with a reading bar
- **WHEN** the user scrolls to its end, waits, scrolls up and to the end again
- **THEN** the mascot came up whole once, was at the level of its eyes 3 seconds later, went under, then came back at that level without rising higher

#### Scenario: The mascot looks from behind the ink button
- **GIVEN** a fiche with a reading bar, then a fiche opened from a card of the review
- **WHEN** the end of each is reached
- **THEN** the mascot is over the middle of « J'ai lu », then of « Bien rangé », and is cut halfway up that button, which hides it

#### Scenario: The mascot stays, and rests after a minute
- **GIVEN** the end of a fiche reached
- **WHEN** ten minutes pass
- **THEN** the mascot is still there, and has not moved since the first minute

#### Scenario: The mascot jumps when J'ai lu is pressed
- **GIVEN** the mascot over the bar
- **WHEN** « J'ai lu » is pressed
- **THEN** the item is read at once, the mascot jumps with bubbles, and the fiche is closed less than a second later

#### Scenario: Nothing waits where the mascot is not
- **GIVEN** a fiche read halfway, then one with reduced motion at its end
- **WHEN** « J'ai lu » is pressed
- **THEN** each closes at once

#### Scenario: The mascot comes at the end of a fiche resumed
- **GIVEN** a fiche in progress at 40 %
- **WHEN** it is opened, resumed, then scrolled to its end
- **THEN** the mascot looks over the bar

#### Scenario: The mascot does not come for a fiche already finished
- **GIVEN** a fiche « Lu », a fiche whose end shows without scrolling, and one whose last section is chosen in the « Sommaire »
- **WHEN** each shows its end
- **THEN** the mascot does not come

#### Scenario: The mascot comes without a bar, and in the review
- **GIVEN** a fiche of one section, then a fiche opened from a card of the review
- **WHEN** the end of each is reached
- **THEN** the mascot looks over what floats at the bottom of the first, then over the bar of the review, and stays

#### Scenario: Neither reduced motion nor the largest texts show the mascot
- **GIVEN** iOS set to reduce motion, then an accessibility text size
- **WHEN** the end of a fiche is reached
- **THEN** the mascot does not come, and the check of the ring is whole at once in the first

#### Scenario: The ring draws a check as it closes
- **GIVEN** a fiche with a reading bar
- **WHEN** the user scrolls to its end, then a little back
- **THEN** the check is drawn as the ring says 100 %, then goes

#### Scenario: VoiceOver meets neither the check nor the mascot
- **WHEN** the elements of a fiche are read in order at its end
- **THEN** they are the same as without them

### Requirement: « J'ai lu » is always at hand at the bottom of a fiche
A fiche SHALL show « J'ai lu » over its bottom, at the right, whatever the scroll: beside the reading bar, or alone without one. It SHALL be round with a check until the end of the fiche shows, then open into the ink button « J'ai lu », and be round again if the user scrolls back up; at once open in a fiche that holds in the screen. It follows what is shown, in a fiche already read too, whose ring is whole from the start. VoiceOver SHALL offer it at the title of the item too, as the reading bar. VoiceOver SHALL read « J'ai lu » in both. With reduced motion it SHALL change at once. At the accessibility text sizes it SHALL be a button of « Et maintenant ? » instead, covering nothing.

Pressed, wherever the reader is, it SHALL mark the item read and forget its place at once, without network too, then close the fiche; nothing SHALL record a position after it. « Lu. » SHALL say it with « Annuler », which gives back the place the fiche had or, without one, makes « À lire » again an item that was so when its fiche was opened, or kept so since. A fiche that had neither SHALL close without a message. A write the iPhone cannot keep SHALL leave the fiche open and say so. Two quick presses SHALL close one screen.

It MUST NOT be shown for an item without a fiche, nor in a fiche opened from a card of the review, which has « Bien rangé » (RG-75, RG-76, RG-102, RG-148, RG-162).

#### Scenario: J'ai lu closes the fiche and forgets its place
- **GIVEN** a fiche in progress, scrolled to 40 %
- **WHEN** « J'ai lu » is pressed
- **THEN** the screen it was opened from is shown with « Lu. », the item is read without a place, and nothing is in « Reprendre la lecture »

#### Scenario: Annuler gives the place back
- **GIVEN** « J'ai lu » pressed at 40 % of a fiche
- **WHEN** « Annuler » is pressed in the message
- **THEN** the item is in « Reprendre la lecture » at 40 %

#### Scenario: Annuler puts back an item that was to read
- **GIVEN** an item « À lire », its fiche opened then scrolled to its end, and « J'ai lu » pressed
- **WHEN** « Annuler » is pressed in the message
- **THEN** the item is « À lire » again, among the cards of Aujourd'hui

#### Scenario: Annuler puts back an item kept to read
- **GIVEN** a fiche in progress, « Garder à lire » pressed, then « J'ai lu »
- **WHEN** « Annuler » is pressed in the message
- **THEN** the item is « À lire » again, among the cards of Aujourd'hui

#### Scenario: A fiche already finished closes without a message
- **GIVEN** a fiche marked « Lu » before it was opened
- **WHEN** « J'ai lu » is pressed without scrolling
- **THEN** the fiche is closed, without a message, and its reading date is the one it had

#### Scenario: The round button opens at the end of the fiche
- **GIVEN** a fiche with a reading bar
- **WHEN** the user scrolls to its end, then a little back
- **THEN** the button is « J'ai lu » in ink beside the reading bar, then round with its check, and VoiceOver reads « J'ai lu » in both

#### Scenario: In a fiche already read the button is round until its end
- **GIVEN** a fiche « Lu » before it was opened, whose ring says 100 %
- **WHEN** it is shown, then scrolled to its end, then back up
- **THEN** the button is round with its check, then « J'ai lu » in ink, then round

#### Scenario: A fiche without a reading bar has J'ai lu alone
- **GIVEN** a fiche of one section
- **WHEN** it is shown
- **THEN** « J'ai lu » floats at the right of its bottom, whose height is left free under the fiche

#### Scenario: J'ai lu works without network
- **GIVEN** no network
- **WHEN** « J'ai lu » is pressed
- **THEN** the fiche closes, the item is read, and the write is sent once the network is back

#### Scenario: Two presses on J'ai lu close one screen
- **GIVEN** a fiche opened from a link of another fiche
- **WHEN** « J'ai lu » is pressed twice in a row
- **THEN** the first fiche is shown

#### Scenario: A write that cannot be kept leaves the fiche open
- **GIVEN** a copy that cannot be written
- **WHEN** « J'ai lu » is pressed
- **THEN** the fiche is still shown, with the message of a gesture that was not kept

#### Scenario: No J'ai lu in the review nor without a fiche
- **GIVEN** a fiche opened from a card of the review, then an item that waits for its analysis
- **WHEN** each is shown
- **THEN** neither has « J'ai lu » nor « Et maintenant ? »

### Requirement: « Et maintenant ? » ends a fiche
At its bottom, after all there is to read and before the lines on its sources and its cost, a fiche SHALL show « Et maintenant ? » with « Épingler », « Annoter » and « Garder à lire », side by side, then the next fiche to read when there is one. « Épingler » and « Garder à lire » SHALL show whether they are done, and a second press SHALL undo them; « Garder à lire » makes the item « À lire » and stops the recording of the position until the fiche is opened again; its undoing marks it read. « Annoter » SHALL open the annotations. They SHALL work without network.

The next fiche SHALL be the first of the block « À lire » of Aujourd'hui that is not this one, with its title and its reading time; pressed, it SHALL take the place of the fiche shown, so that going back leads to where the reading started. At the accessibility text sizes everything SHALL be in one column, « J'ai lu » first. The block is not in the « Sommaire », nor in a fiche opened from a card of the review (RG-75, RG-76, RG-77, RG-78, RG-100, RG-102, RG-149, RG-162).

#### Scenario: Et maintenant offers what to do with the fiche
- **GIVEN** a fiche scrolled to its bottom
- **WHEN** « Épingler » is pressed, then pressed again, then « Annoter » is
- **THEN** the item is pinned and the button says so, then it is not, then the annotations are open over the fiche

#### Scenario: Garder à lire puts the item back
- **GIVEN** an item « À lire » whose fiche was read to its end
- **WHEN** « Garder à lire » is pressed and the fiche closed
- **THEN** the item is « À lire », at the place it had in the block of Aujourd'hui, without a position kept

#### Scenario: The next fiche is the first of À lire
- **GIVEN** three items « À lire », the most recent one opened
- **WHEN** the fiche offered at the bottom is pressed, then the user goes back
- **THEN** the second one was shown from its top, and Aujourd'hui is shown

#### Scenario: Nothing else to read
- **GIVEN** an item « À lire » alone, or others that wait for their first analysis
- **WHEN** its fiche is scrolled to its bottom
- **THEN** the three actions are there without a next fiche

#### Scenario: At the largest text sizes J'ai lu is in the block
- **GIVEN** an accessibility text size
- **WHEN** a fiche is scrolled to its bottom
- **THEN** « J'ai lu », « Épingler », « Annoter », « Garder à lire » and the next fiche are one under the other, nothing being cut nor covered

#### Scenario: The Sommaire does not list Et maintenant
- **WHEN** the « Sommaire » of a fiche of three sections is opened
- **THEN** « Et maintenant ? » is not in it

### Requirement: The title is changed from the fiche
Touching the title of a fiche SHALL lift it from the page, the rest of the fiche faded, with « Modifier » beside it and, when it is the user's, the title Hippo had written and « Remettre »; touching elsewhere SHALL put it back. « Modifier » SHALL make it a field, at its place, with « Annuler » and « C'est bon » above the keyboard. « C'est bon », or the return key, SHALL keep a title that is not blank, with or without network. « Modifier le titre », in the menu of the fiche, SHALL open the field directly. A long press SHALL still select the text of the title (RG-102, RG-163).

#### Scenario: The title is touched, then changed
- **GIVEN** an open fiche
- **WHEN** the user touches its title, then « Modifier », writes another one and presses « C'est bon »
- **THEN** the fiche shows the new title, the layer is gone, and the write is in the queue

#### Scenario: Touching elsewhere changes nothing
- **GIVEN** a title lifted
- **WHEN** the user touches beside it
- **THEN** the title is back in the fiche and nothing is written

#### Scenario: A blank title cannot be kept
- **GIVEN** the title being written
- **WHEN** its field is emptied
- **THEN** « C'est bon » is disabled, and the return key keeps nothing

#### Scenario: Leaving with words not kept asks first
- **GIVEN** the title being written, its words changed
- **WHEN** the user presses « Annuler » or goes back
- **THEN** the app asks before dropping them; unchanged words are dropped without asking

#### Scenario: The menu opens the field
- **GIVEN** an open fiche
- **WHEN** the user chooses « Modifier le titre » in its menu
- **THEN** the field is there, with the title in it

#### Scenario: A title that could not be kept is not lost
- **GIVEN** a copy that cannot be written
- **WHEN** the user presses « C'est bon »
- **THEN** the app says that it was not kept, and the field still holds the words

#### Scenario: Words typed outlive what they are written over
- **GIVEN** the title being written, its words changed
- **WHEN** the copy does not answer for a moment, or the item is deleted from the other iPhone
- **THEN** the field still holds the words, and « C'est bon » keeps them or says that it could not

### Requirement: A title of the user says so
Under a title the user changed, the fiche SHALL show « Modifié par toi », which lifts the title as touching it does, the one Hippo had written and « Remettre » beside it; a stroke of ink SHALL mark it in the margin. Under a title of Hippo, nothing SHALL be added (RG-145, RG-163).

#### Scenario: The title of Hippo is one touch away
- **GIVEN** a fiche whose title the user changed
- **WHEN** the user touches « Modifié par toi », then « Remettre »
- **THEN** Hippo's title was shown, then is the title of the fiche, and « Modifié par toi » is gone

#### Scenario: A title of Hippo has no mark
- **GIVEN** a fiche whose title nobody changed
- **WHEN** it is opened
- **THEN** neither « Modifié par toi » nor a stroke is beside its title

### Requirement: Changing a title is alive, and calm when asked
The title SHALL lift from its very place and go back to it. While it is written, the mascot SHALL look over the bar, and SHALL jump once the title is kept; the stroke in the margin SHALL then be drawn once. With reduced motion, neither the mascot nor the drawing SHALL be there, and the field and the bar SHALL be at their place at once; at the accessibility text sizes, the mascot SHALL NOT come (ADR-0051).

#### Scenario: The stroke is drawn once
- **GIVEN** a title just changed, its stroke drawn
- **WHEN** the fiche is left, then opened again
- **THEN** the stroke is there from the start, without being drawn

#### Scenario: Reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** the title is changed
- **THEN** the field, the bar and the stroke are there at once, and no mascot comes

#### Scenario: VoiceOver changes the title
- **GIVEN** VoiceOver on, its focus on the title
- **WHEN** the action « Modifier le titre » is chosen
- **THEN** the field has the focus, what is under the layer is not read, and the title kept is announced

### Requirement: Touching a passage lifts it with its actions
Pressing a passage of a fiche SHALL lift it over the page, which pales, with « Modifier », « Annoter », « Ajouter » and « Retirer »; pressing outside SHALL put it down, nothing changed. The long press SHALL stay the one of iOS, which selects and copies. The headings, the code, the links, the facts, the transcript, and what comes from the web, from another fiche, from a comparison or from the capture note SHALL NOT lift (RG-44, RG-164).

#### Scenario: Every passage of every type lifts
- **GIVEN** in turn the example fiche of each content type, with a free section where its template allows it
- **WHEN** each of its passages is pressed
- **THEN** each is lifted with its four actions, and nothing else of the fiche lifts

#### Scenario: A passage put down changes nothing
- **GIVEN** a passage lifted
- **WHEN** the page is pressed
- **THEN** the fiche is as it was, and nothing is written

#### Scenario: A fiche in the format of a former type is changed too
- **GIVEN** an item whose type was corrected after its analysis
- **WHEN** a passage of its fiche is pressed
- **THEN** it is lifted with its actions

### Requirement: A passage is changed and put back
« Modifier » SHALL open the whole text in place, the keyboard up; « C'est bon » SHALL keep it, with or without network, and show it at once with a stroke in the margin and « Modifié par toi ». « Annuler » SHALL ask first when words would be lost. A changed passage, once pressed, SHALL show what Hippo had written and offer « Remettre ». The return key SHALL break the line. The marks of bold and code SHALL be visible in the field only (RG-102, RG-145, RG-164).

#### Scenario: A passage is changed without network
- **GIVEN** a fiche open without network
- **WHEN** a passage is changed and « C'est bon » pressed
- **THEN** its new text and « Modifié par toi » are visible, and one write waits

#### Scenario: The text of Hippo is put back
- **GIVEN** a passage changed
- **WHEN** it is pressed, then « Remettre »
- **THEN** « Hippo avait écrit » had shown the text of Hippo, which is back in its place, without a mark

#### Scenario: An ingredient has two fields
- **GIVEN** the fiche of the `recipe` example
- **WHEN** « spaghetti » is changed to 250 g of linguine
- **THEN** « Quantité » and « Ingrédient » had held « 200 g » and « spaghetti », and the row reads linguine, 250 g

#### Scenario: Words written on a fiche replaced meanwhile are kept
- **GIVEN** a passage being written
- **WHEN** a sync brings another analysis, then « C'est bon » is pressed
- **THEN** the new fiche is shown, and the words are under « Noté par toi »

#### Scenario: A passage changed on the other iPhone while it is written
- **GIVEN** a passage being written
- **WHEN** a sync brings another text of the user for it, then « C'est bon » is pressed
- **THEN** the words just written are in the fiche, and the other ones under « Noté par toi »

#### Scenario: Words kept on a passage removed meanwhile are read
- **GIVEN** a passage being written
- **WHEN** a sync brings its removal, then « C'est bon » is pressed
- **THEN** the words are in the fiche, and « Passage retiré » is gone

### Requirement: A passage is annotated, and one is added
« Annoter » SHALL open an empty card under the passage; the annotation SHALL then be shown unfolded under it, as « Noté par toi ». « Ajouter » SHALL open an empty card under the passage, which says after what the text will come; the text SHALL then be a passage of the same kind right after it, whatever was already added there, with « Ajouté par toi ». Removing an annotation or an added passage SHALL say so with « Annuler », which brings it back (RG-145, RG-164).

#### Scenario: An annotation is read under its passage
- **WHEN** a passage is annotated, the fiche left, then opened again
- **THEN** the annotation is visible under its passage, without a press

#### Scenario: An added step takes its number
- **GIVEN** a recipe of three steps
- **WHEN** a step is added after the first
- **THEN** it is the second of four, with « Ajouté par toi »

#### Scenario: What is added comes right after the passage it was asked on
- **GIVEN** a step after which the user added two others
- **WHEN** a step is added after the one of Hippo, then one after the first that was added
- **THEN** each is right after the step it was asked on, and its card had said « Après : » with this step

#### Scenario: A removed annotation comes back
- **GIVEN** an annotated passage
- **WHEN** its annotation is removed, then « Annuler » pressed
- **THEN** the annotation is under its passage again, whole

#### Scenario: « Annuler » that cannot be kept offers the words again
- **GIVEN** an annotation removed, and an iPhone that cannot write
- **WHEN** « Annuler » is pressed
- **THEN** « Enregistrement impossible » says so, then the message is there again with « Annuler »

### Requirement: A removed passage leaves a line that puts it back
« Retirer » SHALL replace the passage by the line « Passage retiré », with « Remettre », without a question; a section SHALL stay while one of its passages can be put back (RG-164).

#### Scenario: A passage is removed, then put back
- **GIVEN** a passage changed, then removed
- **WHEN** « Remettre » is pressed on « Passage retiré »
- **THEN** the passage is back as the user had changed it

#### Scenario: A section of which everything was removed
- **GIVEN** the `tip` example, whose warnings are all removed
- **WHEN** the fiche is shown
- **THEN** the title of the section is visible with one line « Passage retiré » for each

### Requirement: What the user wrote on a former fiche is under « Noté par toi »
After an analysis replaced the fiche, each passage that its user had changed, annotated or added SHALL be shown at the bottom of the fiche, under « Noté par toi », after the annotations: « À la place de : » or « À propos de : » with what Hippo had written, or « Ajouté par toi », then the words of the user. Each SHALL lift with « Modifier » and « Supprimer ». The new fiche SHALL be shown as Hippo wrote it, with the title of the user (RG-61, RG-163, RG-165).

#### Scenario: The words go down after a reanalysis
- **GIVEN** a fiche with a title of the user, a passage changed, one annotated, one added and one removed
- **WHEN** a sync brings another analysis
- **THEN** the title is unchanged, the fiche has no mark, and the first three are under « Noté par toi », each with what it was about

#### Scenario: Words of a former fiche are changed, then deleted
- **GIVEN** a passage gone down
- **WHEN** it is changed, then deleted
- **THEN** its new words were shown in its place, then « Annuler » offered, and it is gone

#### Scenario: Two versions of one passage are both kept
- **GIVEN** the same passage changed on two iPhones without network
- **WHEN** both have synced
- **THEN** both show the last one received in the fiche, and the other under « Noté par toi »

#### Scenario: A fiche that cannot be drawn keeps the words
- **GIVEN** a fiche of an unknown format, on which the user had written
- **WHEN** it is opened
- **THEN** the words are under « Noté par toi »

### Requirement: The fiche says how much of it is from its user
The line « Écrit par l'IA d'après … » SHALL be followed by the number of passages of the fiche that its user changed, annotated or added, « 1 passage de toi » or « 3 passages de toi », and by nothing without any. The question asked before « Réanalyser maintenant » SHALL say how many go down under « Noté par toi » (RG-36, RG-145, RG-165).

#### Scenario: The line counts the passages of the user
- **GIVEN** a link with a passage both changed and annotated, one added and one removed
- **WHEN** its fiche is opened
- **THEN** « Écrit par l'IA d'après la page · 2 passages de toi » is visible

#### Scenario: The question says what goes down
- **GIVEN** the same fiche
- **WHEN** « Réanalyser maintenant » is chosen
- **THEN** the question also says « Tes 2 passages descendent dans « Noté par toi ». »

### Requirement: Every action on a passage has a second way
The ⋯ menu of a fiche that has a passage SHALL offer « Modifier un passage », which lifts the first one on the screen. For VoiceOver, each passage SHALL carry its actions, and the focus SHALL come back to it once one is done. At the accessibility text sizes the actions SHALL be whole, on several rows. With reduced motion nothing SHALL move nor grow (RG-164, ADR-0051).

#### Scenario: The menu lifts the first passage on the screen
- **GIVEN** a fiche scrolled to its last section
- **WHEN** « Modifier un passage » is chosen
- **THEN** the first passage of what is visible is lifted

#### Scenario: VoiceOver does without the touch
- **WHEN** the action « Retirer » of a passage is asked by VoiceOver
- **THEN** « Passage retiré » is announced, with « Remettre » as an action

#### Scenario: Reduced motion moves nothing
- **GIVEN** an iPhone with reduced motion
- **WHEN** a passage is lifted, changed and kept
- **THEN** the texts change by opacity only

### Requirement: Lifting a passage draws nothing else again
Lifting or writing a passage SHALL draw neither the other passages nor the templates again, whatever the length of the fiche.

#### Scenario: A long fiche stays still
- **GIVEN** a fiche of one hundred passages
- **WHEN** one is lifted, typed in, then put down
- **THEN** no other passage was drawn again
