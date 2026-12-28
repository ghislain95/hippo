## MODIFIED Requirements

### Requirement: A category is arranged without dragging
Each row SHALL be one element for VoiceOver, read with its place among its siblings, and offer « Monter » and « Descendre », absent at an end, and « Déplacer vers… », which offers « Tout en haut, sans parent », then every category but itself and those below it, the current place checked, and changes the screen only, at one touch. Every change SHALL be announced (RG-132).

#### Scenario: VoiceOver moves a category up and down
- **GIVEN** the roots Cuisine, Plantes and Tech, never arranged
- **WHEN** « Monter » is chosen on Tech
- **THEN** they read Cuisine, Tech, Plantes, « Ordre changé, 2 sur 3 » is announced, Tech is read with « 2 sur 3 », Cuisine offers no « Monter » and Plantes no « Descendre »

#### Scenario: VoiceOver moves a category elsewhere
- **GIVEN** the roots Cuisine and Maison, with Ménage under Maison
- **WHEN** « Déplacer vers… » is chosen on Cuisine, then Maison, then on Ménage « Tout en haut, sans parent »
- **THEN** « Cuisine est dans Maison », then « Ménage est tout en haut » are announced, the screen shows both at their place, and nothing was sent

### Requirement: Every list of categories has the same order
The shelves, « Organiser », the filter, « Ranger », the card of a category, « Fusionner dans… » and the subcategories of a page SHALL list the categories in the one order the copy gives (`offline-cache`), online or not. On the shelves, where two roots stand on a line, what they unfold SHALL come under that line (`library-shelves`): the roots, and those under each, keep that order among themselves. In its card, the row of the category itself stands right under the place chosen, before the others there: it says where it goes, not its place among them (RG-97, RG-131, RG-132).

#### Scenario: Every list follows the order of the user
- **GIVEN** a copy with the roots Tech, Cuisine and Actus arranged in that order, IA then Dev arranged under Tech, an item, and no network
- **WHEN** each of these lists is opened, Tech unfolded where it can be
- **THEN** each shows the categories it offers in the order Tech, IA, Dev, Cuisine, Actus; the shelves too when they are in rows, and in the order Tech, Cuisine, IA, Dev, Actus when they are in tiles, two by line
