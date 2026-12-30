# shopping-list-screen Specification

## Purpose
The shopping list in the iPhone app (RG-109): how a recipe is put in it from its fiche and brought up to date, how lines add up and are rounded to what is bought, the aisles of a shop, the basket, the lines typed by hand, and what the screen says without network or before the list was received. The server's side is `shopping-list`.

## Requirements

### Requirement: A recipe is added to the list from its fiche
Under its ingredients, the fiche of a recipe SHALL offer « Ajouter à la liste de courses », which opens a sheet with the control of the portions and every ingredient checked, except those ticked in the fiche; « Tous » and « Aucun » SHALL check or uncheck them all, and « Ajouter N ingrédients », disabled at none, SHALL put those checked in the list at the portions shown, with or without network (RG-102, RG-108, RG-109).

#### Scenario: A recipe is added whole
- **GIVEN** the fiche of the `recipe` example changed to « 3 personnes »
- **WHEN** « Ajouter à la liste de courses » is pressed, then « Ajouter 4 ingrédients »
- **THEN** the sheet is closed, the fiche says « Dans la liste, pour 3 », and the list shows Spaghetti 300 g and Parmesan râpé 60 g

#### Scenario: What is ticked in the fiche arrives unchecked
- **GIVEN** the same fiche with « poivre » ticked
- **WHEN** the sheet is opened
- **THEN** « Poivre » alone is unchecked, and the button says « Ajouter 3 ingrédients »

#### Scenario: A quantity that is not read says that it is not recalculated
- **GIVEN** a recipe with « une douzaine » of œufs, its sheet open
- **WHEN** its portions are raised
- **THEN** Œufs reads « une douzaine » with « Quantité d'origine, non recalculée »

#### Scenario: Nothing checked adds nothing
- **GIVEN** the sheet open
- **WHEN** « Aucun » is pressed
- **THEN** the button is disabled, and « Tous » takes the place of « Aucun »

### Requirement: A recipe already in the list is brought up to date
A recipe with a line left to buy SHALL be said in the list by its fiche, with its portions; at other portions the button SHALL say « Mettre la liste à jour, pour N »; its sheet SHALL check the ingredients that have a line, paired by name and quantity then by name in their order, show a line whose ingredient left the recipe with « Plus dans la recette », and offer « Retirer cette recette de la liste »; saving SHALL keep the ticks, except of the lines whose amount grows (RG-109).

#### Scenario: Changing the portions updates the list without doubles
- **GIVEN** the `recipe` example in the list for two, spaghetti ticked
- **WHEN** its fiche is set to « 3 personnes », « Mettre la liste à jour, pour 3 » pressed, then the sheet saved
- **THEN** the list holds one row Spaghetti, 300 g, not ticked any more

#### Scenario: A smaller amount keeps its tick
- **GIVEN** the `recipe` example in the list for three, spaghetti ticked
- **WHEN** it is brought back to two
- **THEN** Spaghetti, 200 g, is still ticked

#### Scenario: The same ingredient twice in a recipe keeps its two lines
- **GIVEN** a recipe with butter in « Pâte » and in « Garniture », both in the list
- **WHEN** its sheet is opened, the second unchecked, then saved
- **THEN** the list holds the butter of the first only

#### Scenario: A reanalysis removes nothing in silence
- **GIVEN** a recipe in the list with « crème liquide », reanalysed with « crème » instead
- **WHEN** its sheet is opened, then saved as it is
- **THEN** « Crème liquide » was shown checked with « Plus dans la recette », « Crème » unchecked, and the list still holds crème liquide

#### Scenario: What was bought and removed stays unchecked
- **GIVEN** a recipe with « 200 g » and « 1 c. à soupe » of farine, in the list, the 200 g bought and removed
- **WHEN** its sheet is opened
- **THEN** the « 200 g » are unchecked and « 1 c. à soupe » checked

#### Scenario: A line no longer in the recipe keeps its amount
- **GIVEN** « 20 cl » of crème liquide in the list, of a recipe for four at its portions, reanalysed as a recipe for two without it
- **WHEN** its sheet is opened, then saved as it is
- **THEN** it was shown for four with « 20 cl », and the list still reads 20 cl

#### Scenario: A recipe bought whole can be added again
- **GIVEN** the `recipe` example in the list, every line ticked
- **WHEN** its fiche is opened, the recipe added again
- **THEN** the button said « Ajouter à la liste de courses », and the list holds its four rows once, none ticked

#### Scenario: A recipe is removed from its sheet
- **GIVEN** two recipes in the list
- **WHEN** « Retirer cette recette de la liste » is pressed in the sheet of one
- **THEN** the list holds the other only

### Requirement: Lines of the same ingredient are added up
Lines of the same name, whatever its case and its plural, whose quantities can be added SHALL make one row with their total and the part of each recipe; two different names, and quantities that cannot be added, SHALL stay apart (RG-109).

#### Scenario: Two recipes with onion make one row
- **GIVEN** a curry with « 1 » « oignon » for four, set to six, and a tart with « 2 » « oignons » at its portions
- **WHEN** the list is opened
- **THEN** one row Oignon reads 4, with « Curry 1 ½ · Tarte 2 »

#### Scenario: What cannot be added stays apart
- **GIVEN** « 200 g » and « 2 c. à soupe » of farine, « 20 cl » of crème and « 10 cl » of crème liquide, « 100 g » of pâté and « 200 g » of pâtes
- **WHEN** the list is opened
- **THEN** it holds six rows

#### Scenario: A quantity that is not read is not told as recalculated
- **GIVEN** « une douzaine » of œufs of a curry at twice its portions, and of a tart at its own
- **WHEN** the list is opened
- **THEN** one row Œufs reads « 2 × une douzaine », with « Curry, quantité d'origine · Tarte une douzaine »

#### Scenario: A line without quantity joins its ingredient
- **GIVEN** « ail » « 2 gousses » in a recipe, and « ail » typed by hand
- **WHEN** the list is opened
- **THEN** one row Ail reads « 2 gousses », with the recipe and « Ajouté à la main »

### Requirement: What is bought whole is rounded up
In the list, a bare number and a counted thing SHALL be rounded up to a whole number, the detail keeping the exact amount; a weight, a volume and a spoon SHALL read as in the fiche (RG-108, RG-109, decided by Ghislain on 17 December 2026).

#### Scenario: Four and a half eggs are five to buy
- **GIVEN** a tart for four with « 3 » œufs, « 1 gousse » of ail, « 20 cl » of crème and « 1 c. à soupe » of moutarde, in the list for six
- **WHEN** the list is opened
- **THEN** it reads Œufs 5 with « Tarte 4 ½ », Ail 2 gousses, Crème 30 cl and Moutarde 1 ½ c. à soupe

#### Scenario: A whole amount is not rounded further
- **GIVEN** « 7 » citrons for seven in the list for twenty-nine
- **WHEN** the list is opened
- **THEN** Citrons reads 29

### Requirement: The list follows the aisles of a shop
The rows left to buy SHALL be grouped under « Fruits et légumes », « Pain et pâtisserie », « Crèmerie et œufs », « Viandes et poissons », « Épicerie », « Surgelés », « Boissons », « Maison » and « Autres », in this order, an aisle without row being absent, from words held by the app, without network nor AI; an unknown name SHALL be under « Autres » (RG-109, decided by Ghislain on 17 December 2026).

#### Scenario: Each row is under its aisle
- **GIVEN** épinards frais, baguette, œufs, blanc de poulet, lait de coco, petits pois surgelés, vin blanc sec, éponges and piles AAA
- **WHEN** the list is opened
- **THEN** each is under the aisle of its rank above

#### Scenario: A compound name goes where it is sold
- **GIVEN** pommes de terre, tomates pelées, bouillon de légumes, jus de citron, beurre de cacahuète, pâté de campagne and pâtes
- **WHEN** their aisles are asked
- **THEN** they are « Fruits et légumes », « Épicerie », « Épicerie », « Fruits et légumes », « Épicerie », « Viandes et poissons » and « Épicerie »

### Requirement: A row is ticked and goes to the basket
Pressing a row SHALL tick every line of it and move it to « Dans le panier · N », at the bottom, its name struck by a stroke of ink drawn from its left; pressing it again SHALL bring it back under its aisle; a ticked row SHALL stay until « Retirer les cochés » removes them all, or « Vider la liste », after a confirmation, removes everything shown (RG-102, RG-109).

#### Scenario: Ticking moves a row to the basket and back
- **GIVEN** a list with oignon of two recipes
- **WHEN** Oignon is pressed, then pressed again
- **THEN** it is announced checked under « Dans le panier · 1 », then not checked under « Fruits et légumes »

#### Scenario: What is in the basket is not bought twice
- **GIVEN** « 2 » oignons of a curry, ticked
- **WHEN** a tart with « 1 » oignon is added
- **THEN** Oignon reads 1 under « Fruits et légumes », with « Tarte », and 2 under « Dans le panier · 1 »

#### Scenario: The ticked rows are removed together
- **GIVEN** a list of three rows, two of them ticked
- **WHEN** « Retirer les cochés » is pressed
- **THEN** the third alone is left, and « Dans le panier » is gone

#### Scenario: Emptying the list asks first
- **GIVEN** a list of three rows
- **WHEN** « Vider la liste » is chosen, cancelled, then chosen and confirmed
- **THEN** the three rows were still there after the first, and « Rien à acheter » is shown after the second

### Requirement: A line is typed by hand
The field « Ajouter (café, éponges…) » SHALL add what is typed, trimmed, as a line of its own with « Ajouté à la main », stay ready for the next one, and add nothing when blank (RG-09, RG-109, decided by Ghislain on 17 December 2026).

#### Scenario: Two lines are typed one after the other
- **GIVEN** an empty list
- **WHEN** « café », a blank text, then «  éponges  » are typed and validated
- **THEN** the list holds Café and Éponges, and the field is empty and still focused

### Requirement: A row has its own gestures
A long press on a row SHALL offer « Retirer », and « Voir la recette » for each of its recipes the copy still holds; the same gestures SHALL be offered to VoiceOver (RG-79, RG-109).

#### Scenario: A row leads to its recipes
- **GIVEN** oignon of a curry and of a tart, the tart deleted since, and « café »
- **WHEN** the gestures of each row are read
- **THEN** Oignon offers the curry alone and « Retirer », and Café « Retirer » only

### Requirement: The list says what it is worth
The list SHALL show the sync line when it has something to say, and how many changes wait for the network; empty, « Rien à acheter » on its sea, and under it « Voir les recettes » when the copy holds a recipe; never received, « Liste pas encore reçue » instead, with « Réessayer », and lines can be typed all the same (RG-97, RG-102, RG-109).

#### Scenario: Changes that wait are counted
- **GIVEN** a list and no network
- **WHEN** two rows are ticked
- **THEN** « 2 changements à envoyer » is shown, and gone once the server accepted them

#### Scenario: An empty list leads to the recipes
- **GIVEN** an empty list received and a recipe in the copy
- **WHEN** the list is opened and « Voir les recettes » pressed
- **THEN** « Rien à acheter » was shown, and the list of the type Recette is open

#### Scenario: A list never received does not say that there is nothing to buy
- **GIVEN** a copy that never received the list, and no network
- **WHEN** the list is opened, then « café » typed
- **THEN** « Liste pas encore reçue » was shown without « Rien à acheter », and Café is shown

#### Scenario: A list up to date starts with its field
- **GIVEN** a list received, up to date, without any change that waits
- **WHEN** it is opened
- **THEN** neither the state of the sync nor a count is shown, and no room is kept for them between the sea and the field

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

### Requirement: The list is in metric first
A line in cups, ounces or pounds SHALL be shown, and added up, in its metric equivalent, after « ≈ », the detail giving the measure of the recipe; the total of a row SHALL carry « ≈ » as soon as one of its lines is converted; the sheet of a recipe SHALL show its ingredients the same way (RG-109, RG-166, decided by Ghislain on 29 December 2026).

#### Scenario: Cups and grams make one row
- **GIVEN** « 250 g » of farine of Crêpes and « 2 tasses » of farine of a Gâteau aux myrtilles
- **WHEN** the list is opened
- **THEN** one row Farine reads « ≈ 490 g », with « Crêpes 250 g · Gâteau aux myrtilles 2 tasses »

#### Scenario: A food without a known weight is in millilitres
- **GIVEN** « 1 tasse » of myrtilles of a recipe
- **WHEN** the list is opened
- **THEN** Myrtilles reads « ≈ 240 ml », with the recipe and « 1 tasse »

#### Scenario: Two measures of one recipe are given as one part
- **GIVEN** « 100 g » and « 1 tasse » of sucre of a Tarte, and « 50 g » of a Curry
- **WHEN** the list is opened
- **THEN** one row Sucre reads « ≈ 350 g », with « Tarte ≈ 300 g · Curry 50 g »

#### Scenario: A list without American measures is as before
- **GIVEN** « 200 g » of farine and « 2 c. à soupe » of sucre
- **WHEN** the list is opened
- **THEN** no « ≈ » is shown

#### Scenario: The sheet of a recipe is in metric first
- **GIVEN** a recipe with « 2 tasses » of farine
- **WHEN** its sheet is opened
- **THEN** Farine reads « ≈ 240 g », with « 2 tasses » under it

#### Scenario: A row that grows across two measures loses its tick
- **GIVEN** « 200 g » of farine ticked in the list, its recipe reanalysed with « 2 tasses »
- **WHEN** its sheet is saved
- **THEN** Farine is not ticked any more

### Requirement: The sea of the list rises as things are taken
The list SHALL open on a sea, under the sky of the hour, whose level is the share of its rows that are ticked. On the water SHALL be written how many are left, « à prendre », and for how many recipes when there are some; « Tout est pris » once all are ticked, « Rien à acheter » when the list is empty, « Liste pas encore reçue » when it was never received. A tick SHALL make the sea rise in 900 ms and the number roll, and taking it back SHALL make it go down, from where it is. Once all is taken, the mascot SHALL come out of the water. What is written SHALL be readable at 4.5:1 at every level, hour and text size. The level SHALL be there at once when the screen is drawn, and with reduced motion (RG-109, ADR-0051).

#### Scenario: The sea rises with each thing taken
- **GIVEN** a list of six rows of two recipes, none ticked
- **WHEN** it is opened, then a row is pressed
- **THEN** the water said « 6 à prendre » and « pour 2 recettes », then says « 5 à prendre », and its level goes up by a sixth of its way

#### Scenario: The mascot comes out once all is taken
- **GIVEN** a list of two rows, one ticked
- **WHEN** the other is pressed, then pressed again
- **THEN** « Tout est pris » is written and the mascot is out of the water, then « 1 à prendre » and it is under it again

#### Scenario: A list half taken opens at its level
- **GIVEN** a list of four rows, two ticked
- **WHEN** it is opened
- **THEN** the sea is halfway from its first image

#### Scenario: The sea changes at once with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** a row is pressed
- **THEN** the sea is at its new level at once, and the mascot, once all is taken, is simply there

### Requirement: Each aisle has its look
The title of an aisle SHALL have its own icon on its own colour, and the number of its rows; the icon SHALL be silent to VoiceOver.

#### Scenario: An aisle is told by its icon
- **GIVEN** a list with oignon and éponges
- **WHEN** it is opened
- **THEN** « Fruits et légumes » and « Maison » each have an icon of their own, and VoiceOver reads their titles alone
