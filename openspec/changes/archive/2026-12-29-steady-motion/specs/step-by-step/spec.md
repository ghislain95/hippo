# Delta

## MODIFIED Requirements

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

## REMOVED Requirements

### Requirement: The name of a step is underlined as its page is first shown
**Reason**: a stroke drawn once stayed whole for ever.
**Migration**: replaced by « The name of a step is underlined each time its page is shown ».

## ADDED Requirements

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
