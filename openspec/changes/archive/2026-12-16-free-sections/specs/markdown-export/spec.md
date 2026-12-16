## ADDED Requirements

### Requirement: Free sections are exported after the template
The free sections of a fiche SHALL be written after the last part of its template and before the annotations, in their order, each under a level-2 heading with its text then its code blocks, escaped as any AI text; a fiche without them SHALL be exported as before (RG-41, RG-42, RG-91, RG-103, ADR-0007).

#### Scenario: Free sections close the fiche of each template
- **GIVEN** in turn an analysed item whose `tutorial`, `tip`, `recipe`, `place`, `resource` and `note` fiche has a free section « Compatibilité » with a text and a code block, and annotations
- **WHEN** the user exports
- **THEN** its file holds the parts of the template, then `## Compatibilité` with the text and the fenced code, then « Annotations »

#### Scenario: A fiche without free sections is exported as before
- **GIVEN** an item analysed before the free sections existed, with a `tip` fiche
- **WHEN** the user exports
- **THEN** the fiche part of its file is exactly the expected Markdown of that fiche, without any other heading

#### Scenario: A free section cannot break the Markdown
- **GIVEN** a `resource` fiche with a free section whose heading is `[[Page]]` and whose text holds a line `# Titre`
- **WHEN** the user exports
- **THEN** they read `## \[\[Page\]\]` and `\# Titre`
