## MODIFIED Requirements

### Requirement: The portions last while the fiche is open
The portions chosen SHALL last while the fiche stays open, the app in the background included, SHALL be sent to the server only with the recipe added to the shopping list, and SHALL be, when the fiche is opened again or its recipe is replaced by a reanalysis, those of the shopping list when the recipe is in it, else those of the recipe (RG-44, RG-97, RG-108, RG-109).

#### Scenario: The portions are forgotten when the fiche is left
- **GIVEN** the fiche of the `recipe` example changed to « 3 personnes », not in the shopping list
- **WHEN** the fiche is left, then opened again
- **THEN** « 2 personnes » and « 200 g » are visible, and no request was sent

#### Scenario: A reanalysis starts from the new recipe
- **GIVEN** the fiche of the `recipe` example changed to « 3 personnes », not in the shopping list
- **WHEN** a synchronisation brings another recipe for « 4 personnes » in the same item
- **THEN** « 4 personnes » is visible, with its quantities as written

#### Scenario: An open fiche keeps its portions
- **GIVEN** the fiche of the `recipe` example open as written, the recipe not in the shopping list
- **WHEN** a synchronisation brings the list with this recipe for six
- **THEN** « 200 g » is still visible, with « Mettre la liste à jour, pour 2 »

#### Scenario: A recipe of the list opens on its portions
- **GIVEN** the `recipe` example in the shopping list for three
- **WHEN** its fiche is opened
- **THEN** « 3 personnes » and « 300 g » are visible, with « Dans la liste, pour 3 »
