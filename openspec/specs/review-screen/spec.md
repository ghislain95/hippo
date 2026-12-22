# review-screen Specification

## Purpose
The app's review: the screen reached from the « Revue de la nuit » block of Aujourd'hui, what it shows from `GET /api/review` (the proposals first, then the items filed since the last review), the one-gesture handling of proposals, correcting an item through its context menu, and completing the review with the `reviewed_until` it was answered.

Terms used below: **the copy** is the app's local copy (`offline-cache`); **the review** is the answer of `GET /api/review` (`review`); **completing** is `POST /api/review/done`; a **proposal** is a `proposed` category or content type; **the server** answers the review and the management routes through a fake behind the generated API client, and the sync through the fake sync server. Every scenario runs in jest on the real routes, with a real SQLite copy filled by fake sync pages; the clock and the time zone (Europe/Paris) are set by the test.

## Requirements

### Requirement: The review screen reads the review from the server, once per opening
Pressing the « Revue de la nuit » block SHALL open the review screen in the Aujourd'hui tab, titled « Revue de la nuit », which SHALL send one `GET /api/review` with the build-time token and request one sync. The review shown MUST NOT be read again while the screen stays open, whatever gesture is made; a new opening reads it again (RG-70, RG-71, ADR-0018).

#### Scenario: Pressing the block opens the review and reads it
- **GIVEN** a copy with an item analysed since the last review, and a server that answers the review with that item
- **WHEN** the « Revue de la nuit » block is pressed
- **THEN** the review screen is shown in the Aujourd'hui tab with « Revue de la nuit », the server received one `GET /api/review` with the bearer token, and one sync was requested

#### Scenario: A gesture does not read the review again
- **GIVEN** the review screen showing the proposed category Kubernetes
- **WHEN** « Accepter » is pressed on it, the server answers `200`, and the sync after it is applied
- **THEN** the server received one `GET /api/review` in all

#### Scenario: Coming back from an item keeps the review as shown
- **GIVEN** the review screen showing an item and the proposed category Kubernetes accepted
- **WHEN** the item is opened, then the user goes back
- **THEN** the review screen shows the same items, « ✓ Acceptée » on Kubernetes, and the server received one `GET /api/review` in all

#### Scenario: Opening the review again reads it again
- **GIVEN** the review screen opened, then left by going back to Aujourd'hui
- **WHEN** the block is pressed again
- **THEN** the server received a second `GET /api/review`

### Requirement: The review says how many items were filed and since when
The screen SHALL say under its title the number of items of the review and the review date as a local calendar day and time (« depuis ta revue de vendredi, 08:12 »), or that it is the first review when the review date is null; the number agrees in French (« 1 élément rangé », « 6 éléments rangés ») (RG-70, RG-71).

#### Scenario: The count and the date of the last review are said
- **GIVEN** now Monday 7 December 2026 at 09:41, and a review answering six items and `last_review_at` Friday 4 December 2026 at 08:12 local time
- **WHEN** the review screen is shown
- **THEN** « 6 éléments rangés depuis ta revue de vendredi, 08:12 » is visible

#### Scenario: The date of the last review follows the calendar day
- **GIVEN** now Monday 7 December 2026 at 09:41
- **WHEN** the review screen is shown with `last_review_at` today at 07:05, then yesterday at 22:30, then on 28 November 2026 at 08:00, each with one item
- **THEN** « 1 élément rangé depuis ta revue de 07:05 », « 1 élément rangé depuis ta revue d'hier, 22:30 », and « 1 élément rangé depuis ta revue du 28 novembre, 08:00 » are visible in turn

#### Scenario: A first review says so
- **GIVEN** a review answering three items and `last_review_at` null
- **WHEN** the review screen is shown
- **THEN** « Ta première revue : 3 éléments rangés » is visible

### Requirement: The proposals come first, each with its reason and three gestures
The screen SHALL show, in a section « Propositions » before the items, every proposed category then every proposed content type the review answered, in its order: « Catégorie proposée » or « Type proposé », the name, a line with the path of the category it is under and its count (« Sous Infra & DevOps · 3 éléments », « 4 éléments · fiche générique »), the AI's reason in quotes when it has one, and the buttons « Accepter », « Renommer », « Fusionner » (RG-70, RG-72, RG-73).

#### Scenario: A proposed subcategory is shown with its root, count and reason
- **GIVEN** a copy holding the root Infra & DevOps, and a review answering the proposed subcategory Kubernetes under it, with `item_count` 3 and the reason « Plusieurs éléments portent sur l'orchestration de conteneurs. »
- **WHEN** the review screen is shown
- **THEN** « Propositions », « Catégorie proposée », « Kubernetes », « Sous Infra & DevOps · 3 éléments », « « Plusieurs éléments portent sur l'orchestration de conteneurs. » » and the three buttons « Accepter », « Renommer », « Fusionner » are visible

#### Scenario: A proposed type is shown with its count and generic fiche
- **GIVEN** a review answering the proposed type `video_guide` named Guide vidéo with `item_count` 4 and the reason « Vidéos pas à pas, différentes d'un tuto écrit. »
- **WHEN** the review screen is shown
- **THEN** « Type proposé », « Guide vidéo », « 4 éléments · fiche générique » and « « Vidéos pas à pas, différentes d'un tuto écrit. » » are visible, with the three buttons

#### Scenario: A proposed root category and a proposal without reason
- **GIVEN** a review answering the proposed root category Jardin with `item_count` 1 and no reason
- **WHEN** the review screen is shown
- **THEN** « Jardin » and « 1 élément » are visible, and no reason line is shown for it

#### Scenario: Categories come before types, in the order answered
- **GIVEN** a review answering the proposed categories Kubernetes then Jardin, and the proposed type Guide vidéo
- **WHEN** the review screen is shown
- **THEN** the proposals are shown in the order Kubernetes, Jardin, Guide vidéo, before the section « Rangés cette nuit »

#### Scenario: Without any proposal there is no Propositions section
- **GIVEN** a review answering two items and no proposal
- **WHEN** the review screen is shown
- **THEN** « Propositions » is absent and the two items are shown

#### Scenario: A proposed category under a subcategory shows the path above it
- **GIVEN** a copy holding Tech and its subcategory Infra & DevOps, and a review answering the proposed category Kubernetes under Infra & DevOps, with `item_count` 3
- **WHEN** the review screen is shown
- **THEN** « Sous Tech › Infra & DevOps · 3 éléments » is visible

### Requirement: The items are listed latest analysis first, with their category, type and tags from the copy
The screen SHALL list, in a section « Rangés cette nuit », every item of the review in the order answered, each with its category path, « Aussi dans » and the names of its other categories when there are some, title, site and type name, and tags, and the badge « Proposée » on a proposed category or « Proposé » on a proposed type. The names and the classification SHALL be those the copy holds for the item, following each sync; an item the copy does not hold yet is shown as the review answered it, with the names the copy holds (RG-50, RG-70, RG-73, ADR-0035).

#### Scenario: Items are listed in the order of the review with their names
- **GIVEN** a copy holding the items Helm (in Kubernetes under Infra & DevOps, type Tuto, tags `kubernetes` and `helm`, site helm.sh) and Tarte tatin (in Cuisine, type Recette), and a review answering Helm then Tarte tatin
- **WHEN** the review screen is shown
- **THEN** « Rangés cette nuit » lists Helm then Tarte tatin, Helm with « Infra & DevOps › Kubernetes », « helm.sh · Tuto », `kubernetes` and `helm`

#### Scenario: A proposed category or type carries its badge
- **GIVEN** a copy holding Helm in the proposed category Kubernetes, and a prompt guide of the proposed type Guide vidéo, both in the review
- **WHEN** the review screen is shown
- **THEN** Helm's card shows « Proposée » and the prompt guide's card shows « Proposé »

#### Scenario: The cards follow the copy after a gesture
- **GIVEN** the review screen showing Helm in the proposed category Kubernetes, with « Proposée »
- **WHEN** « Accepter » is pressed on Kubernetes, the server answers `200`, and the next sync answers Kubernetes active
- **THEN** Helm's card no longer shows « Proposée »

#### Scenario: An item not in the copy yet is listed as the review answered it
- **GIVEN** a copy holding the category Cuisine and not the item Tarte tatin, and a review answering Tarte tatin in Cuisine
- **WHEN** the review screen is shown
- **THEN** Tarte tatin is listed with « Cuisine »

#### Scenario: A private item with a result is listed
- **GIVEN** a review answering an item checked Privé after its analysis
- **WHEN** the review screen is shown
- **THEN** the item is listed with the « Privé » sign

#### Scenario: Touching an item opens it in the Aujourd'hui tab
- **GIVEN** the review screen showing Helm
- **WHEN** Helm's card is pressed
- **THEN** Helm is shown in the Aujourd'hui tab, and going back shows the review screen

#### Scenario: The other categories of an item are named in the review
- **GIVEN** a copy holding Helm in Kubernetes, and in Dev as another category, and a review answering Helm
- **WHEN** the review screen is shown
- **THEN** Helm's card shows « Infra & DevOps › Kubernetes » and « Aussi dans Dev »

### Requirement: Accepting a proposal is one gesture that stays shown
« Accepter » SHALL write the status `active` at once, without confirmation; once the server answered `200`, the proposal SHALL stay in place, in green, with « ✓ Acceptée » for a category or « ✓ Accepté » for a type, and without its buttons, until the screen is left (RG-72, RG-73).

#### Scenario: Accepting a proposed category marks it accepted
- **GIVEN** the review screen showing the proposed category Kubernetes, id 7
- **WHEN** « Accepter » is pressed on it and the server answers `200`
- **THEN** the server received `PATCH /api/categories/7` with the body `{"status":"active"}`, one sync was requested after its answer, and Kubernetes shows « ✓ Acceptée » in place, without the three buttons

#### Scenario: Accepting a proposed type marks it accepted
- **GIVEN** the review screen showing the proposed type `video_guide`
- **WHEN** « Accepter » is pressed on it and the server answers `200`
- **THEN** the server received `PATCH /api/content-types/video_guide` with the body `{"status":"active"}`, and the type shows « ✓ Accepté »

#### Scenario: A treated proposal stays after the sync
- **GIVEN** the proposed category Kubernetes accepted on the review screen
- **WHEN** the next sync answers Kubernetes active
- **THEN** Kubernetes is still shown in « Propositions » with « ✓ Acceptée »

### Requirement: Renaming a proposal accepts it in one native prompt
« Renommer » SHALL open a native prompt titled « Renommer et accepter », filled with the current name on one line, with « Annuler » and « Accepter »; for a category it says « Le nouveau nom est lu par l'IA pour ranger tes éléments. ». A new name SHALL be sent with the status `active` in one write; the name unchanged SHALL accept only; a blank name or « Annuler » sends nothing; a name too long or already taken is said and changes nothing (RG-09, RG-52, RG-72, RG-74).

#### Scenario: Renaming a proposed category sends its name and accepts it
- **GIVEN** the review screen showing the proposed category Kubernetes, id 7
- **WHEN** « Renommer » is pressed, the prompt answered « Conteneurs & Kubernetes » with « Accepter », and the server answers `200`
- **THEN** the prompt was « Renommer et accepter » with « Le nouveau nom est lu par l'IA pour ranger tes éléments. » and « Kubernetes », the server received `PATCH /api/categories/7` with the body `{"name":"Conteneurs & Kubernetes","status":"active"}`, and the proposal shows « ✓ Renommée et acceptée » and « Kubernetes → Conteneurs & Kubernetes »

#### Scenario: Renaming a proposed type has no sentence about the AI
- **GIVEN** the review screen showing the proposed type `video_guide` named Guide vidéo
- **WHEN** « Renommer » is pressed, the prompt answered « Tuto vidéo », and the server answers `200`
- **THEN** the prompt had no message, the server received `PATCH /api/content-types/video_guide` with the body `{"name":"Tuto vidéo","status":"active"}`, and the proposal shows « ✓ Renommé et accepté » and « Guide vidéo → Tuto vidéo »

#### Scenario: The name unchanged accepts only
- **GIVEN** the review screen showing the proposed category whose stored name is « Kubernetes\nOps »
- **WHEN** « Renommer » is pressed and the prompt answered with « Accepter » without editing
- **THEN** the prompt was filled with « Kubernetes Ops », the server received the body `{"status":"active"}` only, and the proposal shows « ✓ Acceptée »

#### Scenario: A blank name or a cancelled prompt sends nothing
- **GIVEN** the review screen showing the proposed category Kubernetes
- **WHEN** « Renommer » is answered with spaces only, then « Renommer » is cancelled
- **THEN** nothing was sent and Kubernetes still shows its three buttons

#### Scenario: A name too long is said before sending
- **GIVEN** the review screen showing the proposed category Kubernetes and the proposed type Guide vidéo
- **WHEN** the category is renamed with 51 characters, then the type with 41 characters
- **THEN** « 50 caractères au plus. » then « Le nom d'un type a 40 caractères au plus. » were said, and nothing was sent

#### Scenario: A name already taken is said and changes nothing
- **GIVEN** the review screen showing the proposed category Kubernetes
- **WHEN** it is renamed « Infra » and the server answers `409` `urn:hippo:problem:name-taken`
- **THEN** « Ce nom est déjà pris. Pour réunir les deux, fusionne-les. » is said, one sync was requested, and Kubernetes still shows its three buttons

### Requirement: Merging a proposal goes through the library's merge sheet and stays shown
« Fusionner » SHALL open the merge sheet of the proposal, with the targets and the confirmation that the shelves of the library offer; once the merge is answered `200`, the proposal SHALL stay in place, in green, with « ✓ Fusionnée » or « ✓ Fusionné », « {source} → {target} » and « {n} éléments passés dans {target} », n being the count the review answered (RG-72, RG-74, RG-98).

#### Scenario: Merging a proposed type shows where it went
- **GIVEN** a copy holding the proposed type `video_guide` named Guide vidéo and the type `tutorial` named Tuto, and the review screen showing Guide vidéo with `item_count` 4
- **WHEN** « Fusionner » is pressed on it, Tuto chosen, « Fusionner » confirmed, and the server answers `200` with Tuto
- **THEN** the server received `POST /api/content-types/video_guide/merge` with the body `{"target_key":"tutorial"}`, the sheet is closed, and the review shows « ✓ Fusionné », « Guide vidéo → Tuto » and « 4 éléments passés dans Tuto »

#### Scenario: Merging a proposed category shows where it went
- **GIVEN** a copy holding the proposed subcategory Kubernetes, id 7, and the root Infra & DevOps, id 3, and the review screen showing Kubernetes with `item_count` 3
- **WHEN** « Fusionner » is pressed on it, Infra & DevOps chosen, « Fusionner » confirmed, and the server answers `200` with Infra & DevOps
- **THEN** the server received `POST /api/categories/7/merge` with the body `{"target_id":3}`, and the review shows « ✓ Fusionnée », « Kubernetes → Infra & DevOps » and « 3 éléments passés dans Infra & DevOps »

#### Scenario: A cancelled merge leaves the proposal as it was
- **GIVEN** the review screen showing the proposed type Guide vidéo
- **WHEN** « Fusionner » is pressed, Tuto chosen, then « Annuler » in the confirmation, then the sheet closed
- **THEN** nothing was sent and Guide vidéo still shows its three buttons

### Requirement: A proposal gesture is online only, one at a time, and its refusal is said
A proposal gesture SHALL follow the management gestures: without an answer it is refused with « Pas de réseau » and nothing is kept to be sent later; a refusal of the server is said; while a write waits, every gesture and « Terminer » are disabled and « Envoi au serveur… » is shown; a sync is requested after each attempt. A gesture that did not succeed leaves its proposal as it was (RG-72, RG-97, ADR-0018).

#### Scenario: A gesture without network is refused and changes nothing
- **GIVEN** the review screen showing the proposed category Kubernetes, and a server that no longer answers
- **WHEN** « Accepter » is pressed on it
- **THEN** « Pas de réseau » and « Ce changement se fait sur le serveur. Réessaie une fois connecté. » are said, Kubernetes still shows its three buttons, and nothing is sent again later

#### Scenario: A proposal removed meanwhile is said
- **GIVEN** the review screen showing the proposed type Guide vidéo, merged elsewhere since
- **WHEN** « Accepter » is pressed on it and the server answers `404`
- **THEN** « Ce type n'existe plus. » is said and the proposal still shows its three buttons

#### Scenario: Gestures wait for the write in progress
- **GIVEN** the review screen showing the proposed category Kubernetes and the proposed type Guide vidéo, and a server that holds its answer
- **WHEN** « Accepter » is pressed on Kubernetes
- **THEN** « Envoi au serveur… » is shown, the buttons of Guide vidéo and both « Terminer » are disabled, and pressing « Accepter » on Guide vidéo sends nothing until the answer is released

### Requirement: Terminer completes the review with the date it was answered
« Terminer » SHALL be offered in the header and, as « Terminer la revue », below the items, whenever a review is shown, without confirmation. It SHALL send `POST /api/review/done` with the `reviewed_until` of the review shown, exactly as answered, never the phone's clock nor a value read from the copy; once answered `200`, the app SHALL request a sync and go back to Aujourd'hui. Untreated proposals are left as they are (RG-71, RG-73).

#### Scenario: Terminer sends the date the review answered
- **GIVEN** a review answering two items with `reviewed_until` `2026-12-07T02:01:00.1Z`, and the phone's clock at 09:41
- **WHEN** « Terminer » in the header is pressed and the server answers `200`
- **THEN** the server received `POST /api/review/done` with the body `{"reviewed_until":"2026-12-07T02:01:00.1Z"}`, no confirmation was asked, one sync was requested, and Aujourd'hui is shown

#### Scenario: Terminer la revue below the items does the same
- **GIVEN** a review with `reviewed_until` `2026-12-07T02:01:00.1Z`
- **WHEN** « Terminer la revue » below the items is pressed and the server answers `200`
- **THEN** the server received the same body and Aujourd'hui is shown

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

### Requirement: A completion without answer can be sent again with the same date
A completion without answer SHALL say « Pas de réseau » and « La revue n'a peut-être pas été enregistrée. Réessayer la renvoie sans risque. » with « Annuler » and « Réessayer »; « Réessayer » SHALL send the very same body again, « Annuler » SHALL stay on the review. A refusal of the server is said and the screen stays (RG-71, ADR-0018).

#### Scenario: A lost completion is sent again with the same date
- **GIVEN** a review with `reviewed_until` `2026-12-07T02:01:00.1Z`, and a server that does not answer the first completion
- **WHEN** « Terminer » is pressed, « Réessayer » is pressed, and the server answers `200`
- **THEN** the server received two completions with the body `{"reviewed_until":"2026-12-07T02:01:00.1Z"}`, and Aujourd'hui is shown

#### Scenario: Terminer offline stays on the review
- **GIVEN** a review shown, and a server that no longer answers
- **WHEN** « Terminer » is pressed, then « Annuler »
- **THEN** « Pas de réseau » was said, the review screen is still shown with its items, and nothing is sent again later

#### Scenario: A refused completion is said
- **GIVEN** a review shown
- **WHEN** « Terminer » is pressed and the server answers `400` with the detail « Corps invalide. »
- **THEN** « Hippo a refusé » and « Corps invalide. » are said, and the review screen is still shown

#### Scenario: A refused token is said
- **GIVEN** a review shown
- **WHEN** « Terminer » is pressed and the server answers `401`
- **THEN** « Accès refusé » and « Le token de l'appli ne correspond plus au serveur. Reconstruis l'appli. » are said

### Requirement: The review screen says when it cannot show a review
Without an answer to `GET /api/review` within 15 seconds, or with `502`, `503` or `504`, the screen SHALL show « Pas de réseau », « La revue se fait avec le serveur. Tes éléments restent lisibles dans la Bibliothèque. » and « Réessayer », which reads the review again; « Terminer » is not offered then. A `401` SHALL show « Accès refusé »; any other error SHALL show « Revue indisponible » with its HTTP status and « Réessayer » (RG-73, RG-97, ADR-0018).

#### Scenario: The review offline says so and can be read again
- **GIVEN** a copy with an item analysed since the last review, and a server that does not answer the review
- **WHEN** the review screen is opened, then « Réessayer » is pressed once the server answers
- **THEN** « Pas de réseau » and « La revue se fait avec le serveur. Tes éléments restent lisibles dans la Bibliothèque. » were shown without « Terminer », then the review is shown

#### Scenario: A review without answer within 15 seconds is offline
- **GIVEN** a server that never answers the review
- **WHEN** the review screen has waited 15 seconds
- **THEN** the request is cancelled and « Pas de réseau » is shown

#### Scenario: A refused token is shown on the screen
- **WHEN** the review screen is opened and the server answers the review with `401`
- **THEN** « Accès refusé » is shown, without « Terminer »

#### Scenario: A server error is shown with its status
- **WHEN** the review screen is opened and the server answers the review with `500`
- **THEN** « Revue indisponible » and « Le serveur a répondu HTTP 500. » are shown with « Réessayer », without « Terminer »

### Requirement: An empty review says there is nothing new and can still be completed
A review with no item and no proposal SHALL show « Rien de neuf » and « Aucun élément rangé depuis ta dernière revue. », or « Aucun élément rangé pour l'instant. » when the review date is null, with « Terminer » in the header. A review with proposals and no item SHALL show the proposals, then « Aucun élément rangé depuis ta dernière revue. » in place of the items, or « Aucun élément rangé pour l'instant. » when the review date is null (RG-70, RG-73).

#### Scenario: Nothing new is said and Terminer stays
- **GIVEN** a review answering no item and no proposal, with `last_review_at` and `reviewed_until` set
- **WHEN** the review screen is shown
- **THEN** « Rien de neuf » and « Aucun élément rangé depuis ta dernière revue. » are visible, and « Terminer » is offered in the header

#### Scenario: Proposals without item are shown alone
- **GIVEN** a review answering the proposed category Kubernetes and no item
- **WHEN** the review screen is shown
- **THEN** Kubernetes is shown in « Propositions », followed by « Aucun élément rangé depuis ta dernière revue. », and « Rien de neuf » is absent

#### Scenario: Proposals without item at a first review are shown alone
- **GIVEN** a review answering the proposed category Kubernetes, no item, and `last_review_at` null
- **WHEN** the review screen is shown
- **THEN** Kubernetes is shown in « Propositions », followed by « Aucun élément rangé pour l'instant. », and « Aucun élément rangé depuis ta dernière revue. » is absent

### Requirement: The review logs nothing
No log line of the app SHALL hold a title, a category, type or tag name, a proposal's reason or a date of the review, on success or failure (ADR-0027).

#### Scenario: The review logs no content
- **GIVEN** a review answering the item « Tarte tatin » and the proposed category « Pâtisserie » with a reason
- **WHEN** the review is shown, « Pâtisserie » renamed « Desserts » with the server answering `409`, and the review completed with the server not answering
- **THEN** no console output holds `Tarte tatin`, `Pâtisserie`, `Desserts` nor the `reviewed_until`

### Requirement: An item of the review can be corrected from its context menu
A long press on an item of « Rangés cette nuit » SHALL open its native menu with « Ouvrir » and « Corriger… », offered to VoiceOver as actions of its card too. « Ouvrir » SHALL do what a touch does; « Corriger… » SHALL open the item's Corriger sheet above the review, whose category choice has the tree and the gestures of « Ranger » (`item-fiche`), and whose writes are queued, with or without network. Back on the review, the review shown MUST NOT be read again and the card SHALL show the item as the copy holds it with its pending writes (RG-50, RG-60, RG-71, RG-73, RG-102).

#### Scenario: The menu of an item offers Ouvrir and Corriger
- **GIVEN** the review screen showing Helm
- **WHEN** Helm's card is long pressed
- **THEN** its menu offers « Ouvrir » then « Corriger… », and VoiceOver offers the same two actions on the card

#### Scenario: Ouvrir opens the item in the Aujourd'hui tab
- **GIVEN** the review screen showing Helm
- **WHEN** « Ouvrir » is chosen in Helm's menu
- **THEN** Helm is shown in the Aujourd'hui tab, and going back shows the review screen

#### Scenario: Corriger opens the item's sheet above the review
- **GIVEN** the review screen showing Helm in Kubernetes, type Tuto, with the tags `kubernetes` and `helm`
- **WHEN** « Corriger… » is chosen in Helm's menu
- **THEN** the sheet « Corriger » is shown with « Kubernetes », « Tuto », `kubernetes` and `helm`

#### Scenario: Annuler comes back to the review without writing
- **GIVEN** the Corriger sheet of Helm opened from the review, its category changed to Cuisine
- **WHEN** « Annuler » is pressed
- **THEN** the review screen is shown, Helm's card still shows « Infra & DevOps › Kubernetes », nothing was sent, nothing waits in the queue, and the server received one `GET /api/review` in all

#### Scenario: A correction is sent and shown on the card
- **GIVEN** the Corriger sheet of Helm, id H, opened from the review, and a server that accepts writes
- **WHEN** Kubernetes is unchecked, Cuisine checked and « OK » pressed
- **THEN** the review screen is shown, Helm's card shows « Cuisine » without « Proposée », the server received `PATCH /api/items/H` with the body `{"category_id":<Cuisine>,"secondary_category_ids":[]}`, and one `GET /api/review` in all

#### Scenario: A correction without network is shown at once and sent later
- **GIVEN** the review screen showing Helm, and a server that no longer answers
- **WHEN** « Corriger… » is chosen in Helm's menu, its type changed to Article technique, « OK » pressed, then the server answers again
- **THEN** Helm's card showed « Article technique » before any answer, no « Pas de réseau » was said, and the server then received `PATCH /api/items/H` with the body `{"content_type":"tech_article"}`

#### Scenario: A private item of the review is corrected like the others
- **GIVEN** the review screen showing an item checked Privé after its analysis
- **WHEN** « Corriger… » is chosen in its menu, its tags changed, and « OK » pressed
- **THEN** the server received `PATCH /api/items/<id>` with its new tags, and nothing else was sent

#### Scenario: The main category is exchanged from the review
- **GIVEN** the Corriger sheet of Helm, id H, in Kubernetes, opened from the review
- **WHEN** Cuisine is checked, « En principale » pressed on it, and « OK » pressed
- **THEN** Helm's card shows « Cuisine » and « Aussi dans Kubernetes », and the server received one `PATCH /api/items/H` with the body `{"category_id":<Cuisine>,"secondary_category_ids":[<Kubernetes>]}`
