# Delta for library

## MODIFIED Requirements

### Requirement: An empty list says why
With a copy, an empty list SHALL say « Aucun résultat » with the reason (the words, the filters, or both) when a search or a filter is active, with « Retirer les filtres », which clears the filters and the search, or « Effacer la recherche » when no filter is active; otherwise « Rien ici », « Aucun élément pour l'instant. », or, when the copy holds no item at all, « Encore rien à ranger » with how to capture and « Capturer » (RG-01, RG-96).

#### Scenario: No result says why
- **WHEN** a search alone, a filter alone, then both find nothing
- **THEN** « Aucun résultat » comes with « Aucun élément ne contient tous ces mots. », « Aucun élément ne correspond à ces filtres. », « Aucun élément ne contient tous ces mots avec ces filtres. »

#### Scenario: Retirer les filtres clears everything
- **GIVEN** the page of Dev, with one item, and a search and a filter that find nothing
- **WHEN** « Retirer les filtres » is pressed
- **THEN** the item is listed on the page of Dev, the search is empty and no filter is written

#### Scenario: An empty library explains how to capture
- **GIVEN** a copy synced without any item, and no search nor filter
- **WHEN** « Tous les éléments » is shown and « Capturer » pressed
- **THEN** « Encore rien à ranger » and « Partage un lien depuis Safari ou Instagram. Hippo le rangera cette nuit. » were visible, and the Capture sheet is shown

#### Scenario: A page without item says so
- **GIVEN** a copy with one item, in Dev, and an empty category Cuisine
- **WHEN** the page of Cuisine is shown
- **THEN** « Rien ici » and « Aucun élément pour l'instant. » are visible, without any button

#### Scenario: A search alone is cleared by its name
- **GIVEN** « Tous les éléments » with one item, and a search that finds nothing, without filter
- **WHEN** « Effacer la recherche » is pressed
- **THEN** « Retirer les filtres » was not visible, the search is empty and the item is listed
