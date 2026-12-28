## MODIFIED Requirements

### Requirement: One sheet files an item
One sheet SHALL file an item. It SHALL be titled by the word that was touched: « Corriger » when a « Corriger » opened it (the menu of a fiche, of a card or of a row, a swipe or a button of a card, the review and the bar of its fiche), « Ranger » when the category or the type of the item was touched, or its address opened. Nothing else in it SHALL depend on that: the same kinds, the same choices, the same button « Ranger dans … », which reads « Ranger » in its bar at the accessibility text sizes. It SHALL show three kinds, « Catégorie », « Type » and « Tags », each with its value in the draft, one of them open: « Catégorie », unless the sheet was opened from the type. Under them, the field and the choices of the open kind. It SHALL open for any item of the copy, private ones included, on the item as its last write makes it, even before the copy shows that write. The choices of a type of an item that has a fiche SHALL say « La fiche garde sa mise en forme. » (RG-13, RG-50, RG-58, RG-60, RG-63, RG-102).

#### Scenario: The sheet shows the three values of the item
- **GIVEN** an item in Java & Spring, under Dev, of type Article technique, tagged `java`
- **WHEN** its sheet is opened
- **THEN** « Catégorie » is open with « Java & Spring », beside « Article technique » and `java`, and the button reads « Ranger dans Java & Spring »

#### Scenario: The sheet has the name of what was touched
- **GIVEN** an item in Dev, of type Astuce
- **WHEN** its sheet is opened by the category, then by the type of its fiche, by « Corriger… » in the menu of its fiche, and by its address
- **THEN** it is titled « Ranger », « Ranger », « Corriger », then « Ranger », and its button reads « Ranger dans Dev » each time

#### Scenario: At the largest text sizes Corriger still ends by Ranger
- **GIVEN** the largest accessibility text size, and an item in Dev
- **WHEN** « Corriger… » is chosen in the menu of its fiche
- **THEN** the sheet is titled « Corriger », and the button of its bar reads « Ranger »

#### Scenario: Ranger opened again at once starts from the last filing
- **GIVEN** an item in IA, put in Cuisine with its sheet, whose copy does not show it yet
- **WHEN** the sheet is opened again at once
- **THEN** it opens on Cuisine alone

#### Scenario: An item gone from the copy is said
- **GIVEN** an id the copy does not hold
- **WHEN** the sheet is opened by its address
- **THEN** « Cet élément n'est plus dans ta bibliothèque. » is shown, without a field nor a button that writes
