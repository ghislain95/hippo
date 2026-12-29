# recipe-portions Specification

## Purpose
The portions of a recipe in the iPhone app (RG-108): the control that changes or multiplies them in its fiche and in « Pas à pas », which quantities of its ingredients and of its steps are recalculated without AI, how they are rounded, and which ones keep their text and say so. The rest of the fiche is `item-fiche`.

## Requirements

### Requirement: The portions of a recipe are changed from its fiche
The fiche of a recipe whose portions are one number (« 4 personnes », « Pour 4 », « 12 cookies ») SHALL show them as written with « − » and « + », which change that number by one, or by a quarter of the recipe from 12 on, never below one nor above ten times the recipe; once changed it SHALL show the new number with its unit, what the recipe was written for, and « Revenir à N », which brings back every text as written (RG-41, RG-108).

#### Scenario: The quantities follow the portions
- **GIVEN** the `recipe` example, for « 2 personnes », with « 200 g » of spaghetti and « 40 g » of parmesan
- **WHEN** « + » is pressed once
- **THEN** « 3 personnes », « 300 g » and « 60 g » are visible, with « Recette d'origine : 2 personnes. »

#### Scenario: Coming back to the recipe as written
- **GIVEN** the same fiche changed to « 3 personnes »
- **WHEN** « Revenir à 2 » is pressed
- **THEN** every quantity and step is as written, and « Recette d'origine » is gone

#### Scenario: The portions stop at one
- **GIVEN** the same fiche changed to « 1 personne »
- **WHEN** « − » is pressed
- **THEN** it stays at « 1 personne », and « − » is announced disabled

#### Scenario: A large batch moves by a quarter of the recipe
- **GIVEN** a recipe for « 12 cookies »
- **WHEN** « + » is pressed once, then « − » twice
- **THEN** « 15 cookies », then « 12 cookies », then « 9 cookies » are visible

### Requirement: A recipe without one number of portions is multiplied
When its portions are absent or are not one number (« 4 à 6 personnes », « un gâteau de 24 cm »), the fiche SHALL show « Portions non précisées », or the portions as written, and « Quantités × 1 », and the same buttons SHALL multiply the quantities by ½, 1, 2, 3 or 4; « Quantités d'origine » SHALL bring back every text as written (RG-41, RG-108).

#### Scenario: A recipe without portions is doubled
- **GIVEN** the `recipe` example with `servings` null
- **WHEN** « + » is pressed
- **THEN** « Portions non précisées », « Quantités × 2 » and « 400 g » of spaghetti are visible

#### Scenario: A range of portions is multiplied
- **GIVEN** the `recipe` example with `servings` « 4 à 6 personnes »
- **WHEN** « − » is pressed
- **THEN** « 4 à 6 personnes », « Quantités × ½ » and « 100 g » of spaghetti are visible

### Requirement: A quantity is recalculated only when it is read with certainty
Once the portions are changed, the app SHALL recalculate, without AI, a quantity that starts with one number or one range (digits, a decimal, a fraction, a number in words), with a metric unit, a spoon, a counted thing or no unit; it SHALL keep as written, with « Quantité d'origine, non recalculée », one without number (« au goût »), one vague measure (« une pincée », « un filet »), a size (« 3 cm »), a fraction that may be a range (« 2/3 gousses »), and one holding another number, unless each piece has that weight (« 2 boîtes de 400 g ») (RG-41, RG-108).

#### Scenario: Each form of quantity is recalculated or kept
- **GIVEN** quantities written « 1,2 kg », « 25 cl », « 1/2 c. à café », « 2 à 3 gousses », « 3 », « 2 boîtes de 400 g », « une pincée », « 1 boîte (400 g) », « 200 g + 50 g », « 1 morceau de 3 cm » and « au goût »
- **WHEN** the recipe is multiplied by one and a half
- **THEN** the first six read « 1,8 kg », « 38 cl », « ¾ c. à café », « 3 à 4 ½ gousses », « 4 ½ » and « 3 boîtes de 400 g », and the others keep their text

#### Scenario: A fraction that may be a range is kept
- **GIVEN** quantities written « 2/3 gousses », « 3/4 pommes », « 2/3 tasse », « 3/4 c. à café » and « 3/4 de litre »
- **WHEN** the recipe is doubled
- **THEN** the first two keep their text, and the others read « 1 ⅓ tasse », « 1 ½ c. à café » and « 1,5 l »

#### Scenario: A quantity that is kept says so
- **GIVEN** a recipe with « une pincée » of salt
- **WHEN** its portions are changed
- **THEN** « une pincée » is unchanged, with « Quantité d'origine, non recalculée »

#### Scenario: An ingredient without quantity says so once the portions change
- **GIVEN** the `recipe` example, whose pepper has no quantity
- **WHEN** its portions are changed
- **THEN** « Quantité non précisée » is visible on the row of the pepper, and was not before

#### Scenario: A number in a note says that it is not recalculated
- **GIVEN** « 2 » « boîtes de tomates » with the note « 400 g chacune »
- **WHEN** the portions are changed
- **THEN** the note is unchanged, with « Note écrite pour les quantités d'origine » on its row

#### Scenario: The name of an ingredient is never rewritten
- **GIVEN** the `recipe` example, with « 1 » « citron non traité » for two
- **WHEN** the portions are changed to four
- **THEN** « 2 × citron non traité » is visible

### Requirement: A recalculated amount is rounded to what can be measured
A recalculated weight or volume SHALL be rounded to 5 g or 5 ml from 100, to 1 from 10, finer below, shown in kg or l from 1 000; a spoon or a counted thing SHALL be shown as a whole and a quarter, a third or a half, exact below ten, and whole from ten on (RG-108, decided by Ghislain on 17 December 2026).

#### Scenario: Amounts are rounded by their size
- **GIVEN** « 350 g » and « 750 g » for six, « 3 » and « 1 c. à soupe » for four
- **WHEN** the first two are made for five and for twelve, the last two for six
- **THEN** they read « 290 g », « 1,5 kg », « 4 ½ » and « 1 ½ c. à soupe »

### Requirement: The quantities cited in the steps follow the portions
Once the portions are changed, a step SHALL show recalculated and highlighted each quantity the step asks for (« ajouter 200 g », « les 3 œufs ») and that is followed by the name of an ingredient of the recipe, in the fiche and in « Pas à pas »; a time, a temperature, a size, a division (« couper en 2 »), an amount per piece, « un » or « une », every amount of a sentence that gives a rate (« par personne », « pour 500 g », « au litre ») and any in doubt SHALL stay as written, and the fiche and each step of « Pas à pas » SHALL say that what is not highlighted is written for the recipe's own portions (RG-41, RG-108, decided by Ghislain on 17 December 2026).

#### Scenario: A step follows the portions
- **GIVEN** a recipe for four with coconut milk and the step « Verser 40 cl de lait de coco. Laisser mijoter 15 minutes à 180 °C. »
- **WHEN** it is changed to six
- **THEN** the step reads « Verser 60 cl de lait de coco. Laisser mijoter 15 minutes à 180 °C. », and « En couleur : recalculé. Le reste est écrit pour 4 personnes. » is visible

#### Scenario: What is not an amount of an ingredient stays as written
- **GIVEN** a recipe with beef, flour, onion and garlic, and steps saying « boulettes de 30 g de bœuf », « 20 g de farine par personne », « couper en 2 l'oignon », « une gousse d'ail », « plat de 24 cm »
- **WHEN** its portions are changed
- **THEN** every one of them is as written

#### Scenario: A sentence that gives a rate stays as written
- **GIVEN** steps saying « Cuire 20 minutes pour 500 g de rôti. », « Par assiette, compter 2 œufs. », « Dans chaque bol, verser env. 10 cl de lait. », « Compter 100 g de riz/pers. », « Pour 4 personnes, compter 400 g de riz. » and « 10 g de sel au litre », each of an ingredient of the recipe
- **WHEN** its quantities are doubled
- **THEN** every one of them is as written

#### Scenario: A container is an amount only with what it holds
- **GIVEN** a recipe with « feuilles de brick », and the steps « Beurrer 2 feuilles de brick. » and « Beurrer 2 feuilles de papier cuisson. »
- **WHEN** its quantities are doubled
- **THEN** the first reads « Beurrer 4 feuilles de brick. », and the second is as written

#### Scenario: A recalculated quantity of a step is told without its colour
- **GIVEN** a recipe with flour and the step « Ajouter 200 g de farine »
- **WHEN** its quantities are doubled
- **THEN** VoiceOver reads « Ajouter 400 g (recalculé) de farine »

#### Scenario: A step written in bold follows too
- **GIVEN** a recipe with flour and the step « Ajouter **200 g** de farine »
- **WHEN** its quantities are doubled
- **THEN** it reads « Ajouter 400 g de farine », without marks

### Requirement: Pas à pas shares the portions of the fiche
The first page of « Pas à pas » SHALL show the same control, changing the fiche too, and each step SHALL say for how many it is shown (RG-108).

#### Scenario: The portions are changed in Pas à pas
- **GIVEN** the `recipe` example with « Pas à pas » open
- **WHEN** « + » is pressed, then « Suivante », then « Fermer »
- **THEN** the step said « Pour 3 personnes », and the fiche shows « 3 personnes » and « 300 g »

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

### Requirement: The portions follow the ingredients of the user
The quantities shown at other portions SHALL be computed from the ingredients as the user changed, added or removed them, and a quantity typed by the user SHALL be read as one of Hippo. While other portions are shown, the field of a quantity SHALL hold the one written for the portions of the recipe, and say for how many it is (RG-108, RG-164).

#### Scenario: A quantity of the user is recalculated
- **GIVEN** the `recipe` example for two, « spaghetti » changed to 250 g
- **WHEN** « 4 personnes » is chosen
- **THEN** « 500 g » is visible

#### Scenario: The field says for how many
- **GIVEN** the `recipe` example shown for « 4 personnes », « 400 g » of spaghetti
- **WHEN** « Modifier » is pressed on it
- **THEN** the field holds « 200 g », with « Pour 2 personnes »

#### Scenario: A quantity that is not read keeps its text
- **GIVEN** an ingredient changed to « une belle pincée »
- **WHEN** the portions are raised
- **THEN** it reads « une belle pincée », as a quantity of Hippo that is not read
