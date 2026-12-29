# step-by-step Specification

## Purpose
« Pas à pas »: the full-screen mode that follows the steps of a recipe or of a tutorial one at a time, the screen kept awake, recalls the quantities a step of a recipe names, underlines the name of a step each time its page comes, and opens again where it was left. It draws nothing the fiche does not hold (`item-fiche`), sends nothing and keeps nothing once the fiche is left.

## Requirements

### Requirement: Pas à pas shows a recipe one step at a time
« Pas à pas » SHALL open a full-screen mode whose first page is « Ingrédients » (the same ticks and the same portions as the fiche), then one page per step in large text, titled « Étape N sur M », with « Précédente » and « Suivante », a swipe from one page to the next, a line that fills with the steps, « Terminé » on the last step closing the mode, and « Fermer » always. Buttons pressed before the page stops SHALL lead to the last page asked for, whatever is passed on the way; a finger that takes the pages SHALL have them at once, and no page SHALL leave from under a finger laid on it. Once they stop, the title SHALL be the one of the page on the screen (RG-43, RG-108, RG-150, ADR-0011).

#### Scenario: Pas à pas walks through the ingredients then each step
- **GIVEN** the fiche of the `recipe` example
- **WHEN** « Pas à pas » is pressed, then « Suivante » three times, then « Terminé »
- **THEN** « Ingrédients » is shown first, then « Étape 1 sur 3 », « Étape 2 sur 3 » and « Étape 3 sur 3 » with each step's text, « Terminé » replaces « Suivante » on the last step, and the fiche is shown again

#### Scenario: Ticks are shared between the fiche and Pas à pas
- **GIVEN** the fiche of the `recipe` example with « spaghetti » ticked
- **WHEN** « Pas à pas » is opened, « parmesan râpé » is ticked there, then « Fermer » is pressed
- **THEN** « spaghetti » was ticked in Pas à pas, and both are ticked on the fiche

#### Scenario: Précédente goes back a page
- **GIVEN** Pas à pas open on « Étape 2 sur 3 »
- **WHEN** « Précédente » is pressed
- **THEN** « Étape 1 sur 3 » is shown

#### Scenario: The line fills with the steps
- **GIVEN** Pas à pas open on a recipe of four steps
- **WHEN** « Étape 2 sur 4 » is shown
- **THEN** the line at the top is half full, and VoiceOver reads the title alone, not the line

#### Scenario: Buttons pressed before the page stops lead to the last one asked
- **GIVEN** Pas à pas open on « Étape 1 sur 3 »
- **WHEN** « Suivante » is pressed twice, then « Précédente », each before the page has stopped
- **THEN** « Étape 2 sur 3 » is shown, and the title was never the one of another page than the last asked for

#### Scenario: A finger that takes the pager on its way gets it back
- **GIVEN** « Suivante » pressed twice on « Ingrédients »
- **WHEN** a finger takes the pages as « Étape 1 sur 3 » comes, and brings « Ingrédients » back
- **THEN** « Étape 1 sur 3 », then « Ingrédients » is the title, and the pages stay there

#### Scenario: A page let go right at its place is the one shown
- **GIVEN** Pas à pas open on « Ingrédients »
- **WHEN** a finger brings the next page exactly to its place, and lets it go without momentum
- **THEN** « Étape 1 sur 3 » is the title

#### Scenario: A finger laid on a page stopped on its way holds it there
- **GIVEN** « Suivante » pressed on « Ingrédients »
- **WHEN** a finger laid on the pages stops them on their way, without moving them, then lifts
- **THEN** they stay where they are under the finger, then go to « Étape 1 sur 3 »

#### Scenario: A turn stopped on its way is ended
- **GIVEN** « Suivante » then « Précédente » pressed on « Ingrédients » before anything has moved
- **WHEN** the pages stop on « Étape 1 sur 3 », and nothing moves any more
- **THEN** « Ingrédients » is brought back, under its own title

### Requirement: Pas à pas shows a tutorial one step at a time
« Pas à pas » SHALL also follow a tutorial. Its pages SHALL be « Prérequis » when there is any, then one page per step with its title, its text in large and its code, copyable and verbatim, titled « Étape N sur M », then one page with « Résultat attendu » and « Dépannage » when one of them exists; « Terminé » SHALL be on the last page. Free sections SHALL stay on the fiche only (RG-41, RG-43, RG-103, RG-150).

#### Scenario: Pas à pas walks through a tutorial
- **GIVEN** the fiche of the `tutorial` example, with two prerequisites, two steps, an expected result and a troubleshooting
- **WHEN** « Pas à pas » is pressed, then « Suivante » to the last page, then « Terminé »
- **THEN** the pages are « Prérequis », « Étape 1 sur 2 », « Étape 2 sur 2 », then « Résultat attendu » with « Dépannage » under it, every text of them is shown, and the fiche is shown again

#### Scenario: A tutorial with its steps alone has only their pages
- **GIVEN** the `tutorial` example without prerequisite, expected result nor troubleshooting
- **WHEN** « Pas à pas » is opened
- **THEN** « Étape 1 sur 2 » is the first page, and « Étape 2 sur 2 » has « Terminé »

#### Scenario: The code of a step is copied exactly
- **GIVEN** Pas à pas open on the first step of the `tutorial` example
- **WHEN** « Copier » is pressed on its block
- **THEN** the clipboard holds the YAML, byte for byte

#### Scenario: The free sections of a tutorial are not in Pas à pas
- **GIVEN** the `tutorial` example with a free section « Compatibilité »
- **WHEN** « Pas à pas » is read to its last page
- **THEN** « Compatibilité » is on no page, and is on the fiche

### Requirement: A step of a recipe recalls the quantities of what it names
Under the text of a step, « Dans cette étape » SHALL list the ingredients of the recipe the step names for certain, in the order of the recipe, each with its quantity as the fiche shows it, recalculated when the portions are changed, under the words « Quantités pour toute la recette ». An ingredient without quantity, one whose name the step does not give whole enough to be sure, one whose name may be another thing in the step (a verb, a dish, what is being made), and one whose name is shared by two ingredients SHALL be left out; with none, nothing SHALL be shown. The text of the step SHALL stay as the fiche shows it (RG-41, RG-108, RG-150).

#### Scenario: A step recalls the quantities it needs
- **GIVEN** a recipe with « 200 g » of « farine » and « 3 » « œufs », and a step « Mélanger la farine et les œufs. »
- **WHEN** Pas à pas shows that step
- **THEN** « Dans cette étape », « Quantités pour toute la recette », « 200 g » « farine » and « 3 » « œufs » are visible under its text

#### Scenario: The quantities follow the portions
- **GIVEN** the same recipe for 4, changed to 8 portions
- **WHEN** the same step is shown
- **THEN** « 400 g » and « 6 » are shown, in the colour of a recalculated quantity, and VoiceOver reads « recalculé »

#### Scenario: A doubt recalls nothing
- **GIVEN** a recipe with « beurre » in « Pâte » and « beurre » in « Garniture », and a step « Ajouter le beurre. »
- **WHEN** Pas à pas shows that step
- **THEN** « Dans cette étape » is not shown

#### Scenario: The longest name wins
- **GIVEN** a recipe with « 100 g » of « sucre » and « 20 g » of « sucre glace », and a step « Saupoudrer de sucre glace. »
- **WHEN** Pas à pas shows that step
- **THEN** only « 20 g » « sucre glace » is recalled

### Requirement: Pas à pas opens again where it was left
While the fiche stays open, the app in the background included, « Pas à pas » closed by « Fermer » SHALL open again on the page it was left at, and its buttons SHALL read « Reprendre à l'étape N » once a step was reached. « Terminé » SHALL put it back to its first page. The page SHALL be forgotten when the fiche is left and when another analysis changes the steps; it MUST NOT be sent to the server nor written on the iPhone, and going through the steps MUST NOT change the reading position nor the read status (RG-44, RG-62, RG-76, RG-150).

#### Scenario: Pas à pas opens again at the step left
- **GIVEN** the fiche of the `recipe` example, « Pas à pas » closed by « Fermer » on « Étape 2 sur 3 »
- **WHEN** « Reprendre à l'étape 2 » is pressed
- **THEN** « Étape 2 sur 3 » is shown at once, the ticks and the portions as they were

#### Scenario: Terminé starts again from the beginning
- **GIVEN** « Pas à pas » closed by « Terminé » on the last step
- **WHEN** the fiche is shown, then « Pas à pas » pressed
- **THEN** the button read « Pas à pas », and the first page is shown

#### Scenario: Leaving the fiche forgets the step
- **GIVEN** « Pas à pas » closed on « Étape 2 sur 3 »
- **WHEN** the fiche is left, then opened again
- **THEN** its button reads « Pas à pas », and no request was sent

#### Scenario: Another recipe forgets the step
- **GIVEN** « Pas à pas » closed on « Étape 3 sur 3 »
- **WHEN** a sync brings another analysis with other steps
- **THEN** the button reads « Pas à pas », and the first page is shown when it is pressed

#### Scenario: Going through the steps does not read the fiche
- **GIVEN** a tutorial in progress at 10 %
- **WHEN** « Pas à pas » is read to its last page and closed, then the fiche left
- **THEN** no position was sent, and the item is still « En cours »

### Requirement: The screen stays awake while Pas à pas is open
While Pas à pas is open the app SHALL keep the screen from sleeping, and SHALL let it sleep again as soon as the mode is closed or the fiche is left; the fiche alone SHALL never keep the screen awake. The mode SHALL say « L'écran reste allumé » (RG-150, ADR-0011, decided by Ghislain on 7 December 2026).

#### Scenario: Opening Pas à pas keeps the screen awake until it closes
- **GIVEN** the fiche of the `recipe` example, then the one of the `tutorial` example
- **WHEN** « Pas à pas » is opened, then « Fermer » is pressed
- **THEN** the screen was kept awake once while the mode was open, and released when it closed

#### Scenario: The fiche of a recipe does not keep the screen awake
- **GIVEN** the fiche of the `recipe` example
- **WHEN** it is opened and scrolled
- **THEN** the screen is never kept awake

### Requirement: Pas à pas is usable with large texts, VoiceOver and reduced motion
Every page SHALL scroll when it is taller than the screen, its buttons staying visible, no text cut at any text size. After « Suivante » or « Précédente », VoiceOver SHALL be on the title of the page shown, and only that page SHALL be read. With reduced motion the page SHALL change at once. At most three pages SHALL be drawn, whatever the number of steps (RG-150, ADR-0051).

#### Scenario: A long step scrolls at the largest text size
- **GIVEN** a step of 900 characters, at the largest text size
- **WHEN** its page is shown
- **THEN** its whole text can be scrolled to, and « Précédente », « Suivante » and « Fermer » stay visible

#### Scenario: VoiceOver follows the page shown
- **WHEN** « Suivante » is pressed
- **THEN** the focus of VoiceOver is asked on « Étape 2 sur 3 », and the other pages are hidden from it

#### Scenario: With reduced motion the page changes at once
- **GIVEN** iOS set to reduce motion
- **WHEN** « Suivante » is pressed
- **THEN** the scroll asked is not animated

#### Scenario: Forty steps draw three pages at most
- **GIVEN** a tutorial of forty steps
- **WHEN** Pas à pas shows « Étape 20 sur 40 »
- **THEN** the steps 19 to 21 are drawn, and no other

### Requirement: Pas à pas follows the steps of the user
« Pas à pas » SHALL go through the steps and the ingredients as the user changed, added or removed them, and SHALL NOT let a passage be changed. A change of the user SHALL NOT forget the page left (RG-150, RG-164).

#### Scenario: The steps are those of the user
- **GIVEN** the `recipe` example with its first step changed, one added after it and the last removed
- **WHEN** « Pas à pas » is gone through
- **THEN** its three steps are the first as changed, the added one, then the second of Hippo

#### Scenario: A change keeps the page
- **GIVEN** « Pas à pas » closed on « Étape 2 sur 3 »
- **WHEN** the third step is changed
- **THEN** « Reprendre à l'étape 2 » is still offered

#### Scenario: Fewer steps than the page left
- **GIVEN** « Pas à pas » closed on « Étape 3 sur 3 »
- **WHEN** a step is removed, then « Pas à pas » opened
- **THEN** « Étape 2 sur 2 » is shown

### Requirement: The name of a step is underlined each time its page is shown
In « Pas à pas », « Étape N » of a recipe and the title of a step of a tutorial SHALL have a stroke of ink under them (`ink-drawings`), drawn from left to right in 360 ms each time their page becomes the one shown, by a finger or by a button, once it is in sight. It SHALL stay whole until its page is out of sight, and be taken back there. It SHALL be whole and still on the page the mode opens on, and with reduced motion. The text of the step SHALL be whole from the moment its page comes into sight: one cooks with it (RG-150, ADR-0051).

#### Scenario: The stroke of a step is drawn each time its page is shown
- **GIVEN** « Pas à pas » open on the first step of a recipe
- **WHEN** the user turns to the second, to the first, then to the second again
- **THEN** the stroke of the first was whole at the opening, and each one is drawn as its page comes, whole as long as it is seen, and taken back once it is not

#### Scenario: The stroke of a page far away waits until it is seen
- **GIVEN** « Pas à pas » open on the fifth step of a tutorial
- **WHEN** « Précédente » is pressed three times in a row
- **THEN** no stroke is drawn on the steps passed on the way, and the one of the second step is drawn as it comes into sight

#### Scenario: With reduced motion the stroke of a step is whole
- **GIVEN** iOS set to reduce motion
- **WHEN** the user turns the pages of a tutorial
- **THEN** every stroke is whole at once

#### Scenario: The text of a step does not wait
- **WHEN** a page of « Pas à pas » comes into sight
- **THEN** its text has all its ink
