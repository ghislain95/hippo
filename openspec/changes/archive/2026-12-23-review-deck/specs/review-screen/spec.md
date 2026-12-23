## MODIFIED Requirements

### Requirement: The review screen reads the review from the server, once per opening
Pressing the « Revue de la nuit » block SHALL open the review screen in the Aujourd'hui tab, titled « Revue de la nuit », which SHALL send one `GET /api/review` with the build-time token and request one sync. The review shown MUST NOT be read again while the screen stays open, whatever gesture is made and whichever of the cards or the list is shown; a new opening reads it again (RG-70, RG-71, ADR-0018).

#### Scenario: Pressing the block opens the review and reads it
- **GIVEN** a copy with an item analysed since the last review, and a server that answers the review with that item
- **WHEN** the « Revue de la nuit » block is pressed
- **THEN** the review screen is shown in the Aujourd'hui tab with « Revue de la nuit », the server received one `GET /api/review` with the bearer token, and one sync was requested

#### Scenario: A gesture does not read the review again
- **GIVEN** the review screen showing the proposed category Kubernetes
- **WHEN** « Accepter » is pressed on it, the server answers `200`, and the sync after it is applied
- **THEN** the server received one `GET /api/review` in all

#### Scenario: Coming back from an item keeps the review as shown
- **GIVEN** the proposed category Kubernetes accepted in the review, and the list of the review shown
- **WHEN** an item is opened, then the user goes back
- **THEN** the list shows the same items, « ✓ Acceptée » on Kubernetes, and the server received one `GET /api/review` in all

#### Scenario: Opening the review again reads it again
- **GIVEN** the review screen opened, then left by going back to Aujourd'hui
- **WHEN** the block is pressed again
- **THEN** the server received a second `GET /api/review`

### Requirement: The items are listed latest analysis first, with their category, type and tags from the copy
The list of the review SHALL show, in a section « Rangés cette nuit », every item of the review in the order answered, each with its category path, « Aussi dans » and the names of its other categories when there are some, title, site and type name, and tags, and the badge « Proposée » on a proposed category or « Proposé » on a proposed type. In the list as on the cards, the names and the classification SHALL be those the copy holds for the item, following each sync; an item the copy does not hold yet is shown as the review answered it, with the names the copy holds (RG-50, RG-70, RG-73, RG-148, ADR-0035).

#### Scenario: Items are listed in the order of the review with their names
- **GIVEN** a copy holding the items Helm (in Kubernetes under Infra & DevOps, type Tuto, tags `kubernetes` and `helm`, site helm.sh) and Tarte tatin (in Cuisine, type Recette), and a review answering Helm then Tarte tatin
- **WHEN** the list of the review is shown
- **THEN** « Rangés cette nuit » lists Helm then Tarte tatin, Helm with « Infra & DevOps › Kubernetes », « helm.sh · Tuto », `kubernetes` and `helm`

#### Scenario: A proposed category or type carries its badge
- **GIVEN** a copy holding Helm in the proposed category Kubernetes, and a prompt guide of the proposed type Guide vidéo, both in the review
- **WHEN** each card is shown, then the list
- **THEN** in both, Helm shows « Proposée » and the prompt guide shows « Proposé »

#### Scenario: The cards follow the copy after a gesture
- **GIVEN** the list of the review showing Helm in the proposed category Kubernetes, with « Proposée »
- **WHEN** « Accepter » is pressed on Kubernetes, the server answers `200`, and the next sync answers Kubernetes active
- **THEN** neither the row of Helm nor its card shows « Proposée » any more

#### Scenario: An item not in the copy yet is listed as the review answered it
- **GIVEN** a copy holding the category Cuisine and not the item Tarte tatin, and a review answering Tarte tatin in Cuisine
- **WHEN** its card is shown, then the list
- **THEN** both show Tarte tatin with « Cuisine », and the card gives no number of sections

#### Scenario: A private item with a result is listed
- **GIVEN** a review answering an item checked Privé after its analysis
- **WHEN** its card is shown, then the list
- **THEN** both show the item with the « Privé » sign

#### Scenario: Touching an item opens it in the Aujourd'hui tab
- **GIVEN** the list of the review showing Helm
- **WHEN** Helm's row is pressed
- **THEN** Helm is shown in the Aujourd'hui tab, and going back shows the list

#### Scenario: The other categories of an item are named in the review
- **GIVEN** a copy holding Helm in Kubernetes, and in Dev as another category, and a review answering Helm
- **WHEN** its card is shown, then the list
- **THEN** both show « Infra & DevOps › Kubernetes » and « Aussi dans Dev »

### Requirement: Terminer completes the review with the date it was answered
« Terminer » SHALL be offered in the header whenever a review is shown, and, as « Terminer la revue », on the last page of the cards and below the items of the list, without confirmation. It SHALL complete the whole review, the cards not seen included: it SHALL send `POST /api/review/done` with the `reviewed_until` of the review shown, exactly as answered, never the phone's clock nor a value read from the copy; once answered `200`, the app SHALL request a sync and go back to Aujourd'hui. Untreated proposals are left as they are (RG-71, RG-73, RG-148).

#### Scenario: Terminer sends the date the review answered
- **GIVEN** a review answering two items with `reviewed_until` `2026-12-07T02:01:00.1Z`, the first card shown, and the phone's clock at 09:41
- **WHEN** « Terminer » in the header is pressed and the server answers `200`
- **THEN** the server received `POST /api/review/done` with the body `{"reviewed_until":"2026-12-07T02:01:00.1Z"}`, no confirmation was asked, one sync was requested, and Aujourd'hui is shown

#### Scenario: Terminer la revue below the items does the same
- **GIVEN** the list of a review with `reviewed_until` `2026-12-07T02:01:00.1Z`
- **WHEN** « Terminer la revue » below the items is pressed and the server answers `200`
- **THEN** the server received the same body and Aujourd'hui is shown

#### Scenario: Terminer la revue on the last page does the same
- **GIVEN** a review with `reviewed_until` `2026-12-07T02:01:00.1Z`, every card passed
- **WHEN** « Terminer la revue » is pressed on the last page and the server answers `200`
- **THEN** the server received one completion, with the same body, and Aujourd'hui is shown

#### Scenario: Terminer leaves untreated proposals untouched
- **GIVEN** a review answering the proposed category Kubernetes, left untreated
- **WHEN** « Terminer » is pressed and the server answers `200`
- **THEN** the server received the completion only, and no write on Kubernetes

#### Scenario: The block disappears once the sync brings the new review date
- **GIVEN** a copy whose review date is before an item's analysis, and the review screen opened from the block
- **WHEN** « Terminer » is pressed, the server answers `200`, and the sync after it answers one empty page with the new `last_review_at`
- **THEN** Aujourd'hui is shown without the « Revue de la nuit » block

#### Scenario: An item analysed during the review keeps the block
- **GIVEN** a review read with `reviewed_until` 02:01, then an item analysed at 09:00 received by a sync
- **WHEN** « Terminer » is pressed and the sync after it brings `last_review_at` 02:01
- **THEN** Aujourd'hui shows the « Revue de la nuit » block with « 1 élément rangé »

#### Scenario: A review without any date goes back without sending
- **GIVEN** a review answering no item, a proposed type, and `reviewed_until` null
- **WHEN** « Terminer » is pressed
- **THEN** nothing is sent, one sync was requested, and Aujourd'hui is shown

### Requirement: An empty review says there is nothing new and can still be completed
A review with no item and no proposal SHALL show « Rien de neuf » and « Aucun élément rangé depuis ta dernière revue. », or « Aucun élément rangé pour l'instant. » when the review date is null, with « Terminer » in the header, and neither card nor « Tout voir ». A review with proposals and no item SHALL show the proposals, then, on the last page as in place of the items of the list, « Aucun élément rangé depuis ta dernière revue. », or « Aucun élément rangé pour l'instant. » when the review date is null (RG-70, RG-73).

#### Scenario: Nothing new is said and Terminer stays
- **GIVEN** a review answering no item and no proposal, with `last_review_at` and `reviewed_until` set
- **WHEN** the review screen is shown
- **THEN** « Rien de neuf » and « Aucun élément rangé depuis ta dernière revue. » are visible, « Tout voir » is absent, and « Terminer » is offered in the header

#### Scenario: Proposals without item are shown alone
- **GIVEN** a review answering the proposed category Kubernetes and no item
- **WHEN** its card is passed, then the list is shown
- **THEN** the last page says « Aucun élément rangé depuis ta dernière revue. », the list shows Kubernetes in « Propositions » followed by the same sentence, and « Rien de neuf » is absent

#### Scenario: Proposals without item at a first review are shown alone
- **GIVEN** a review answering the proposed category Kubernetes, no item, and `last_review_at` null
- **WHEN** its card is passed, then the list is shown
- **THEN** the last page and the list say « Aucun élément rangé pour l'instant. », and « Aucun élément rangé depuis ta dernière revue. » is absent

## REMOVED Requirements

### Requirement: The proposals come first, each with its reason and three gestures
**Reason**: the review opens on cards (RG-148), and « fiche générique » was false for an item given a proposed type by hand, which keeps its fiche (RG-60, leftover of `content-type-create`).
**Migration**: replaced by « The proposals come first, each with its reason, its count and three gestures », which keeps its other scenarios; « A proposed type is shown with its count and generic fiche » becomes « A proposed type is shown with its count alone ».

## ADDED Requirements

### Requirement: The proposals come first, each with its reason, its count and three gestures
The review SHALL show every proposed category then every proposed content type it answered, in its order, before the items, one card each, and in a section « Propositions » in the list: « Catégorie proposée » or « Type proposé », the name, a line with the path of the category it is under and its count (« Sous Infra & DevOps · 3 éléments »), or the count alone for a root category and for a type (« 4 éléments »), the AI's reason in quotes when it has one, and the buttons « Accepter », « Renommer », « Fusionner » (RG-70, RG-72, RG-73, RG-148).

#### Scenario: A proposed subcategory is shown with its root, count and reason
- **GIVEN** a copy holding the root Infra & DevOps, and a review answering the proposed subcategory Kubernetes under it, with `item_count` 3 and the reason « Plusieurs éléments portent sur l'orchestration de conteneurs. »
- **WHEN** its card is shown, then the list
- **THEN** in both, « Catégorie proposée », « Kubernetes », « Sous Infra & DevOps · 3 éléments », « « Plusieurs éléments portent sur l'orchestration de conteneurs. » » and the three buttons « Accepter », « Renommer », « Fusionner » are visible, the list naming the section « Propositions »

#### Scenario: A proposed type is shown with its count alone
- **GIVEN** a review answering the proposed type `video_guide` named Guide vidéo with `item_count` 4 and the reason « Vidéos pas à pas, différentes d'un tuto écrit. »
- **WHEN** its card is shown, then the list
- **THEN** in both, « Type proposé », « Guide vidéo », « 4 éléments » and « « Vidéos pas à pas, différentes d'un tuto écrit. » » are visible, with the three buttons, and « fiche générique » nowhere

#### Scenario: A proposed root category and a proposal without reason
- **GIVEN** a review answering the proposed root category Jardin with `item_count` 1 and no reason
- **WHEN** the review screen is shown
- **THEN** « Jardin » and « 1 élément » are visible, and no reason line is shown for it

#### Scenario: Categories come before types, in the order answered
- **GIVEN** a review answering the proposed categories Kubernetes then Jardin, the proposed type Guide vidéo, and an item
- **WHEN** the cards are passed one by one, then the list is shown
- **THEN** the cards were Kubernetes, Jardin, Guide vidéo, then the item, and the list shows the proposals in the same order before the section « Rangés cette nuit »

#### Scenario: Without any proposal there is no Propositions section
- **GIVEN** a review answering two items and no proposal
- **WHEN** the review screen is shown, then the list
- **THEN** the first card is an item, « Propositions » is absent and the list shows the two items

#### Scenario: A proposed category under a subcategory shows the path above it
- **GIVEN** a copy holding Tech and its subcategory Infra & DevOps, and a review answering the proposed category Kubernetes under Infra & DevOps, with `item_count` 3
- **WHEN** the review screen is shown
- **THEN** « Sous Tech › Infra & DevOps · 3 éléments » is visible

### Requirement: The review opens card by card, what asks for a look first
A review that holds something SHALL open on one card, under the count and the date of the last review: the proposals first, then every item of the review, first those that ask for a look (À trier, a proposed category or type, « Contenu partiel », a failed or waiting analysis), then the others, each group in the order answered. The place of the card SHALL be said (« 3 sur 12 ») between « Précédente » and « Tout voir ». The order MUST NOT change while the screen stays open (RG-70, RG-71, RG-148).

#### Scenario: The first card is shown alone with its place
- **GIVEN** a review answering the proposed category Kubernetes and three items
- **WHEN** the review screen is shown
- **THEN** the card of Kubernetes is shown with « 1 sur 4 », « Précédente » is disabled, and no item is read by VoiceOver yet

#### Scenario: What asks for a look comes before the rest
- **GIVEN** a review answering, in this order, Helm in Dev, a note in À trier, Tarte tatin in Cuisine, an item in a proposed category, one whose content is partial and one whose last analysis failed
- **WHEN** the cards are passed one by one
- **THEN** they are the note, the item in a proposed category, the partial one, the failed one, then Helm, then Tarte tatin

#### Scenario: No item of the review is left out of the cards
- **GIVEN** a review answering two proposals and sixty items
- **WHEN** the cards are passed one by one
- **THEN** each proposal and each item was shown once, and the last place was « 62 sur 62 »

#### Scenario: A correction does not move the cards
- **GIVEN** the card of an item in À trier, « 1 sur 3 »
- **WHEN** it is given the category Cuisine from its card
- **THEN** the same card is still shown, « 1 sur 3 », with « Cuisine »

#### Scenario: A review of a single item has one card then the last page
- **GIVEN** a review answering one item
- **WHEN** the review screen is shown, then « Bien rangé » pressed
- **THEN** « 1 sur 1 » was shown, then the last page

### Requirement: The card of an item shows its filing, the essential of its fiche and its number of sections
A card SHALL show where the item is filed (category path, « Aussi dans », badges, « Privé »), its title, its site and type, its tags, the essential of its fiche, and « Lire la fiche entière » followed by the number of sections the fiche has besides the essential (« 5 sections », « 1 section »); no number is given when there is none or when it cannot be known. The essential SHALL be the field the fiche puts first (for a recipe, its servings and the numbers of ingredients and steps). Cut on the card at the standard text sizes, it SHALL be read whole by VoiceOver; so SHALL « Aussi dans », two lines at most there and whole at the accessibility sizes. The number MUST be the one of the sections the opened fiche shows (RG-50, RG-70, RG-73, RG-148).

#### Scenario: A card shows the filing and the essential of the fiche
- **GIVEN** a copy holding Helm in Kubernetes under Infra & DevOps, type Tuto, site helm.sh, tags `kubernetes` and `helm`, with the tutorial example fiche
- **WHEN** its card is shown
- **THEN** « Infra & DevOps › Kubernetes », the title, « helm.sh · Tuto », the two tags and the goal of the tutorial are visible

#### Scenario: The number of sections is the one of the opened fiche
- **GIVEN** the example fiche of each content type
- **WHEN** its card is shown, then its fiche opened
- **THEN** the number said on the card is the number of titles of sections the fiche shows besides the essential

#### Scenario: A fiche with one section says it in the singular
- **GIVEN** an item whose fiche has one section besides its essential
- **WHEN** its card is shown
- **THEN** « Lire la fiche entière · 1 section » is visible

#### Scenario: The essential of a recipe is its size
- **GIVEN** an item with a recipe for 4, of 12 ingredients and 8 steps
- **WHEN** its card is shown
- **THEN** « 4 personnes · 12 ingrédients · 8 étapes » is visible

#### Scenario: A fiche of an unknown format has a card without number
- **GIVEN** an item whose fiche is of a format the app does not know
- **WHEN** its card is shown
- **THEN** « Lire la fiche entière » is visible without a number, with the title and the filing

#### Scenario: A partial content is said on the card
- **GIVEN** an item whose content is partial
- **WHEN** its card is shown
- **THEN** « Contenu partiel » is visible

#### Scenario: A long essential is cut on the card and read whole by VoiceOver
- **GIVEN** an item whose essential is 900 characters long
- **WHEN** its card is shown at a standard text size
- **THEN** it is cut after 6 lines, and the label of the card holds it whole

### Requirement: Touching a card opens the whole fiche and comes back to the same card
Touching the card of an item SHALL open its fiche, whole, in the Aujourd'hui tab, and going back SHALL show the same card at the same place, without reading the review again. A card alone, not touched, MUST NOT change the reading status of its item (RG-70, RG-75, RG-148).

#### Scenario: Going back from the fiche shows the same card
- **GIVEN** a review of four items on its card « 3 sur 4 »
- **WHEN** the card is touched, then the user goes back
- **THEN** its fiche was shown in the Aujourd'hui tab, the same card is shown with « 3 sur 4 », and the server received one `GET /api/review` in all

#### Scenario: The next touch opens the fiche of the next card
- **GIVEN** a review showing Helm, then Tarte tatin
- **WHEN** Helm is opened, left with « Bien rangé », and the card shown is touched
- **THEN** the fiche of Tarte tatin is shown

### Requirement: Bien rangé goes to the next card and records nothing
Under the card of an item, « Bien rangé » SHALL pass it and show the next one, and « Corriger » SHALL open its sheet « Corriger » above the review; once closed, the same card SHALL be shown, with the item as the copy holds it. Under the card of a proposal, « Plus tard », then « Suivante » once it is treated, SHALL pass it; a treated proposal stays in place and MUST NOT pass by itself. Passing a card MUST NOT send nor queue anything: only « Terminer » records the review (RG-60, RG-71, RG-73, RG-102, RG-148).

#### Scenario: Bien rangé shows the next card and sends nothing
- **GIVEN** a review showing Helm, then Tarte tatin
- **WHEN** « Bien rangé » is pressed
- **THEN** Tarte tatin is shown with « 2 sur 2 », the server received nothing but the review and its sync, and nothing waits in the queue

#### Scenario: Corriger keeps the card with its new filing
- **GIVEN** the card of Helm in Kubernetes, and a server that accepts writes
- **WHEN** « Corriger » is pressed, Kubernetes unchecked, Cuisine checked, and « OK » pressed
- **THEN** the card of Helm is still shown, with « Cuisine », at the same place

#### Scenario: Corriger works without network
- **GIVEN** the card of Helm, and a server that no longer answers
- **WHEN** its type is changed to Article technique from « Corriger », and « Bien rangé » pressed
- **THEN** the card showed « Article technique », the next card is shown, and the queue holds one pending write

#### Scenario: Plus tard leaves the proposal untreated
- **GIVEN** the card of the proposed category Kubernetes, then an item
- **WHEN** « Plus tard » is pressed
- **THEN** the item is shown, and nothing was sent on Kubernetes

#### Scenario: A treated proposal stays until Suivante
- **GIVEN** the card of the proposed category Kubernetes, then an item
- **WHEN** « Accepter » is pressed and the server answers `200`, then « Suivante » is pressed
- **THEN** the card showed « ✓ Acceptée » with « Suivante » in place of « Plus tard », then the item is shown

#### Scenario: A quick second press passes a second card
- **GIVEN** a review of four items on its first card
- **WHEN** « Bien rangé » is pressed twice, the second time while the first card is still leaving
- **THEN** the third card is shown, « 3 sur 4 »

### Requirement: The card before comes back
« Précédente » SHALL bring back the card before, item or proposal, as it is now; it is disabled on the first one. A card that came back is no longer passed (RG-71, RG-148).

#### Scenario: Précédente undoes a card passed by mistake
- **GIVEN** a review showing Helm, then Tarte tatin, and Helm just passed
- **WHEN** « Précédente » is pressed
- **THEN** Helm is shown with « 1 sur 2 », and nothing was sent

#### Scenario: A treated proposal comes back treated
- **GIVEN** the proposed category Kubernetes accepted, then passed
- **WHEN** « Précédente » is pressed
- **THEN** its card shows « ✓ Acceptée » without the three buttons

### Requirement: A card follows the finger and a gesture never writes
A finger that moves sideways SHALL move the card with it. Let go past a third of the width of the screen, or thrown outwards, the card of an item SHALL do what « Bien rangé » does to the right and what « Corriger » does to the left, the card then coming back; the word of the side SHALL show during the gesture, and the next card SHALL come to its place as the card goes to the right, and back with it. Let go before, or thrown back towards its place, it SHALL come back and do nothing. The card of a proposal SHALL be passed to the right and MUST NOT move to the left. A gesture MUST NOT write, delete, complete nor close anything, and MUST NOT take the vertical scroll nor the back gesture of the left edge (RG-71, RG-73, RG-148, ADR-0051).

#### Scenario: A card taken to the right is passed
- **GIVEN** a review showing Helm, then Tarte tatin
- **WHEN** the card is taken past a third of the width to the right and let go
- **THEN** « Bien rangé » was shown on it, Tarte tatin is shown, and nothing was sent

#### Scenario: A card taken to the left opens Corriger and comes back
- **GIVEN** the card of Helm
- **WHEN** it is taken past a third of the width to the left and let go, then the sheet is closed with « Annuler »
- **THEN** the sheet « Corriger » of Helm was shown, the card of Helm is shown again, at the same place, and nothing was sent

#### Scenario: A card let go too early comes back
- **GIVEN** the card of Helm
- **WHEN** it is taken to a quarter of the width, on each side, and let go without speed
- **THEN** Helm is still shown and no sheet was opened

#### Scenario: A card thrown goes without the distance
- **GIVEN** a review showing Helm, then Tarte tatin
- **WHEN** the card is let go to the right at 900 points a second after 60 points
- **THEN** Tarte tatin is shown

#### Scenario: A card brought back before the finger lets go does nothing
- **GIVEN** the card of Helm taken past a third of the width to the right
- **WHEN** it is brought back near its place, then let go
- **THEN** Helm is still shown

#### Scenario: The next card rises with the finger
- **GIVEN** a review showing Helm, then Tarte tatin behind it, smaller and lower
- **WHEN** the card of Helm is taken to the right up to a third of the width, then brought back and let go
- **THEN** the card of Tarte tatin was at its full size and place at the third, and is behind again, smaller and lower

#### Scenario: A proposal does not go to the left
- **GIVEN** the card of the proposed category Kubernetes
- **WHEN** it is taken to the left past a third of the width and let go, then to the right
- **THEN** it did not move to the left, then the next card is shown, and nothing was sent on Kubernetes

#### Scenario: The left edge stays to the back gesture of iOS
- **WHEN** the review screen is shown
- **THEN** its back gesture is the one of the left edge only, not of the whole screen

### Requirement: The last page says what is left and completes the review
After the last card, a page SHALL say « Tout est vu », how many proposals are left untreated (« 2 propositions non traitées reviendront à la prochaine revue. »), nothing when there is none, and « Tout est juste par défaut : corrige seulement ce qui est faux. », with « Terminer la revue », « Précédente » and « Tout voir ». Reached by a card, for the first time since the review was opened, it SHALL enter in a cascade with a single vibration of success; passing a card SHALL give no other vibration than the one of the threshold under the finger. Reaching it MUST NOT complete the review by itself (RG-71, RG-73, RG-148).

#### Scenario: Reaching the last page completes nothing
- **GIVEN** a review of two items
- **WHEN** both cards are passed
- **THEN** « Tout est vu » and « Terminer la revue » are visible, and the server received no completion

#### Scenario: The last page enters once a review, with one vibration
- **GIVEN** a review of two items
- **WHEN** both cards are passed by their button, then « Précédente », « Bien rangé », « Tout voir » and « En cartes » pressed
- **THEN** the iPhone vibrated once in all, when the last page was first shown

#### Scenario: A review opened again on its last page does not vibrate
- **GIVEN** a review whose cards were all passed, then left
- **WHEN** it is opened again
- **THEN** « Tout est vu » is shown without any vibration

#### Scenario: The proposals left are counted
- **GIVEN** a review answering three proposals, one accepted and two passed with « Plus tard »
- **WHEN** the last page is shown, then one of the two accepted in the list and the last page shown again
- **THEN** « 2 propositions non traitées reviendront à la prochaine revue. » was visible, then « 1 proposition non traitée reviendra à la prochaine revue. »

#### Scenario: The last card comes back from the last page
- **GIVEN** the last page of a review of two items
- **WHEN** « Précédente » is pressed
- **THEN** the second card is shown, « 2 sur 2 »

### Requirement: A review left before Terminer loses nothing and starts again where it was
Going back from the review SHALL send nothing. The iPhone SHALL keep, in its copy, which cards were passed since the last review completed (`last_review_at`, a first review included), an item with the date of the analysis its card showed; a card SHALL be passed at once on the screen, whatever the copy can write; the review SHALL wait two seconds at most for what the copy kept, then start at its first card, nothing kept being erased. Opened again before another completion, the review SHALL hold all its cards, those passed first, and show the first one not passed, or the last page when all were. An item new in the review, analysed again since its card was passed, or held by the copy in an older state than the one the review answers, SHALL be a card to see; the others stay passed. After « Terminer », with another `last_review_at`, or without what was kept, the review SHALL start at its first card, without any message. What is kept MUST hold the cards of the review read only, by identifiers and dates, without any content (RG-70, RG-71, RG-73, RG-92, RG-148, ADR-0027).

#### Scenario: A review left halfway starts again at the card not passed
- **GIVEN** a review of five items, two passed, left by going back, the app then closed
- **WHEN** the app is launched, the review opened, and the server answers the same review
- **THEN** « 3 sur 5 » is shown, « Précédente » brings back the second card, and the server received no completion

#### Scenario: A first review left halfway starts again where it was
- **GIVEN** a first review, `last_review_at` null, of five items, two passed, then left
- **WHEN** it is opened again and the server still answers `last_review_at` null
- **THEN** « 3 sur 5 » is shown

#### Scenario: A new analysis keeps the cards already passed
- **GIVEN** a review of twenty-two items, fifteen passed, then left
- **WHEN** a link captured since is analysed, and the review is opened again, answering twenty-three items, a later `reviewed_until` and the same `last_review_at`
- **THEN** « 16 sur 23 » is shown, the new item is one of the eight cards to see, and « Terminer » sends the later `reviewed_until`

#### Scenario: An item analysed again comes back as a card to see
- **GIVEN** a review of five items, Helm and two others passed, then left
- **WHEN** Helm is analysed again, a sync brings it, and the review is opened again with the same `last_review_at`
- **THEN** « 3 sur 5 » is shown, Helm is one of the three cards to see, and « Précédente » brings back one of the two others

#### Scenario: A card passed before a new analysis comes back at the next opening
- **GIVEN** a review of three items, Helm passed first
- **WHEN** Helm is analysed again and a sync brings it while the review stays open, the second card is passed, then the review left and opened again
- **THEN** the cards had not moved while it was open, and at the second opening « 2 sur 3 » is shown and Helm is one of the two cards to see

#### Scenario: An item the copy holds in an older state is a card to see
- **GIVEN** a review of three items, Helm and another passed, then left, and Helm analysed again since
- **WHEN** the review is opened again before any sync brought the new analysis
- **THEN** « 2 sur 3 » is shown, and Helm is one of the two cards to see

#### Scenario: A corrected item keeps the cards passed
- **GIVEN** a review of three items, the first in À trier, given Cuisine then passed, the correction sent and synced, and the review left
- **WHEN** it is opened again, the server answering the same `last_review_at` and that item in Cuisine
- **THEN** « 2 sur 3 » is shown, and « Précédente » brings back that item

#### Scenario: A review completed elsewhere starts at its first card
- **GIVEN** a review of five items, two passed, then left
- **WHEN** it is opened again and the server answers another `last_review_at` and three items, one of them already passed
- **THEN** « 1 sur 3 » is shown

#### Scenario: A completed review leaves nothing behind
- **GIVEN** a review holding only an untreated proposal, passed, then completed with `200`
- **WHEN** the review is opened again and answers that proposal with the same `last_review_at`
- **THEN** the proposal is shown, « 1 sur 1 »

#### Scenario: A review completed without any date leaves nothing behind
- **GIVEN** a first review holding only an untreated proposal, `reviewed_until` null, passed, then left by « Terminer », which sends nothing
- **WHEN** the review is opened again and answers the same
- **THEN** the proposal is shown, « 1 sur 1 »

#### Scenario: What left the review is forgotten
- **GIVEN** a review of five items, two passed, then left, and one of the two deleted since
- **WHEN** it is opened again and one card is passed
- **THEN** what the iPhone keeps names two cards, neither being the item deleted

#### Scenario: A place that is gone is no place
- **GIVEN** a review of five items, two passed, then left, and the copy erased since, then synced again
- **WHEN** the review is opened again
- **THEN** « 1 sur 5 » is shown, without any message

#### Scenario: A copy that cannot be opened keeps no place and stops nothing
- **GIVEN** a review of five items, and a copy that cannot be opened
- **WHEN** two cards are passed, then « Terminer » pressed
- **THEN** « 1 sur 5 », then « 3 sur 5 » were shown without any message, and the server received the completion

#### Scenario: A busy copy holds no card back, and what was passed follows
- **GIVEN** a review of five items, and a copy busy with another write
- **WHEN** two cards are passed, the review left and opened again, then the copy freed
- **THEN** each card was passed at once, and « 3 sur 5 » is shown again

#### Scenario: A copy that stays busy holds the review back two seconds at most
- **GIVEN** a review with cards passed, left, and a copy busy with a write that does not end
- **WHEN** the review is opened again and two seconds go by, then the copy is freed and the review opened once more
- **THEN** the first card was shown after two seconds, and what was passed is still passed at the last opening

#### Scenario: A card the copy could not keep is passed all the same
- **GIVEN** a review of five items, and a copy that refuses a write
- **WHEN** the first card is passed, then the second one once the copy writes again, and the review left and opened again
- **THEN** the first card was passed without any message, and at the second opening « 2 sur 5 » is shown, the first card being one of the four to see

#### Scenario: What is kept holds no content
- **GIVEN** a review with the item « Tarte tatin » and the proposed category « Pâtisserie », both passed
- **WHEN** the review is left
- **THEN** what the iPhone kept is the two keys, the analysis date of the item and the date of the last review, and holds neither `Tarte tatin` nor `Pâtisserie`

### Requirement: The whole review can be seen as a list
« Tout voir » SHALL show the whole review as a list: the count, « Propositions » with their gestures, « Rangés cette nuit » with every item, « Tout est juste par défaut : corrige seulement ce qui est faux. » and « Terminer la revue »; « En cartes » SHALL come back to the card left. What is done in one SHALL show in the other. The review SHALL always open on the cards (RG-70, RG-71, RG-73, RG-148).

#### Scenario: Tout voir shows everything and En cartes comes back to the card
- **GIVEN** a review of two proposals and sixty items, on its card « 5 sur 62 »
- **WHEN** « Tout voir » is pressed, then « En cartes »
- **THEN** the list held the two proposals and the sixty items, in the order answered, and « 5 sur 62 » is shown again

#### Scenario: What is done in the list shows on the cards
- **GIVEN** the list of a review with the proposed category Kubernetes
- **WHEN** « Accepter » is pressed on it, the server answers `200`, and « En cartes » is pressed
- **THEN** the card of Kubernetes shows « ✓ Acceptée »

#### Scenario: The review opens on the cards again
- **GIVEN** a review left while its list was shown
- **WHEN** it is opened again
- **THEN** a card is shown

### Requirement: The review read before the network was lost can still be gone through
Once read, the review SHALL be gone through without network: its cards, its list, its fiches, « Bien rangé » and « Corriger ». The gestures on proposals and « Terminer » SHALL answer as they do without network (RG-97, RG-102, RG-148, ADR-0018).

#### Scenario: Cards are passed and fiches read without network
- **GIVEN** a review of three items shown, and a server that no longer answers
- **WHEN** the first card is passed, the second opened and left with « Bien rangé », then « Terminer » pressed
- **THEN** each step was done without a message, and « Pas de réseau » is said for « Terminer » only, the third card still shown

### Requirement: A card passed goes to its category
Under the cards, a row SHALL show the root categories this review files items in, in the order of the library, each with how many of its items were passed, those that receive the most cards when there is no room for all; a card passed SHALL go to the one its item is filed in, and out by the right when it has none there. While the finger holds a card past the third to the right, and until it is gone, its tile SHALL stand out and the others fade, every number staying legible in both themes. A write that waits MUST NOT move the card nor the row. The row is a picture of what is written on the cards: it SHALL be hidden from VoiceOver, MUST NOT be touched, and SHALL be absent at the accessibility text sizes and when the card would keep less than 320 points of height (RG-50, RG-132, RG-148).

#### Scenario: The row counts the cards passed by root category
- **GIVEN** a review of Helm in Kubernetes under Tech, Tarte tatin in Cuisine, and a note in À trier
- **WHEN** the cards of the note, then of Helm, are passed
- **THEN** the row shows Tech with 1 and Cuisine with 0, in the order of the library, and nothing for the note

#### Scenario: The tile a card would go to stands out
- **GIVEN** the row showing Tech and Cuisine, and the card of Helm, in Tech
- **WHEN** it is taken past a third of the width to the right, then let go on its way back
- **THEN** Tech stood out and Cuisine had faded, then both are as before

#### Scenario: A write that waits moves nothing
- **GIVEN** the card of a proposed category, with the row
- **WHEN** « Accepter » is pressed and the server has not answered yet
- **THEN** « Envoi au serveur… » is shown in place of the count, the card and the row staying where they were

#### Scenario: Précédente takes the card back from its category
- **GIVEN** the row showing Tech with 1
- **WHEN** « Précédente » brings Helm back
- **THEN** the row shows Tech with 0

#### Scenario: A corrected item goes to its new category
- **GIVEN** the card of Helm, in Tech, given Cuisine from « Corriger »
- **WHEN** it is passed
- **THEN** the row shows Cuisine with 1

#### Scenario: The row leaves its room to the card
- **WHEN** the cards are shown at an accessibility text size, then on a screen too low for 320 points of card
- **THEN** the row is absent from both, and a card is passed as before

### Requirement: The cards are usable with large texts, VoiceOver and reduced motion
At the accessibility text sizes, a card SHALL grow with its text, nothing being cut, and scroll with its buttons after it. VoiceOver SHALL read the card shown only, with its place (« 3 sur 12 »), offer « Bien rangé », « Corriger… » and « Précédente » as its actions, and go to the new card, or to the title of the last page, each time it changes. With reduced motion, a card SHALL follow the finger flat and fade once passed, without flying (RG-148, ADR-0051).

#### Scenario: Nothing is cut at the largest text size
- **GIVEN** the largest accessibility text size, and an item with a long title and a long essential
- **WHEN** its card is shown
- **THEN** neither is limited in lines, there is no image, and « Corriger » and « Bien rangé » come after the card, in the scroll

#### Scenario: VoiceOver has every gesture as an action
- **GIVEN** VoiceOver on, and the second card of a review, an item
- **WHEN** its actions « Corriger… », « Bien rangé » and « Précédente » are used in turn, the sheet being closed after the first
- **THEN** its sheet opened, then the third card was shown, then the second again

#### Scenario: VoiceOver says the place of the card
- **GIVEN** VoiceOver on, and a review of a proposed category, then an item
- **WHEN** the first card is read, then the second
- **THEN** « 1 sur 2 », then « 2 sur 2 » are read with them

#### Scenario: VoiceOver follows the card shown
- **GIVEN** VoiceOver on, and a review of two items
- **WHEN** both cards are passed
- **THEN** the focus went to the second card, then to « Tout est vu », and the card behind was never read

#### Scenario: With reduced motion a card fades in place
- **GIVEN** iOS set to reduce motion
- **WHEN** a card is passed, by its button then by the finger
- **THEN** the next card is there at once, and the one passed fades without turning, shrinking nor flying

### Requirement: Few cards are drawn whatever the number of items
The cards SHALL draw the one shown, the next one and the one leaving, and nothing more, whatever the number of items; the list SHALL be drawn only when it is shown (RG-148).

#### Scenario: A thousand items draw three cards at most
- **GIVEN** a review answering a thousand items
- **WHEN** it is opened, then three cards are passed without waiting
- **THEN** no more than three cards were ever drawn at once, and the list never
