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
Under its header, an item with a fiche SHALL say « Écrit par l'IA d'après … », followed by what the AI really read: « l'article » for a `tech_article` fiche and « la page » for another link; « l'aperçu de la page » when only the preview of the page could be read; « la description de la vidéo » for a YouTube link; « le reel » or « la publication Instagram » with the parts that « Sources : » names, « la légende du reel » when only its caption was read, « l'aperçu du reel » when nothing of it was; « ta note »; « ton image ». For a link this line SHALL open the original, a failure being said under it. Below the fiche, the annotations and the note SHALL be under « Noté par toi », and « Ouvrir l'original » and what a machine read from it under « L'original ». None of these words SHALL say whether the site accepts the AI (RG-22, RG-23, RG-45, RG-104, RG-106, RG-107, RG-145).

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
- **GIVEN** links to `youtube.com`, `m.youtube.com` and `youtu.be`, each with a fiche
- **WHEN** each is opened
- **THEN** « Écrit par l'IA d'après la description de la vidéo » is visible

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
Opening a fiche « En cours » whose position is 1 % or more SHALL show « Reprendre à N % » over the bottom of the fiche, above the tab bar and above the bar of the review when it is there, without covering the button « Sommaire »; it scrolls the fiche to that position. Its ✕, any scroll by the user, or a jump of the « Sommaire » SHALL remove it, and so SHALL another analysis that replaces the open fiche. Its coming and its leaving MUST NOT move the content. The position resumed SHALL be the one recorded, not the rounded percentage shown: resuming alone MUST NOT mark the fiche « Lu » (RG-62, RG-75, RG-76).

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
