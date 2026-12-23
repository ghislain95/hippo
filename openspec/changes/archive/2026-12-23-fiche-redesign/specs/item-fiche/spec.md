# item-fiche

## ADDED Requirements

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
« Pas à pas » for a recipe with steps and « Ouvrir dans Plans » for a place SHALL be a full button under the facts, before the first section. « Pas à pas » SHALL also stay beside « Étapes ». The other gestures stay where what they act on is: the shopping list under the ingredients, « Copier » on its block, a link on its line (RG-43, RG-109, ADR-0011).

#### Scenario: Pas à pas is at the top and beside the steps
- **GIVEN** the fiche of the `recipe` example
- **WHEN** it is opened
- **THEN** one « Pas à pas » is above « Ingrédients », and one beside « Étapes »

#### Scenario: Both buttons open the whole Pas à pas
- **GIVEN** the fiche of the `recipe` example, « spaghetti » ticked and the portions changed to « 3 personnes »
- **WHEN** « Pas à pas » is opened from the top, « parmesan râpé » ticked, « Suivante » and « Fermer » pressed, then « Pas à pas » opened from beside « Étapes » and followed to « Terminé »
- **THEN** each opening starts on « Ingrédients » with the ticks and « 3 personnes », shows « Étape 1 sur 3 » to « Étape 3 sur 3 » whole and says « L'écran reste allumé », the screen is kept awake once per opening and released at each closing, and the fiche then shows both ingredients ticked, « 3 personnes », and the reading position it had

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
The cover of a fiche SHALL be as wide as the screen, right under the native bar. Pulled down at the top, it SHALL grow from its lower edge to fill the space opened, and come back with the finger; scrolled, its image SHALL leave slower than the text, inside its frame. The place of the text below it MUST NOT depend on any of this. It SHALL stay still with reduced motion, and MUST NOT grow in a fiche opened from a card of the review, where pulling down closes the fiche. A fiche without cover SHALL start with its header (RG-76, RG-147, ADR-0051).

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

### Requirement: What a fiche opens on arrives once
A fiche opened before any of it was read SHALL bring in turn its header with its origin, then its essential (the portions of a recipe), then its facts: each rises by 24 points and fades in, in 400 ms, 60 ms after the one before; with reduced motion they only fade in, together, in 160 ms. Everything else is there at once. A fiche of which 1 % or more was read, or that is « Lu », SHALL be simply there, its sections further down too, as SHALL a fiche opened again since the app started, even left unread, one that another analysis brings while the item is open, and the first screen of a fiche opened from a card of the review. What arrives MUST be visible by default: a movement that does not start hides nothing (RG-76, ADR-0051).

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

### Requirement: A scroll does not redraw the fiche
The whole fiche SHALL be drawn at its opening, whatever its length, so that its text can be selected, read by VoiceOver, measured and gone to. While it is scrolled, only the progress bar, the percentage said by its header and its « Sommaire » button, and the title of the native bar SHALL be drawn again, each only when what it says changes; no part of the fiche SHALL be (RG-41, RG-75, RG-149).

#### Scenario: Scrolling redraws no section
- **GIVEN** a fiche of fifteen sections, open
- **WHEN** it is scrolled by the user in sixty steps from 0 to 100 %
- **THEN** none of its sections was drawn again, and the progress bar shows 100 %

#### Scenario: A fiche of 40,000 characters is whole
- **GIVEN** a `generic` fiche of 40 000 characters in thirty sections
- **WHEN** it is opened
- **THEN** every text of the thirty sections is on the screen, and its « Sommaire » lists the thirty

## MODIFIED Requirements

### Requirement: The generic template shows every part of its fiche
A fiche of template `generic` SHALL show its summary, « Points clés », then its sections with their code, every text as written (RG-40, RG-41, RG-43, ADR-0011).

#### Scenario: A generic fiche is shown whole
- **GIVEN** an item whose fiche is the `generic` example
- **WHEN** its fiche is opened
- **THEN** every text of the fiche is visible, and « Points clés » comes after the summary and before the sections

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

### Requirement: Reopening a fiche in progress offers to resume
Opening a fiche « En cours » whose position is 1 % or more SHALL show « Reprendre à N % » over the bottom of the fiche, above the tab bar and above the bar of the review when it is there, without covering the button « Sommaire »; it scrolls the fiche to that position. Its ✕, any scroll by the user, or a jump of the « Sommaire » SHALL remove it, and so SHALL another analysis that replaces the open fiche. Its coming and its leaving MUST NOT move the content. The position resumed SHALL be the one recorded, not the rounded percentage shown: resuming alone MUST NOT mark the fiche « Lu ». What the fiche passes by on its way there MUST NOT be read: the position kept stays the one resumed until the fiche is there or, when a finger stops it on its way, until the user has scrolled a screen from where it stopped, as after a jump (RG-62, RG-75, RG-76, RG-149).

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
