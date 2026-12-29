## ADDED Requirements

### Requirement: An ounce of a liquid is a fluid ounce
An amount in ounces SHALL be converted to millilitres, 30 each, when its ingredient is, for certain, a liquid the app knows, and to grams otherwise, in the fiche, the steps and the shopping list alike (RG-109, RG-166, decided by Ghislain on 29 December 2026).

#### Scenario: An ounce of a liquid is in millilitres
- **GIVEN** « 8 oz » of lait entier, « 2 oz » of gin and « 14 oz » of bouillon de poulet faible en sodium
- **WHEN** their equivalents are asked
- **THEN** they are « ≈ 240 ml », « ≈ 60 ml » and « ≈ 420 ml »

#### Scenario: What is sold by weight stays in grams
- **GIVEN** « 14 oz » of lait concentré sucré, « 8 oz » of crème fraîche and « 8 oz » of chocolat au lait
- **WHEN** their equivalents are asked
- **THEN** they are « ≈ 395 g », « ≈ 225 g » and « ≈ 225 g »

#### Scenario: A step reads the liquid beside its ounces
- **GIVEN** steps saying « Verser 8 oz de lait. », « Verser 1 tasse (8 oz) de lait. » and « Verser le lait (8 oz). »
- **WHEN** they are read
- **THEN** each « 8 oz » is followed by « ≈ 240 ml »

#### Scenario: Ounces of milk and centilitres make one row
- **GIVEN** a shopping list with « 50 cl » of lait for Crêpes and « 8 oz » of lait for Gâteau aux myrtilles
- **WHEN** it is shown
- **THEN** one row Lait reads « ≈ 74 cl »
