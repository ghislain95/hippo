# category-arrangement

## MODIFIED Requirements

### Requirement: Every list of categories has the same order
The shelves, « Organiser », the filter, « Ranger », « Emplacement », « Déplacer vers… », « Fusionner dans… » and the subcategories of a page SHALL list the categories in the one order the copy gives (`offline-cache`), online or not. On the shelves, where two roots stand on a line, what they unfold SHALL come under that line (`library-shelves`): the roots, and those under each, keep that order among themselves (RG-97, RG-131, RG-132).

#### Scenario: Every list follows the order of the user
- **GIVEN** a copy with the roots Tech, Cuisine and Actus arranged in that order, IA then Dev arranged under Tech, an item, and no network
- **WHEN** each of these lists is opened, Tech unfolded where it can be
- **THEN** each shows the categories it offers in the order Tech, IA, Dev, Cuisine, Actus; the shelves too when they are in rows, and in the order Tech, Cuisine, IA, Dev, Actus when they are in tiles, two by line
