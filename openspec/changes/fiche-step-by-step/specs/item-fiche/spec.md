# item-fiche

## MODIFIED Requirements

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

## REMOVED Requirements

### Requirement: Pas à pas shows a recipe one step at a time
**Reason**: moved to the capability `step-by-step`, where the mode also serves a tutorial and opens again at the step left.
**Migration**: none; the same scenarios are in `step-by-step`.

### Requirement: The screen stays awake while Pas à pas is open
**Reason**: moved to the capability `step-by-step` with the mode itself.
**Migration**: none; the same scenarios are in `step-by-step`.
