# filing-sheet Specification

## Purpose
The one sheet that files an item from anywhere in the iPhone app: its categories, its type and its tags, chosen among those that exist or created there, then written together by one button.

Terms used below: the **draft** is what the sheet shows until its button is pressed; the **field** is « Chercher ou créer »; a **kind** is one of « Catégorie », « Type » and « Tags ». Every scenario runs on the app's real routes, with a real copy and a fake server.

## Requirements

### Requirement: One sheet files an item
The sheet « Ranger » SHALL show three kinds, « Catégorie », « Type » and « Tags », each with its value in the draft, one of them open: « Catégorie », unless the sheet was opened from the type. Under them, the field and the choices of the open kind. It SHALL open for any item of the copy, private ones included, on the item as its last write makes it, even before the copy shows that write. The choices of a type of an item that has a fiche SHALL say « La fiche garde sa mise en forme. » (RG-13, RG-50, RG-58, RG-60, RG-63, RG-102).

#### Scenario: The sheet shows the three values of the item
- **GIVEN** an item in Java & Spring, under Dev, of type Article technique, tagged `java`
- **WHEN** its sheet is opened
- **THEN** « Catégorie » is open with « Java & Spring », beside « Article technique » and `java`, and the button reads « Ranger dans Java & Spring »

#### Scenario: Ranger opened again at once starts from the last filing
- **GIVEN** an item in IA, put in Cuisine with its sheet, whose copy does not show it yet
- **WHEN** the sheet is opened again at once
- **THEN** it opens on Cuisine alone

#### Scenario: An item gone from the copy is said
- **GIVEN** an id the copy does not hold
- **WHEN** the sheet is opened by its address
- **THEN** « Cet élément n'est plus dans ta bibliothèque. » is shown, without a field nor a button that writes

### Requirement: The categories are those of the library, unfolded where the item is
With nothing typed, « Catégorie » SHALL show the tree of the library, in the order of the user, each category with its icon, its number, « Proposée » when it is, and a box, checked when the item is in it. The branches that hold a checked category SHALL be unfolded when the sheet opens, the others folded. The arrow of a category that has subcategories SHALL unfold or fold it, and do nothing else. Under the tree SHALL stand « Une correction n'est jamais défaite par une réanalyse. ». What is unfolded in the sheet MUST NOT change the shelves (RG-50, RG-51, RG-59, RG-61, RG-73, RG-130, RG-131, RG-132).

#### Scenario: The branches of the item are unfolded, the others folded
- **GIVEN** Tech holding Dev, which holds Java & Spring, Maison holding Jardin, and an item in Java & Spring
- **WHEN** the sheet is opened, then the arrow of Maison touched
- **THEN** Java & Spring was visible and checked, Jardin was not; Jardin is then under Maison, and the draft has not changed

#### Scenario: The shelves stay as they were
- **GIVEN** the shelves with every category folded
- **WHEN** Tech is unfolded in the sheet, and the sheet closed
- **THEN** Tech is folded on the shelves

#### Scenario: A proposed category is marked and can be chosen
- **GIVEN** a proposed category Kubernetes in the copy
- **WHEN** it is touched, and « Ranger dans Kubernetes » pressed
- **THEN** it carried « Proposée », « Une correction n'est jamais défaite par une réanalyse. » was visible, the server received it as the category of the item, and it is still proposed

### Requirement: One touch moves an item, the box adds a category
Touching the name of a category SHALL make it the main one of the draft: the former main one leaves, and the others stay. When the item was already in it as another category, the two SHALL be exchanged and none leaves. Touching the main one again SHALL change nothing. The box SHALL add a category after the others, or take it out, as many as wanted; only one beyond the 50 others the server takes SHALL be refused, in words. The main one SHALL carry « Principale ». Once taken out, it SHALL give its place to the first of the others: those the item had, in the order of the tree, then those added since. Without any left, the sheet SHALL say « Sans catégorie, l'élément est dans À trier. » (RG-13, RG-50, RG-60).

#### Scenario: A touch on a name moves the item
- **GIVEN** the sheet of an item in IA, and in Infra as another category
- **WHEN** the name of Cuisine is touched
- **THEN** Cuisine is « Principale », Infra is still checked, IA no longer is, and the button reads « Ranger dans Cuisine »

#### Scenario: A touch on another category of the item exchanges the two
- **GIVEN** the sheet of an item in IA, and in Infra as another category
- **WHEN** the name of Infra is touched
- **THEN** Infra is « Principale », and IA is still checked

#### Scenario: A category that has subcategories is chosen by its name
- **GIVEN** the sheet of an item in Cuisine, and Tech, folded, holding Dev
- **WHEN** the name of Tech is touched
- **THEN** Tech is « Principale » and still folded, and Dev is not checked

#### Scenario: The box adds and takes out
- **GIVEN** the sheet of an item in IA
- **WHEN** the boxes of Infra, then of Dev, then of Infra again, are touched
- **THEN** the draft is in IA, « Principale », and in Dev

#### Scenario: Taking out the main category makes the first of the others the main one
- **GIVEN** the sheet of an item in IA, and in Maison and Dev as other categories, Dev before Maison in the tree
- **WHEN** Cuisine is added by its box, then IA taken out
- **THEN** Dev is « Principale », then come Maison and Cuisine

#### Scenario: An item taken out of everything goes to À trier
- **GIVEN** the sheet of an item in IA only
- **WHEN** the box of IA is touched, then the button pressed
- **THEN** « Sans catégorie, l'élément est dans À trier. » was shown, the button read « Mettre dans À trier », and the server received `{"category_id":null,"secondary_category_ids":[]}`

#### Scenario: One category more than the server takes is refused in words
- **GIVEN** the sheet of an item in IA, and in 50 other categories
- **WHEN** the box of Dev is touched
- **THEN** « 51 catégories au plus » is said, and Dev is not checked

### Requirement: The field finds what exists
What is typed SHALL be compared without case, accents, extra spaces, the kind of apostrophe nor joined letters (« œ » is « oe »). The field SHALL find, at any level and folded or not, each category, type or tag whose name holds what is typed, and each one whose name of four letters at least is held in it. The same name SHALL come first, then those that start with it, then the others in their order. A category found SHALL show where it is. Choosing one SHALL empty the field, close the keyboard, and show it in its place, its branch unfolded. The return key SHALL choose the one that has the very name typed, and nothing when two have it. Another kind opened SHALL empty the field; the open one touched again SHALL change nothing (RG-51, RG-54, RG-58, RG-73).

#### Scenario: A category is found whatever its accents and its depth
- **GIVEN** the sheet of an item, and Ménage under Maison, folded
- **WHEN** « menage » is typed, then the row found touched
- **THEN** « Ménage » was shown with « Maison »; the field is then empty, the keyboard closed, Maison unfolded, and Ménage « Principale »

#### Scenario: A category is found however the iPhone types its name
- **GIVEN** the categories Pâte d'amande, with a straight apostrophe, and Œufs
- **WHEN** « pâte d’amande » is typed with a curved one, then « oeufs »
- **THEN** each is found first, and the return key chooses it

#### Scenario: Two categories of the same name are told apart
- **GIVEN** Outils under Dev, under Tech, and Outils under Maison
- **WHEN** « outils » is typed
- **THEN** both are shown, one with « Tech › Dev », the other with « Maison », and VoiceOver reads the place after the name

#### Scenario: A near name is shown before a creation
- **GIVEN** the category Recette
- **WHEN** « Recettes » is typed
- **THEN** Recette is the first choice, before « Créer « Recettes » »

#### Scenario: The return key chooses only what has this very name
- **GIVEN** the categories Cuisine and Cuisine du monde
- **WHEN** the return key is pressed after « cuisine », then after « jardin »
- **THEN** Cuisine is chosen the first time; the second time the keyboard is closed, « jardin » is still in the field, and nothing was sent

#### Scenario: The return key does not choose between two of the same name
- **GIVEN** the sheet of an item in Cuisine, Outils under Dev, under Tech, and Outils under Maison
- **WHEN** the return key is pressed after « outils »
- **THEN** « outils » is still in the field with both under it, and the button still reads « Ranger dans Cuisine »

### Requirement: A category that does not exist is created where it is wanted
When no category has the name typed, or one has it but elsewhere, the sheet SHALL offer « Créer « … » ». It SHALL then ask « Où la mettre ? »: « Premier niveau », the category the item is in, the one at the top of its branch, the other roots, and « Ailleurs… », which gives every category at any level; the one at the top of the branch of the item SHALL be chosen first, « Premier niveau » for an item without category. When nothing is found, this question SHALL be there at once. A place where the name is taken MUST NOT be offered. The sheet SHALL say « L'IA lira ce nom pour ranger tes éléments. ». Once created, the category SHALL be the main one of the draft as a touch on its name would make it, at the place the order of the user gives it. One of the first level SHALL get a colour of the palette, the first that no root has; one under another SHALL take its colour and its icon. A name of more than 50 characters SHALL be refused before it is sent (RG-12, RG-51, RG-52, RG-54, RG-59, RG-74, RG-130, RG-132).

#### Scenario: A category is created under the one of the item
- **GIVEN** the sheet of an item in Travaux, under Maison, id 5, and no category named Électricité
- **WHEN** « Électricité » is typed, and « Créer « Électricité » » pressed
- **THEN** « Dans Maison » was chosen first, the server received `POST /api/categories` with `{"name":"Électricité","parent_id":5}` and nothing else, Électricité is « Principale », under Maison, Travaux is no longer checked, and the button reads « Ranger dans Électricité »

#### Scenario: A category of the first level gets a colour
- **GIVEN** the sheet of an item, and roots in « Bleu » and « Violet »
- **WHEN** « Astronomie » is typed, « Premier niveau » chosen, and « Créer « Astronomie » » pressed
- **THEN** the server received `{"name":"Astronomie","color":"#088187"}`

#### Scenario: A category is created at any level
- **GIVEN** Java & Spring under Dev, under Tech
- **WHEN** « Tests » is typed, « Ailleurs… » opened, Java & Spring chosen and « Créer « Tests » » pressed
- **THEN** the server received « Tests » with Java & Spring as its parent, and the field had kept « Tests » meanwhile

#### Scenario: A name taken in one place can be created in another
- **GIVEN** Outils under Maison, and Tech, a root
- **WHEN** « outils » is typed, then « Créer « outils » » touched
- **THEN** Outils was shown first, and « Dans Tech » and « Premier niveau » are offered, not « Dans Maison »

#### Scenario: A category created for a private item sends its name only
- **GIVEN** the sheet of a private item titled « Compte rendu »
- **WHEN** « Santé » is created and the button pressed
- **THEN** « L'IA lira ce nom pour ranger tes éléments. » was visible, the creation held the name and the colour alone, and no analysis was asked

#### Scenario: A name too long is refused before it is sent
- **WHEN** 51 characters are typed
- **THEN** « 50 caractères au plus. » is shown, « Créer » is disabled, and nothing was sent

### Requirement: A type is chosen or created
« Type » SHALL list the types, the current one marked, the proposed ones with « Proposé », and under them « Une correction n'est jamais défaite par une réanalyse. »; a touch SHALL give it to the draft. For a name no type has, « Créer « … » » SHALL create it, active at once, saying « Ses fiches seront génériques. L'IA lira ce nom pour le reconnaître. », and give it to the draft. Neither SHALL ask for an analysis. A name of more than 40 characters SHALL be refused before it is sent (RG-52, RG-54, RG-57, RG-60, RG-61, RG-63, RG-73).

#### Scenario: The types are listed with their proposals
- **GIVEN** a copy holding the 7 starting types and a proposed type Guide vidéo
- **WHEN** « Type » is opened
- **THEN** the 8 types are listed, the one of the item marked, Guide vidéo with « Proposé », and « Une correction n'est jamais défaite par une réanalyse. » is visible

#### Scenario: A type is created and given
- **GIVEN** the sheet of an item of type Astuce, and no type named Podcast
- **WHEN** « Podcast » is typed in « Type », « Créer « Podcast » » pressed, then the button
- **THEN** the server received `POST /api/content-types` with `{"name":"Podcast"}`, then one `PATCH /api/items/{id}` with the key it answered and nothing else, and no analysis was asked

### Requirement: Tags are chosen or created, five at most
« Tags » SHALL show the tags of the draft with ✕, the help « 5 tags au plus. Écrits en minuscules, avec des tirets. », and the existing tags with their counts, filtered while typing. A tag typed SHALL be normalised as RG-58 says and shown so in « Créer « … » », which adds it to the draft without the server. A tag that stays invalid, a duplicate or a sixth one SHALL NOT be added (RG-58, RG-60, RG-102).

#### Scenario: A typed tag is normalised
- **GIVEN** « Tags » of an item tagged `java`, and no network
- **WHEN** « Spring Boot » is typed, « Créer « spring-boot » » touched, and the button pressed
- **THEN** `spring-boot` was shown beside `java`, no message spoke of the network, and one write of `["java","spring-boot"]` waits in the queue

#### Scenario: An invalid, duplicate or sixth tag is not added
- **GIVEN** « Tags » of an item with five tags, one of them `java`
- **WHEN** « Java », « c++ » and « rust » are typed in turn
- **THEN** none can be added, and the draft keeps its five tags

#### Scenario: Existing tags are filtered while typing
- **GIVEN** the tags `kubernetes` (3 items), `kotlin` (1) and `java` (2) in the copy
- **WHEN** `k` is typed in « Tags »
- **THEN** `kubernetes` is listed with 3 and `kotlin` with 1, not `java`

### Requirement: Creating needs the server, and the sheet says it
Without network, the sheet SHALL say where a category or a type is created « Pas de réseau : tu peux ranger dans ce qui existe. Créer demande le serveur. », and everything else in it SHALL work. A creation without an answer within 15 seconds SHALL show « Pas de réseau » and MUST NOT be kept to be sent later. Whatever its failure, the sheet SHALL keep the draft and what is typed. Once a creation was tried, the sheet MUST NOT choose another place for that name: when it is taken there since, « Créer » SHALL stay disabled until a place is touched, and the category that arrived SHALL be shown among what is found, without being chosen. A name the server says taken SHALL be said under the field. While a creation waits, « Envoi au serveur… » SHALL be shown, nothing else SHALL be created nor written, and « Annuler » SHALL close the sheet (RG-54, RG-74, RG-97, RG-102).

#### Scenario: Without network an item is filed, and a creation says why not
- **GIVEN** the sheet of an item in IA, and a server that does not answer
- **WHEN** « Jardinage » is typed and « Créer « Jardinage » » pressed, then the field emptied, Cuisine touched and the button pressed
- **THEN** the sentence was visible, « Pas de réseau » was said and « Jardinage » kept in the field; the item then shows Cuisine, one write waits in the queue, and no creation is ever sent again

#### Scenario: A name taken meanwhile is said, then found
- **GIVEN** the sheet of an item, and Jardinage created from elsewhere, which the copy lacks
- **WHEN** « Créer « Jardinage » » is pressed, the server answers `409` `urn:hippo:problem:name-taken`, and the copy is synced
- **THEN** « « Jardinage » existe déjà à la racine. » was shown under the field, and Jardinage is then the first choice

#### Scenario: A creation whose answer is lost is not made again elsewhere
- **GIVEN** the sheet of an item in Travaux, under Maison, where « Tests » was created in Java & Spring, and an answer that never came
- **WHEN** a sync brings Tests under Java & Spring, then « Créer « Tests » » is touched
- **THEN** Tests was shown first, not chosen; no place is chosen and « Créer » is disabled until one is touched, and the server received one creation

#### Scenario: Nothing is written while a creation waits
- **GIVEN** the sheet of an item, and a creation the server has not answered
- **WHEN** « Créer » and the button are pressed again, then « Annuler »
- **THEN** the server received one creation, nothing of the item was written, and the sheet is closed

### Requirement: One button writes what changed, and nothing before
Nothing of the item SHALL be written before the button at the bottom is pressed. It SHALL read « Ranger dans <main category> », or « Mettre dans À trier », or « Garder dans À trier » when the item was already there. It SHALL write each kind that changed, alone, with or without network, then close the sheet; without a change, it SHALL close it and write nothing. « Annuler » and pulling the sheet down SHALL write nothing of the item. While the button writes, nothing SHALL be chosen, and once it lasts the choices and the button SHALL be shown inactive. When the iPhone could not keep a write, « Enregistrement impossible » SHALL be said and the sheet SHALL stay open with its draft; the button again SHALL write only what was not kept (RG-60, RG-63, RG-102).

#### Scenario: Only what changed is written
- **GIVEN** the sheet of an item in Dev, of type Astuce, and a server that accepts writes
- **WHEN** Cuisine is touched, Tuto given, and the button pressed
- **THEN** the server had received nothing before, then two `PATCH /api/items/{id}`, `{"category_id":<Cuisine>,"secondary_category_ids":[]}` and `{"content_type":"tutorial"}`

#### Scenario: Annuler and an unchanged draft write nothing
- **GIVEN** the sheet of an item
- **WHEN** Cuisine is touched and « Annuler » pressed, then the sheet opened again and its button pressed without a change
- **THEN** no write was sent nor queued, and no message is shown

#### Scenario: What could not be kept leaves the sheet open with its draft
- **GIVEN** the sheet of an item in Dev, Cuisine touched and Tuto given, and an iPhone that cannot keep the categories
- **WHEN** the button is pressed, then again once it can
- **THEN** « Enregistrement impossible » was said and the sheet still showed Cuisine and « Tuto »; it is then closed, and the server received the type once and the categories once

#### Scenario: Nothing is chosen while the button writes
- **GIVEN** the sheet of an item in Dev, Cuisine touched, and a copy that is slow to show a write
- **WHEN** the button is pressed, then another category, a type and a tag are touched before the sheet closes
- **THEN** the draft does not change, and the server receives the filing in Cuisine alone

### Requirement: A creation is not undone when the filing is not made
What was created in the sheet SHALL stay, whatever happens to the item. When it is not in what the item is given, a message SHALL say it once the sheet is closed: « « Électricité » existe maintenant, sans élément. ». It can be deleted from the shelves as any other empty one. A write of the item the iPhone could not keep MUST NOT create it a second time (RG-57, RG-72, RG-74).

#### Scenario: A category created then left stays and is said
- **GIVEN** the sheet of an item in IA, where Électricité was created
- **WHEN** « Annuler » is pressed
- **THEN** the item is in IA, « « Électricité » existe maintenant, sans élément. » is said, without « Annuler », and the shelves show Électricité once synced

#### Scenario: A filing not kept after a creation does not create again
- **GIVEN** the sheet of an item where Électricité was created, and an iPhone that cannot keep a write
- **WHEN** the button is pressed, then again once it can
- **THEN** the server received one creation, and one filing in Électricité

#### Scenario: The network lost after a creation leaves the filing waiting
- **GIVEN** the sheet of an item where Électricité was created, and a server that then no longer answers
- **WHEN** the button is pressed, and the server answers again
- **THEN** « Rangé dans Électricité. » was said, and the server received the filing once

### Requirement: The draft follows what leaves the copy
The sheet SHALL follow the item until something is changed in it; a sync then MUST NOT reset the draft. A category that leaves the copy SHALL leave the draft alone: the one it was merged into takes its place when the item was in it, else the main one gives its place to the first of the others. A draft left without any by this SHALL go back to the categories of the item; one the user emptied SHALL stay in À trier. A category just created MUST NOT leave the draft because the copy does not hold it yet (RG-50, RG-60, RG-74).

#### Scenario: A category of the draft deleted meanwhile leaves the others
- **GIVEN** the sheet of an item in IA, where Cuisine was touched, and Infra and Dev added
- **WHEN** a sync takes Cuisine out of the copy, and the button is pressed
- **THEN** the button read « Ranger dans Infra », and the server received `{"category_id":<Infra>,"secondary_category_ids":[<Dev>]}`

#### Scenario: A draft left without any category goes back to those of the item
- **GIVEN** the sheet of an item in IA, where Cuisine was touched
- **WHEN** a sync takes Cuisine out of the copy, and the button is pressed
- **THEN** the button read « Ranger dans IA », and nothing was sent

#### Scenario: A category merged meanwhile gives its place in the draft
- **GIVEN** the sheet of an item in IA, where Cuisine was added by its box
- **WHEN** a sync brings IA merged into Infra, and the button is pressed
- **THEN** the server received `{"category_id":<Infra>,"secondary_category_ids":[<Cuisine>]}`

#### Scenario: A category just created stays in the draft until the copy holds it
- **GIVEN** the sheet of an item where Électricité was just created
- **WHEN** the copy is read again without it, then a sync brings it
- **THEN** Électricité is « Principale » and shown once, all along

### Requirement: A filing is said and can be undone
Once the sheet is closed after a write, a message SHALL say what the item is now: « Rangé dans <main category>. » or « Dans À trier. » when its categories changed, then « Type : <type>. », then « Tags modifiés. », each only when it did, with « Annuler », which SHALL write back what each was when the sheet was opened. A first type given to an item cannot be taken back: it is said without « Annuler », or stays and is said to when « Annuler » brings back the rest. When one of the categories to bring back no longer exists, nothing SHALL be written for them and a message SHALL say it.

What was written SHALL be said whatever closed the sheet. When the iPhone kept a part only, « Annuler » in the sheet and pulling it down give up the rest, and the part kept SHALL be said. A sheet pulled down while its button writes does not stop it: the filing SHALL be made, then said.

The message says what the iPhone kept, before the server answers. When the server then refuses, the item SHALL be as it was, the refusal SHALL be said apart as RG-102 says, and the message SHALL stay until its time is over, as those of the other gestures on an item do (« Lu. », « Épinglé. ») (RG-60, RG-74, RG-102).

#### Scenario: Annuler brings back the categories, the type and the tags
- **GIVEN** an item in IA, and in Infra as another category, of type Astuce, tagged `java`, given Cuisine, Tuto and `rust`
- **WHEN** « Annuler » is pressed in « Rangé dans Cuisine. Type : Tuto. Tags modifiés. »
- **THEN** the item is in IA and in Infra, « Astuce », tagged `java`

#### Scenario: A first type is said without Annuler
- **GIVEN** an item without type given the type Note
- **WHEN** « Type : Note. » is shown
- **THEN** it has no « Annuler »

#### Scenario: Annuler brings back the categories and leaves a first type
- **GIVEN** an item in Dev, without type, given Cuisine and the type Note
- **WHEN** « Annuler » is pressed
- **THEN** the item is in Dev, « Le type reste : Note. » is said, and no write of the type was sent

#### Scenario: A category deleted meanwhile is not brought back
- **GIVEN** an item moved from IA to Cuisine, then IA deleted from elsewhere and the copy synced
- **WHEN** « Annuler » is pressed
- **THEN** « Une de ces catégories n'existe plus. L'élément reste où il est. » is said, nothing is sent, and the item is in Cuisine

#### Scenario: What was kept before the rest is given up is said
- **GIVEN** the sheet of an item in Dev, of type Astuce, given Cuisine and Tuto, and an iPhone that could keep the type only
- **WHEN** « Annuler » is pressed in the sheet
- **THEN** « Type : Tuto. » is said, and « Annuler » in it gives Astuce back

#### Scenario: A sheet pulled down while it writes files the item
- **GIVEN** the sheet of an item in IA, Cuisine touched, and a copy that is slow to show a write
- **WHEN** the button is pressed, and the sheet pulled down before it closes
- **THEN** the item is in Cuisine, and « Rangé dans Cuisine. » is said, with « Annuler »

#### Scenario: A filing the server refuses leaves the item as it was, its message shown
- **GIVEN** an item in IA, and a server that answers `400` `urn:hippo:problem:unknown-category`
- **WHEN** Dev is touched and the button pressed
- **THEN** « Une modification n'a pas pu être appliquée » is said once, the fiche shows IA, and « Rangé dans Dev. » is still there

#### Scenario: A message stands above what floats over a fiche
- **GIVEN** a fiche with its button « Sommaire » at the bottom
- **WHEN** its item is filed, then the user goes back to the list
- **THEN** the message stands above the button as soon as it is shown, and above the tabs alone once on the list

### Requirement: The sheet is usable with the keyboard, large texts, VoiceOver and reduced motion
The three kinds and the field SHALL stay above the list while it scrolls, and the end of the list SHALL be reachable above the keyboard and above the button. At the accessibility text sizes, all of it SHALL scroll, nothing being cut, and the button SHALL be in the bar of the sheet, as « Ranger ». Each target SHALL be 44 points at least. VoiceOver SHALL read a category as one element, with its place, its number, whether it is checked and « catégorie principale », and offer « Ajouter » or « Retirer », « En principale » and « Déplier » or « Replier » as its actions, those that apply only; the new main category, a tag added or taken out and what was just created SHALL be announced. With reduced motion, nothing in the sheet SHALL move (RG-50, ADR-0051).

#### Scenario: Nothing is hidden by the keyboard nor by the button
- **GIVEN** the sheet of an item, and thirty categories
- **WHEN** the field takes the keyboard, then loses it
- **THEN** the room under the list is the height of the keyboard, then the one of the button, and the kinds and the field are outside what scrolls

#### Scenario: At the largest text sizes everything scrolls
- **GIVEN** the largest accessibility text size
- **WHEN** the sheet is opened and « Cuisine » touched
- **THEN** the kinds are one under the other in what scrolls, no name is limited to one line, and « Ranger » in the bar of the sheet files the item

#### Scenario: VoiceOver has every gesture on one element
- **GIVEN** the sheet of an item in Dev, under Tech, and in Cuisine as another category
- **WHEN** the rows are read, then « En principale » is used on Cuisine
- **THEN** Tech is read not checked, unfolded, with « Ajouter » and « Replier »; Cuisine checked, with « Retirer » and « En principale »; Dev « catégorie principale »; then « Cuisine, catégorie principale » is announced

#### Scenario: With reduced motion the sheet does not move
- **GIVEN** iOS set to reduce motion
- **WHEN** a branch is unfolded, a kind opened and a category created
- **THEN** each is at its place at once
