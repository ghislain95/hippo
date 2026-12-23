# markdown-export

## MODIFIED Requirements

### Requirement: An item's file follows a fixed order
After the front matter, an item's file SHALL hold, in this order: the title as a level-1 heading, its images, its capture note under « Note de capture » (or, for an item of kind `note`, its text under « Note »), its fiche, its links under « Dans tes autres fiches », then its annotations under « Annotations ». Each link SHALL give its sentence and the title of the other item, « Complétée par » or « Complète », as text; the heading SHALL be followed by the words that say the AI wrote them. A part the item does not have SHALL be left out with its heading (RG-45, RG-91, RG-144, RG-145).

#### Scenario: An analysed link reads in order
- **GIVEN** an analysed link with a preview image, a capture note and annotations
- **WHEN** the user exports
- **THEN** its file holds, in order, the title heading, the image, « Note de capture » with the note, the fiche, and « Annotations » with the annotations

#### Scenario: A note's text is under « Note »
- **GIVEN** an analysed item of kind `note`
- **WHEN** the user exports
- **THEN** its text is under the heading « Note » and the file has no heading « Note de capture »

#### Scenario: The links of an item are between its fiche and its annotations
- **GIVEN** an analysed item with annotations, linked to the newer « Orane sur un NAS » with « Donne la commande de sauvegarde. »
- **WHEN** the user exports
- **THEN** its file holds, after the fiche and before « Annotations », the heading « Dans tes autres fiches », the words that say the AI wrote it, the sentence and « Complétée par « Orane sur un NAS » », and the file of the other item holds the sentence and « Complète » with its title

#### Scenario: The title of a link cannot break the file
- **GIVEN** a link to an item whose title holds Markdown characters and a line break
- **WHEN** the user exports
- **THEN** the title is read as plain text on one line, and the heading « Annotations » that follows is still a heading
