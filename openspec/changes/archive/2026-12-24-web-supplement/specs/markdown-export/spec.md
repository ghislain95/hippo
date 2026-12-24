# markdown-export

## MODIFIED Requirements

### Requirement: An item's file follows a fixed order
After the front matter, an item's file SHALL hold, in this order: the title as a level-1 heading, its images, its capture note under « Note de capture » (or, for an item of kind `note`, its text under « Note »), its fiche, its supplement under « Trouvé sur le web », its links under « Dans tes autres fiches », then its annotations under « Annotations ». The supplement SHALL begin with the words that say the AI searched and wrote it, with the date of the search, then give each sentence followed by the names of its sites, each a link to its page. Each link to another fiche SHALL give its sentence and the title of the other item, « Complétée par » or « Complète », as text, under a heading followed by the words that say the AI wrote them. A part the item does not have SHALL be left out with its heading (RG-45, RG-91, RG-143, RG-144, RG-145).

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

#### Scenario: The supplement of an item is between its fiche and its links
- **GIVEN** an analysed item with annotations, a link to another item, and a supplement of 22 December 2026: « Orane est sous licence MIT. », cited from `https://orane.example/licence`
- **WHEN** the user exports
- **THEN** its file holds, after the fiche and before « Dans tes autres fiches », the heading « Trouvé sur le web », « Recherché et écrit par l'IA le 22 décembre 2026 », the sentence and `[orane.example](https://orane.example/licence)`

#### Scenario: A sentence of the web cannot break the file
- **GIVEN** a supplement whose sentence holds Markdown characters and an address that holds parentheses
- **WHEN** the user exports
- **THEN** the sentence is read as plain text, the link leads to the whole address, and the heading that follows is still a heading

#### Scenario: The front matter does not change with a supplement
- **GIVEN** an item with a supplement
- **WHEN** the user exports
- **THEN** its front matter holds the same fields as without it
