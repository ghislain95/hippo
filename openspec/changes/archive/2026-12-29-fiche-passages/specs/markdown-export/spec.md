## ADDED Requirements

### Requirement: The export holds the version of the user and says who wrote it
The fiche of an exported item SHALL be the one its user reads: a changed passage followed by « (modifié par toi) », an added one by « (ajouté par toi) », an annotation after its passage, after « Noté par toi : », and no removed passage. The words of the user SHALL be read as the plain text of a fiche (RG-91, RG-145, RG-164).

#### Scenario: Each word of the user is marked
- **GIVEN** a recipe with an ingredient and a step changed, a step added, one annotated and one removed
- **WHEN** the user exports
- **THEN** its file holds the version of the user with its marks, neither the text of Hippo that was changed nor the removed step, and the steps are numbered without a gap

#### Scenario: The words of the user cannot break the file
- **GIVEN** a passage changed into a text that holds `# `, a list, an opened code mark and an empty line
- **WHEN** the user exports
- **THEN** it is read as text in its place, and the heading that follows is still a heading

#### Scenario: A fiche without passages is exported as before
- **GIVEN** the example fiche of each content type, without passages
- **WHEN** the user exports
- **THEN** each file is what it was, byte for byte

## MODIFIED Requirements

### Requirement: An item's file follows a fixed order
After the front matter, an item's file SHALL hold, in this order: the title as a level-1 heading, its images, its capture note under « Note de capture » (or, for an item of kind `note`, its text under « Note »), what its capture note adds after « Noté par toi : », its fiche, what its capture note left out after « Laissé de côté à ta demande : », the answers to its requests under « Cherché à ta demande » and « Comparé à ta demande », its supplement under « Trouvé sur le web », its links under « Dans tes autres fiches », what its user wrote in a former fiche under « Noté par toi », then its annotations under « Annotations ». The supplement SHALL begin with the words that say the AI searched and wrote it, with the date of the search, then give each sentence followed by the names of its sites, each a link to its page. Each link to another fiche SHALL give its sentence and the title of the other item, « Complétée par » or « Complète », as text, under a heading followed by the words that say the AI wrote them. What the note adds and what it left out SHALL each be a paragraph of plain text on one line, without a word on the transcript nor the original, which the export does not hold. Each answer to a request SHALL begin with what was asked and with the words that say the AI wrote it, with its date; a search SHALL then give its sentences as the supplement does, and a comparison, for each other fiche named by its title as text, a table of the aspects with « Ici » and this title, « Ne le dit pas » in an empty cell. A request without answer SHALL NOT be exported. A part the item does not have SHALL be left out with its heading (RG-45, RG-91, RG-143, RG-144, RG-145, RG-155, RG-158, RG-165).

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

#### Scenario: What the note adds and leaves out is around the fiche
- **GIVEN** an analysed link with a capture note, `note_added` « Fictor déjà testé, trop lent sur ton portable. », `note_left_out` « le bootcamp », a supplement and annotations
- **WHEN** the user exports
- **THEN** its file holds, in order, « Note de capture » with the note, « Noté par toi : » with the addition, the fiche, « Laissé de côté à ta demande : le bootcamp. », « Trouvé sur le web », then « Annotations », and no word on the transcript

#### Scenario: The two texts of the note cannot break the file
- **GIVEN** an analysed link whose `note_added` and `note_left_out` start with `# ` and hold an opened code mark
- **WHEN** the user exports
- **THEN** both are read as plain text, and the heading that follows each is still a heading

#### Scenario: The answers to the requests are between the fiche and the supplement
- **GIVEN** an analysed link with a `note_left_out`, an answered search « Quel est le prix de Fictor ? », a comparison with « Parlotte, dictée vocale » that has an empty cell, and a supplement
- **WHEN** the user exports
- **THEN** its file holds, in order, the fiche, « Laissé de côté à ta demande : », « Cherché à ta demande » with the question, the date, the sentence and its page, « Comparé à ta demande » with the title of the other item, the table and « Ne le dit pas », then « Trouvé sur le web »

#### Scenario: A request without answer is not exported
- **GIVEN** an analysed link with a waiting request
- **WHEN** the user exports
- **THEN** its file holds neither « Cherché à ta demande » nor the question

#### Scenario: A cell of a comparison cannot break its table
- **GIVEN** a comparison whose cells and other title hold `|`, a line break and an opened code mark
- **WHEN** the user exports
- **THEN** the table has as many rows and columns as the comparison, and the heading that follows is still a heading

#### Scenario: What went down is between the links and the annotations
- **GIVEN** an item with annotations and a link to another, analysed again after a passage was changed, one annotated and one added
- **WHEN** the user exports
- **THEN** its file holds, after « Dans tes autres fiches » and before « Annotations », the heading « Noté par toi » with « À la place de : », « À propos de : » and « Ajouté par toi », each with the words of the user
