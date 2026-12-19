## MODIFIED Requirements

### Requirement: A change of what is listed goes back to the top
A change of the filters, of the search or of the subcategory SHALL bring the list back to its top, its large title and its search unfolded, even when it was scrolled far enough to fold them; while a search is typed, its top SHALL be under the bar iOS then shows, without a void above the results; a change of the copy MUST NOT move it (RG-95, RG-96).

#### Scenario: A change of the filters or of the search goes back to the top
- **GIVEN** the page of Dev scrolled down
- **WHEN** a search is typed, then changed, then a filter chosen, then a subcategory
- **THEN** the list is brought back to its top each time it is not there

#### Scenario: A sync does not move the list
- **GIVEN** « Tous les éléments » scrolled down
- **WHEN** a sync adds an item
- **THEN** the list is sent no scroll command

#### Scenario: The large title unfolds again after a change of the filters
- **GIVEN** the page of Dev, its large title unfolded, then scrolled down until the title folded
- **WHEN** a filter is chosen
- **THEN** the list is brought back to minus the height of the bar with its title unfolded, and once more when iOS has unfolded it, never to minus the folded height

#### Scenario: A search goes back to the top of the bar iOS shows while it is typed
- **GIVEN** the page of Dev scrolled down, a search typed, the bar shorter as iOS shows it during a search
- **WHEN** the search is changed at the top of the results, then changed again once scrolled down
- **THEN** nothing is sent the first time, and the second the list is brought back to minus the height of that shorter bar
