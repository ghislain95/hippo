## MODIFIED Requirements

### Requirement: The library opens on its shelves
The library SHALL open on its shelves, its search in sight until they scroll, in this order: the sync line when it has something to say, the captures to send, the shortcuts, « Tous les éléments » last, « Plonger dans ta mémoire » once an item has a fiche, « Liste de courses », « Catégories », with « Organiser » when there are two categories or more, the roots and « Nouvelle catégorie », then « Types » and « Tags », folded, the line that says where the gestures are, and the sea once an item has a fiche; without any item the shortcuts read 0, and without any type or carried tag its row is absent (RG-06, RG-131, RG-132, RG-152).

#### Scenario: The shelves are in order and folded
- **GIVEN** a copy with Tech, Dev under it and Cuisine, the type Recette and the tag `helm`, carried by an item that has a fiche
- **WHEN** the library is shown
- **THEN** it reads, in order, « À lire », « En cours », « Épinglés », « À trier », « Tous les éléments », « Plonger dans ta mémoire », « Liste de courses », « Catégories », « Organiser », Cuisine, Tech, « Nouvelle catégorie », « Types » 1, « Tags » 1, the help line, « 1 chose dort là-dessous. », « Plonger dans ta mémoire », and neither Dev, Recette nor `helm`

#### Scenario: Without any item the shelves are still there
- **GIVEN** a copy with the category Cuisine, without any item, type nor tag
- **WHEN** the library is shown
- **THEN** the five shortcuts and Cuisine read 0, and neither « Plonger dans ta mémoire », « Types » nor « Tags » is shown

#### Scenario: « Plonger dans ta mémoire » comes with the first fiche
- **GIVEN** a copy whose two items are pending
- **WHEN** the library is shown, then a sync brings the fiche of one of them, and the row « Plonger dans ta mémoire » is pressed
- **THEN** the row was absent, then there without any number, and « Plonger » is shown over the shelves
