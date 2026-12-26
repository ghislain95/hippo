# Delta: app-shell

## MODIFIED Requirements

### Requirement: Titles are in the title font
The titles of the screens, of the fiches, of their sections, of the cards of the review and of the messages, the name of a category on its tile and the sentence of the sea of the library SHALL be in Instrument Serif, embedded in the app, never downloaded; every other text, the title of an item in a list, card or row, included, SHALL stay in the iPhone's font. Without that font a title SHALL still be written in full, in bold, in the iPhone's font.

#### Scenario: Titles and texts have each their font
- **WHEN** Aujourd'hui, the shelves of the library, a fiche with its sections, the review and an empty state are shown
- **THEN** their titles, the names on the tiles and the sentence of the sea are in Instrument Serif, and their other texts are not

#### Scenario: A title without its font is still a bold title
- **WHEN** a title is drawn
- **THEN** it asks for the bold weight, which iOS gives in its own font when Instrument Serif is missing

#### Scenario: The build embeds the title font with its licence
- **WHEN** the configuration of the app is evaluated
- **THEN** it embeds a font file that is in the repository, whose family is the one the titles ask for, with its licence beside it

#### Scenario: The large title of a tab follows the text size
- **WHEN** Aujourd'hui is shown at the standard text size, at the largest standard one, then at the largest accessibility one
- **THEN** its large title is in Instrument Serif, at 44, 52, then 78 points
