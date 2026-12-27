# Spec delta

## ADDED Requirements

### Requirement: The name of a step is underlined as its page is first shown
In « Pas à pas », « Étape N » of a recipe and the title of a step of a tutorial SHALL have a stroke of ink under them (`ink-drawings`), drawn from left to right in 360 ms the first time their page is the one shown, by a finger or by « Suivant ». It SHALL be whole and still on the page the mode opens on, on a page shown before, and with reduced motion. The text of the step SHALL be whole from the moment its page comes into sight: one cooks with it (RG-150, ADR-0051).

#### Scenario: The stroke of a step is drawn once
- **GIVEN** « Pas à pas » open on the first step of a recipe
- **WHEN** the user turns to the second, to the first, then to the second again
- **THEN** the stroke of the first was whole all along, and that of the second drawn once, whole since

#### Scenario: With reduced motion the stroke of a step is whole
- **GIVEN** iOS set to reduce motion
- **WHEN** the user turns the pages of a tutorial
- **THEN** every stroke is whole at once

#### Scenario: The text of a step does not wait
- **WHEN** a page of « Pas à pas » comes into sight
- **THEN** its text has all its ink
