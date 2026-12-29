## ADDED Requirements

### Requirement: The list takes the ingredients of the user
The sheet that adds a recipe to the shopping list SHALL offer its ingredients as the user changed or added them, without the removed ones. A list already made SHALL change only when the recipe is added again (RG-109, RG-164).

#### Scenario: The version of the user goes to the list
- **GIVEN** the `recipe` example with « spaghetti » changed to 250 g of linguine, « basilic » added and « poivre » removed
- **WHEN** it is added whole to the list
- **THEN** the list holds Linguine 250 g and Basilic, and no Poivre

#### Scenario: A list already made does not change by itself
- **GIVEN** the `recipe` example in the list
- **WHEN** its spaghetti are changed to 250 g
- **THEN** the list still reads 200 g, until the recipe is added again
