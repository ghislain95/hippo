## MODIFIED Requirements

### Requirement: « Faire la revue » opens the review
Pressing « Faire la revue » in the scene SHALL open the review screen in the Aujourd'hui tab, under the sea that rises (`rising-sea`); its accessibility label SHALL say its counts (RG-70).

#### Scenario: The button of the scene opens the review
- **GIVEN** a copy with six items analysed since the review date, one proposed category and one proposed type
- **WHEN** « Faire la revue » is read by its role and pressed
- **THEN** it is a button labelled « Faire la revue, 6 éléments rangés, 1 catégorie et 1 type proposés », and the review screen is shown in the Aujourd'hui tab
