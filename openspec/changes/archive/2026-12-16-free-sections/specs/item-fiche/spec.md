## ADDED Requirements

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
