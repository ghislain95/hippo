# Spec Delta

## ADDED Requirements

### Requirement: Pinned items come first in the lists that ask for them
A list asked with the pinned items first SHALL give them first, then the others, each newest first, whatever its filters. With a search or with À trier, pinned items MUST NOT be put first. A list that does not ask for it SHALL be newest first (RG-77, RG-95, RG-100, RG-131).

#### Scenario: Pinned items come first in a category
- **GIVEN** in Cuisine an older pinned item and a newer item not pinned
- **WHEN** the list of Cuisine is read with the pinned items first
- **THEN** the pinned item comes first

#### Scenario: Pinned items come first without any filter and with any other
- **GIVEN** an older pinned item and a newer item not pinned, both to read and of the type Recette
- **WHEN** the list is read with the pinned items first, without filter, then on « to read », then on Recette
- **THEN** the pinned item comes first each time

#### Scenario: Pinned items keep their place in À trier and during a search
- **GIVEN** two items without category titled « Levain », an older pinned one and a newer one not pinned
- **WHEN** the list is read with the pinned items first, on À trier, then searched for `levain`
- **THEN** the newer item comes first both times

#### Scenario: A list that does not ask for the pinned items first is newest first
- **GIVEN** an older pinned item and a newer item not pinned
- **WHEN** the list of Aujourd'hui is read
- **THEN** the newer item comes first

### Requirement: The copy gives the dates of a whole list
For any filters, the copy SHALL give the capture date and the pin of every item the list holds, read or not yet, so that a list can be cut by date with true numbers from its first page (RG-131).

#### Scenario: The dates cover the items not read yet
- **GIVEN** 120 items in Cuisine, 3 of them pinned, and one item in Dev
- **WHEN** the first 50 items of Cuisine and the dates of the list are read
- **THEN** there are 120 dates, 3 of them pinned, as many as the count of the list

#### Scenario: A year of captures is dated quickly
- **GIVEN** a copy of 10 000 items
- **WHEN** the dates of the whole library and the five counts of the shelves are read
- **THEN** each is answered within a second

## REMOVED Requirements

### Requirement: Pinned items come first within a category
**Reason**: RG-77 made precise on 2026-12-16: the pinned items come first in every list of the library, not in a category only.
**Migration**: « Pinned items come first in the lists that ask for them ». `GET /api/items` (`item-reading`) is unchanged: the app does not list through it.
