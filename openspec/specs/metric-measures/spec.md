# metric-measures Specification

## Purpose
The metric equivalent the iPhone app shows beside the American measures of a recipe (RG-166): what is converted, without AI, how it is rounded, and where it stands in the fiche and in « Pas à pas ». The shopping list is `shopping-list-screen`.

## Requirements

### Requirement: An ingredient shows its metric equivalent
The fiche SHALL show, at the right of an ingredient whose quantity is read with certainty in cups, ounces or pounds, its metric equivalent after « ≈ », the quantity of the source staying before the name; at an accessibility text size it SHALL stand under the name, and VoiceOver SHALL read « environ » for « ≈ » (RG-41, RG-166).

#### Scenario: An American recipe shows its grams
- **GIVEN** a recipe with « 2 tasses » of farine, « 4 oz » of beurre doux and « 1 lb » of bœuf haché
- **WHEN** its fiche is opened
- **THEN** « ≈ 240 g », « ≈ 115 g » and « ≈ 455 g » are visible, with « 2 tasses », « 4 oz » and « 1 lb »

#### Scenario: What is not an American measure shows nothing more
- **GIVEN** ingredients of « 200 g », « 2 c. à soupe », « 1 livre », « 3 », « 1 tasse à café », « 1 boîte de 14 oz » and « au goût »
- **WHEN** their equivalents are asked
- **THEN** there is none

#### Scenario: A source that gives both measures is left alone
- **GIVEN** « 2 tasses » of farine with the note « 250 g », and « 1 tasse (240 ml) » of lait
- **WHEN** the fiche is opened
- **THEN** no equivalent is visible

#### Scenario: The equivalent goes under the name in very large text
- **GIVEN** an accessibility text size and a recipe with « 2 tasses » of farine
- **WHEN** its fiche is opened
- **THEN** « ≈ 240 g » stands under « farine »

#### Scenario: VoiceOver reads the equivalent
- **GIVEN** a recipe with « 2 tasses » of farine
- **WHEN** its row is read
- **THEN** it says « environ 240 g »

### Requirement: A cup weighs what its ingredient weighs
A cup SHALL be converted to grams when the name of the ingredient is, for certain, one of those whose weight the app holds, and to 240 ml each otherwise; a name that goes on with a word not known to leave its weight as it is SHALL be in millilitres (RG-166, decided by Ghislain on 29 December 2026).

#### Scenario: A cup is in grams or in millilitres
- **GIVEN** « 1 tasse » of farine, farine de blé T55, sucre, sucre glace, cassonade, beurre mou, cacao en poudre, riz, lait, myrtilles, farine de lupin, riz cuit, beurre d'escargot, amandes moulues and oignons verts
- **WHEN** their equivalents are asked
- **THEN** they are ≈ 120 g, 120 g, 200 g, 115 g, 215 g, 225 g, 84 g and 200 g, then ≈ 240 ml for the last seven

### Requirement: The equivalent is computed on the exact amount
The equivalent SHALL follow the portions, computed on the exact amount and not on the one shown, and SHALL be rounded as a recalculated weight or volume (RG-108, RG-166).

#### Scenario: The equivalent follows the portions
- **GIVEN** a recipe for eight with « 1 tasse » of lait
- **WHEN** its portions are changed to nine
- **THEN** « 1 tasse » and « ≈ 270 ml » are visible

#### Scenario: A range and a large amount are converted
- **GIVEN** « 1 à 2 tasses » of farine, « 3 lb » of porc and « 8 tasses » of bouillon
- **WHEN** their equivalents are asked
- **THEN** they are « ≈ 120 à 240 g », « ≈ 1,35 kg » and « ≈ 1,9 l »

### Requirement: A step shows its equivalents in parentheses
In the fiche and in « Pas à pas », a step SHALL show after a temperature in °F its °C, to 5 near from 250 °F and to 1 below, after a size in inches its centimetres, or its millimetres under one, and after an amount in ounces, pounds or cups of something its grams or its millilitres, each with « ≈ » in parentheses, muted; a temperature and a size SHALL never follow the portions; a measure whose metric one stands beside it SHALL be left alone (RG-108, RG-150, RG-166).

#### Scenario: A step in American measures is readable in metric
- **GIVEN** a recipe with beurre and the step « Préchauffer le four à 350 °F, beurrer un moule de 9 pouces et fondre 4 oz de beurre. »
- **WHEN** the fiche is opened
- **THEN** it reads « Préchauffer le four à 350 °F (≈ 175 °C), beurrer un moule de 9 pouces (≈ 23 cm) et fondre 4 oz (≈ 115 g) de beurre. »

#### Scenario: Temperatures and sizes ignore the portions
- **GIVEN** the same recipe
- **WHEN** its quantities are doubled
- **THEN** the step reads « 350 °F (≈ 175 °C) », « 9 pouces (≈ 23 cm) » and « 8 oz (≈ 225 g) de beurre »

#### Scenario: Each form of temperature and size is converted
- **GIVEN** « 165 °F », « 350°F », « 350-375 °F », « 9 x 13 pouces », « 1/4 de pouce », « 1 pouce » and « 8 à 10 pouces »
- **WHEN** they are read in a step
- **THEN** they are followed by « ≈ 74 °C », « ≈ 175 °C », « ≈ 175 à 190 °C », « ≈ 23 x 33 cm », « ≈ 6 mm », « ≈ 2,5 cm » and « ≈ 20 à 25 cm »

#### Scenario: A measure given twice is not converted again
- **GIVEN** steps saying « 350 °F (175 °C) », « 180 °C (350 °F) », « 4 oz (115 g) de beurre », « 115 g de beurre (4 oz) » and « 9 pouces / 23 cm »
- **WHEN** they are read
- **THEN** every one of them is as written

#### Scenario: What may not be an amount is left as written
- **GIVEN** steps saying « Répartir dans 4 tasses. », « 1 tasse et demie de farine », « 1 tasse + 2 c. à soupe de farine » and « 1 tasse à café d'huile »
- **WHEN** they are read
- **THEN** every one of them is as written

#### Scenario: What cannot be converted for certain is left as written
- **GIVEN** steps saying « Baisser le four de 25 °F. », « Couper à 1 pouce et demi du bord. », « Ajouter 1 lb et 4 oz de beurre. » and « Répartir dans 4 ramequins de 6 oz. »
- **WHEN** they are read
- **THEN** every one of them is as written

#### Scenario: Pas à pas shows the same equivalents
- **GIVEN** a recipe with « 4 oz » of beurre and the step « Fondre 4 oz de beurre. »
- **WHEN** « Pas à pas » shows that step
- **THEN** « 4 oz (≈ 115 g) de beurre » is visible, and « ≈ 115 g » beside « beurre » under « Dans cette étape »

#### Scenario: An equivalent is not said to be recalculated
- **GIVEN** a recipe with the step « Cuire à 350 °F. »
- **WHEN** its portions are changed
- **THEN** VoiceOver reads « Cuire à 350 °F (environ 175 °C). », without « recalculé »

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
