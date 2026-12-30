# review-screen Specification

## Purpose
The app's review: the screen reached from « Faire la revue » in the scene of Aujourd'hui (how it opens is in `rising-sea`), what it shows from `GET /api/review` (the proposals first, then the items filed since the last review), card by card or as a list (« Tout voir »), the handling of proposals, the items each is about and its name changed on its card, correcting an item from its card, its fiche or its context menu, passing a card by its button or with a finger, putting one off to the bottom of the pile then until the end, what leaves the review while it is open, how a card answers the finger that holds it, the row of categories the cards go to, the night that rises after the last card, a review left halfway and started again, and completing the review with the `reviewed_until` it was answered. What it shows before it closes when a hundred is answered is in `hundredth-item`.

Terms used below: **the copy** is the app's local copy (`offline-cache`); **the review** is the answer of `GET /api/review` (`review`); **completing** is `POST /api/review/done`; a **proposal** is a `proposed` category or content type; a **card** is one proposal or one item, and **passing** it goes to the next one and records nothing on the server; **putting it off** sends it under the others, then, a second time or alone, **lays it aside** until the last page; **the server** answers the review and the management routes through a fake behind the generated API client, and the sync through the fake sync server. Every scenario runs in jest on the real routes, with a real SQLite copy filled by fake sync pages; the clock and the time zone (Europe/Paris) are set by the test.

## Requirements

### Requirement: The review screen reads the review from the server, once per opening
Pressing « Faire la revue » SHALL open the review screen in the Aujourd'hui tab, titled « Revue de la nuit ». Each opening SHALL send one `GET /api/review` with the build-time token and request one sync. Opened under the sea (`rising-sea`), the review SHALL be read from the touch on, without waiting for its screen; opened otherwise, once its screen is there. The review shown MUST NOT be read again while the screen stays open, whatever gesture is made and whichever of the cards or the list is shown; a new opening reads it again, and MUST NOT show the former one meanwhile. A review read then not opened SHALL be abandoned, and nothing of it kept (RG-70, RG-71, ADR-0018).

#### Scenario: Pressing the block opens the review and reads it
- **GIVEN** a copy with an item analysed since the last review, and a server that answers the review with that item
- **WHEN** « Faire la revue » is pressed
- **THEN** the review screen is shown in the Aujourd'hui tab with « Revue de la nuit », the server received one `GET /api/review` with the bearer token, and one sync was requested

#### Scenario: The review is read while the sea rises
- **GIVEN** a server that has not answered yet
- **WHEN** « Faire la revue » is pressed
- **THEN** the server has received one `GET /api/review` while Aujourd'hui is still the screen shown, and none more once the review is open and answered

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
- **WHEN** « Faire la revue » is pressed again
- **THEN** the server received a second `GET /api/review`

#### Scenario: A review read but not opened is not kept
- **GIVEN** « Faire la revue » pressed, the server having answered, and another screen brought by a link before the sea covers
- **WHEN** the user comes back to Aujourd'hui and presses « Faire la revue » again
- **THEN** the server received a second `GET /api/review`, and the review shows its answer, never the first one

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
In the list, and on a card at the accessibility text sizes, « Renommer » SHALL open a native prompt titled « Renommer et accepter », filled with the current name on one line, with « Annuler » and « Accepter »; for a category it says « Le nouveau nom est lu par l'IA pour ranger tes éléments. ». A new name SHALL be sent with the status `active` in one write; the name unchanged SHALL accept only; a blank name or « Annuler » sends nothing; a name too long or already taken is said and changes nothing (RG-09, RG-52, RG-72, RG-74).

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
« Terminer » SHALL be offered in the header whenever a review is shown, and, as « Terminer la revue », on the last page of the cards and below the items of the list, without confirmation. It SHALL complete the whole review, the cards not seen included: it SHALL send `POST /api/review/done` with the `reviewed_until` of the review shown, exactly as answered, never the phone's clock nor a value read from the copy; once answered `200`, the app SHALL request a sync and go back to Aujourd'hui, at once, or after the moment of the hundred it was answered (`hundredth-item`). Untreated proposals are left as they are (RG-71, RG-73, RG-148, RG-153).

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
- **GIVEN** a copy whose review date is before an item's analysis, and the review screen opened from « Faire la revue »
- **WHEN** « Terminer » is pressed, the server answers `200`, and the sync after it answers one empty page with the new `last_review_at`
- **THEN** Aujourd'hui is shown, and its scene no longer says « Revue de la nuit »

#### Scenario: An item analysed during the review keeps the block
- **GIVEN** a review read with `reviewed_until` 02:01, then an item analysed at 09:00 received by a sync
- **WHEN** « Terminer » is pressed and the sync after it brings `last_review_at` 02:01
- **THEN** the scene of Aujourd'hui says « Revue de la nuit » and « J'ai rangé 1 élément. »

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
Without an answer to `GET /api/review` within 15 seconds, or with `502`, `503` or `504`, the screen SHALL show « Pas de réseau », « La revue se fait avec le serveur. Tes éléments restent lisibles dans la Bibliothèque. » and « Réessayer », which reads the review again; « Terminer » is not offered then. A `401` SHALL show « Accès refusé » with « Réessayer »; any other error SHALL show « Revue indisponible » with its HTTP status and « Réessayer » (RG-73, RG-97, ADR-0018).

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
- **THEN** « Accès refusé » is shown with « Réessayer », without « Terminer »

#### Scenario: A server error is shown with its status
- **WHEN** the review screen is opened and the server answers the review with `500`
- **THEN** « Revue indisponible » and « Le serveur a répondu HTTP 500. » are shown with « Réessayer », without « Terminer »

### Requirement: An empty review says there is nothing new and can still be completed
A review with no item and no proposal SHALL show « Rien de neuf » and « Aucun élément rangé depuis ta dernière revue. », or « Aucun élément rangé pour l'instant. » when the review date is null, with « Terminer » in the header, and neither card nor « Liste ». A review with proposals and no item SHALL show the proposals, then, on the last page as in place of the items of the list, « Aucun élément rangé depuis ta dernière revue. », or « Aucun élément rangé pour l'instant. » when the review date is null (RG-70, RG-73).

#### Scenario: Nothing new is said and Terminer stays
- **GIVEN** a review answering no item and no proposal, with `last_review_at` and `reviewed_until` set
- **WHEN** the review screen is shown
- **THEN** « Rien de neuf » and « Aucun élément rangé depuis ta dernière revue. » are visible, « Liste » is absent, and « Terminer » is offered in the header

#### Scenario: Proposals without item are shown alone
- **GIVEN** a review answering the proposed category Kubernetes and no item
- **WHEN** its card is passed, then the list is shown
- **THEN** the last page says « Aucun élément rangé depuis ta dernière revue. », the list shows Kubernetes in « Propositions » followed by the same sentence, and « Rien de neuf » is absent

#### Scenario: Proposals without item at a first review are shown alone
- **GIVEN** a review answering the proposed category Kubernetes, no item, and `last_review_at` null
- **WHEN** its card is passed, then the list is shown
- **THEN** the last page and the list say « Aucun élément rangé pour l'instant. », and « Aucun élément rangé depuis ta dernière revue. » is absent

### Requirement: The review logs nothing
No log line of the app SHALL hold a title, a category, type or tag name, a proposal's reason or a date of the review, on success or failure (ADR-0027).

#### Scenario: The review logs no content
- **GIVEN** a review answering the item « Tarte tatin » and the proposed category « Pâtisserie » with a reason
- **WHEN** the review is shown, « Pâtisserie » renamed « Desserts » with the server answering `409`, and the review completed with the server not answering
- **THEN** no console output holds `Tarte tatin`, `Pâtisserie`, `Desserts` nor the `reviewed_until`

### Requirement: An item of the review can be corrected from its context menu
A long press on an item of « Rangés cette nuit » SHALL open its native menu with « Ouvrir » and « Corriger… », offered to VoiceOver as actions of its card too. « Ouvrir » SHALL do what a touch does; « Corriger… » SHALL open the sheet « Corriger » of the item above the review (`filing-sheet`), whose writes are queued, with or without network. Back on the review, the review shown MUST NOT be read again, and the list SHALL stay where it was, showing the item as the copy holds it with its pending writes (RG-50, RG-60, RG-71, RG-73, RG-102).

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
- **GIVEN** the sheet of Helm opened from the review, Cuisine touched in it
- **WHEN** « Annuler » is pressed
- **THEN** the review screen is shown, Helm's card still shows « Infra & DevOps › Kubernetes », nothing was sent, nothing waits in the queue, and the server received one `GET /api/review` in all

#### Scenario: A correction is sent and shown on the card
- **GIVEN** the sheet of Helm, id H, opened from the list of the review, and a server that accepts writes
- **WHEN** Cuisine is touched and « Ranger dans Cuisine » pressed
- **THEN** the review screen is shown, Helm's card shows « Cuisine » without « Proposée », the server received `PATCH /api/items/H` with the body `{"category_id":<Cuisine>,"secondary_category_ids":[]}`, and one `GET /api/review` in all

#### Scenario: A correction without network is shown at once and sent later
- **GIVEN** the review screen showing Helm, and a server that no longer answers
- **WHEN** « Corriger… » is chosen in Helm's menu, its type changed to Article technique, the button of the sheet pressed, then the server answers again
- **THEN** Helm's card showed « Article technique » before any answer, no « Pas de réseau » was said, and the server then received `PATCH /api/items/H` with the body `{"content_type":"tech_article"}`

#### Scenario: A private item of the review is corrected like the others
- **GIVEN** the review screen showing an item checked Privé after its analysis
- **WHEN** « Corriger… » is chosen in its menu, its tags changed, and the button of the sheet pressed
- **THEN** the server received `PATCH /api/items/<id>` with its new tags, and nothing else was sent

#### Scenario: The main category is exchanged from the review
- **GIVEN** the sheet of Helm, id H, in Kubernetes, opened from the list of the review
- **WHEN** Cuisine is added by its box, then its name touched, and the button pressed
- **THEN** Helm's card shows « Cuisine » and « Aussi dans Kubernetes », and the server received one `PATCH /api/items/H` with the body `{"category_id":<Cuisine>,"secondary_category_ids":[<Kubernetes>]}`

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
A review that holds something SHALL open on one card, under the count and the date of the last review: the proposals first, then every item of the review, first those that ask for a look (À trier, a proposed category or type, « Contenu partiel », a failed or waiting analysis), then the others, each group in the order answered. The place of the card SHALL be said (« 3 sur 12 ») between « Précédente » and « Liste ». The number of cards SHALL count those put off and laid aside, and no longer those that left the review. The order MUST NOT change while the screen stays open, but for a card put off by « Plus tard », which goes to the bottom of the pile (RG-70, RG-71, RG-148).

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
- **THEN** the same card is shown, « 1 sur 3 », with « Cuisine », then it passes by itself, and « Précédente » brings it back as « 1 sur 3 »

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

### Requirement: The card before comes back
« Précédente » SHALL bring back the card before, item or proposal, as it is now; it is disabled when nothing was done yet. A card that came back is no longer passed. When the last thing done was « Plus tard », it SHALL undo that instead: the card put off, or laid aside, is in front again, with the place and the mark it had before. An item that left the review MUST NOT come back (RG-70, RG-71, RG-148).

#### Scenario: Précédente undoes a card passed by mistake
- **GIVEN** a review showing Helm, then Tarte tatin, and Helm just passed
- **WHEN** « Précédente » is pressed
- **THEN** Helm is shown with « 1 sur 2 », and nothing was sent

#### Scenario: A treated proposal comes back treated
- **GIVEN** the proposed category Kubernetes accepted, then passed
- **WHEN** « Précédente » is pressed
- **THEN** its card shows « ✓ Acceptée » without the three buttons

#### Scenario: Précédente brings back a card put off
- **GIVEN** a review of Helm, Tarte tatin and Vélo, Helm just put off
- **WHEN** « Précédente » is pressed
- **THEN** Helm is shown with « 1 sur 3 », without « Remise à plus tard », Tarte tatin is next, and « Précédente » is disabled

#### Scenario: Précédente brings back a card laid aside
- **GIVEN** a review of Helm alone, put off, and the last page saying « Une fiche t'attend »
- **WHEN** « Précédente » is pressed
- **THEN** Helm is shown with « 1 sur 1 », and the night goes down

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
After the last card, when none was laid aside, a page SHALL say « Tout est vu », how many proposals are left untreated (« 2 propositions non traitées reviendront à la prochaine revue. »), nothing when there is none, and « Tout est juste par défaut : corrige seulement ce qui est faux. », with « Terminer la revue », « Précédente » and « Liste ». At the standard text sizes « Terminer la revue », once in place, MUST NOT be where « Bien rangé » was, but on a last page longer than the screen, which scrolls. Reached by a card, for the first time since the review was opened, it SHALL give a single vibration of success; its texts SHALL enter in a cascade the first time it is seen so, the night starting to rise (« The night rises at the end of the review »); passing a card SHALL give no other vibration than the one of the threshold under the finger. Reaching it MUST NOT complete the review by itself (RG-71, RG-73, RG-148).

#### Scenario: Reaching the last page completes nothing
- **GIVEN** a review of two items
- **WHEN** both cards are passed
- **THEN** « Tout est vu » and « Terminer la revue » are visible, and the server received no completion

#### Scenario: The last page enters once a review, with one vibration
- **GIVEN** a review of two items
- **WHEN** both cards are passed by their button, then « Précédente », « Bien rangé », « Liste » and « Cartes » pressed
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

#### Scenario: Terminer la revue is not where Bien rangé was
- **GIVEN** the last card of a review
- **WHEN** it is passed, and the last page shown
- **THEN** the room « Bien rangé » had at the bottom of the screen is left empty under « Terminer la revue », but for the message of an action

### Requirement: A review left before Terminer loses nothing and starts again where it was
Going back from the review SHALL send nothing. The iPhone SHALL keep, in its copy, which cards were passed since the last review completed (`last_review_at`, a first review included), an item with the date of the analysis its card showed; a card SHALL be passed at once on the screen, whatever the copy can write; the review SHALL wait two seconds at most for what the copy kept, then start at its first card, nothing kept being erased. Opened again before another completion, the review SHALL hold all its cards, those passed first, and show the first one not passed, or the last page when all were. An item new in the review, analysed again since its card was passed, or held by the copy in an older state than the one the review answers, SHALL be a card to see; the others stay passed. After « Terminer », with another `last_review_at`, or without what was kept, the review SHALL start at its first card, without any message. A card put off or laid aside is not passed: it SHALL be a card to see, without its mark. An item asked to be analysed again tonight SHALL be kept as passed. What is kept MUST hold the cards of the review read only, by identifiers and dates, without any content (RG-70, RG-71, RG-73, RG-92, RG-148, ADR-0027).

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

#### Scenario: What was put off is to see again when the review is opened again
- **GIVEN** a review of four items, the first passed, the second put off, the third passed
- **WHEN** the review is left, then opened again, the server answering the same
- **THEN** « 3 sur 4 » is shown on the second item, without « Remise à plus tard », then the fourth comes

#### Scenario: An item to be analysed again tonight does not ask for a look the same day
- **GIVEN** a review of three items, the first asked to be analysed again tonight from its fiche
- **WHEN** the review is left, then opened again before that analysis, the server still answering the three
- **THEN** « 2 sur 3 » is shown on the second item

### Requirement: The whole review can be seen as a list
« Liste » SHALL show the whole review as a list: the count, « Propositions » with their gestures, « Rangés cette nuit » with every item that has not left the review, those put off included, « Tout est juste par défaut : corrige seulement ce qui est faux. » and « Terminer la revue »; « Cartes » SHALL come back to the card left. What is done in one SHALL show in the other. The review SHALL always open on the cards (RG-70, RG-71, RG-73, RG-148).

#### Scenario: Tout voir shows everything and En cartes comes back to the card
- **GIVEN** a review of two proposals and sixty items, on its card « 5 sur 62 »
- **WHEN** « Liste » is pressed, then « Cartes »
- **THEN** the list held the two proposals and the sixty items, in the order answered, and « 5 sur 62 » is shown again

#### Scenario: What is done in the list shows on the cards
- **GIVEN** the list of a review with the proposed category Kubernetes
- **WHEN** « Accepter » is pressed on it, the server answers `200`, and « Cartes » is pressed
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

### Requirement: The cards are usable with large texts, VoiceOver and reduced motion
At the accessibility text sizes, a card SHALL grow with its text, nothing being cut, and scroll with its buttons after it. VoiceOver SHALL read the card shown only, with its place (« 3 sur 12 »), offer « Bien rangé », « Plus tard », « Corriger… » and « Précédente » as its actions, and go to the new card, or to the title of the last page, each time it changes. With reduced motion, a card SHALL follow the finger flat and fade once passed, put off or gone, without flying (RG-148, ADR-0051).

#### Scenario: Nothing is cut at the largest text size
- **GIVEN** the largest accessibility text size, and an item with a long title and a long essential
- **WHEN** its card is shown
- **THEN** neither is limited in lines, there is no image, and « Plus tard », « Corriger » and « Bien rangé » come after the card, in the scroll

#### Scenario: VoiceOver has every gesture as an action
- **GIVEN** VoiceOver on, and the second card of a review, an item
- **WHEN** its actions « Corriger… », « Bien rangé », « Précédente », « Plus tard » and « Précédente » are used in turn, the sheet being closed with « Annuler » after the first
- **THEN** its sheet opened, then the third card was shown, the second again, the third, then the second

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

#### Scenario: With reduced motion a card put off fades in place
- **GIVEN** iOS set to reduce motion, and a review of three items
- **WHEN** « Plus tard » is pressed
- **THEN** the second card is there at once, the first one fades without moving, and the pile does not step aside

### Requirement: Few cards are drawn whatever the number of items
The cards SHALL draw the one shown, the next one and the one leaving or going to the bottom of the pile, and nothing more, whatever the number of items; the one after the next, when there is one, SHALL show by its edge alone, an empty sheet behind the next card, which moves up with the pile as the finger takes the card in front to the right, and back with it. Without a card after the next, with reduced motion and at the accessibility text sizes, there SHALL be no such edge; the list SHALL be drawn only when it is shown (RG-148).

#### Scenario: A thousand items draw three cards at most
- **GIVEN** a review answering a thousand items
- **WHEN** it is opened, three cards are passed without waiting, then three put off
- **THEN** no more than three cards were ever drawn at once, and the list never

#### Scenario: The rest of the pile shows by its edge
- **GIVEN** a review of three items on its first card
- **WHEN** the card is taken to the right up to a third of the width, brought back and let go, then passed
- **THEN** two edges showed under the first card, the pile moved up by one place with the finger, then back, and only one edge shows under the second card

#### Scenario: The edge of the pile is silent and leaves its room to large texts
- **GIVEN** a review of three items
- **WHEN** it is shown with VoiceOver, then with reduced motion, then at an accessibility text size
- **THEN** the edge holds nothing to read nor to touch, then is not there, both times

### Requirement: Bien rangé or a filing goes to the next card and records nothing
Under the card of an item, « Bien rangé » SHALL pass it and show the next one, and « Corriger » SHALL open its sheet, titled « Corriger », above the review (`filing-sheet`). Closed by « Annuler » or by pulling it down, the same card SHALL be shown. Closed by its button, even without a change, the card SHALL show its new filing, then pass by itself once the sheet is gone, within a second, unless something else is done meanwhile: a finger laid on the card SHALL keep it. « Annuler » of its message SHALL bring it back when it is the last one passed. An item filed from its fiche or from the list MUST NOT pass its card, and « Annuler » of that filing MUST NOT bring a card back. Under the card of a proposal, « Plus tard », then « Suivante » once it is treated, SHALL pass it; a treated proposal stays in place and MUST NOT pass by itself. Passing a card MUST NOT send nor queue anything: only « Terminer » records the review (RG-60, RG-71, RG-73, RG-102, RG-148).

#### Scenario: Bien rangé shows the next card and sends nothing
- **GIVEN** a review showing Helm, then Tarte tatin
- **WHEN** « Bien rangé » is pressed
- **THEN** Tarte tatin is shown with « 2 sur 2 », the server received nothing but the review and its sync, and nothing waits in the queue

#### Scenario: A card filed in the sheet goes to its new category by itself
- **GIVEN** a review showing Helm in Kubernetes, then Tarte tatin, and a server that accepts writes
- **WHEN** « Corriger » is pressed, Cuisine touched, and « Ranger dans Cuisine » pressed
- **THEN** the card of Helm shows « Cuisine » once the sheet is gone, then Tarte tatin is shown with « 2 sur 2 », and the server received no `POST /api/review/done`

#### Scenario: Annuler of the message brings the card back
- **GIVEN** the card of Helm just filed in Cuisine and passed, Tarte tatin being shown
- **WHEN** « Annuler » is pressed in « Rangé dans Cuisine. »
- **THEN** the card of Helm is shown again, with « Kubernetes »

#### Scenario: Annuler of the message brings back no other card
- **GIVEN** the card of Helm just filed in Cuisine and passed, then the one of Tarte tatin passed
- **WHEN** « Annuler » is pressed in « Rangé dans Cuisine. »
- **THEN** Helm is in Kubernetes again, and the card shown has not changed

#### Scenario: The sheet closed without its button keeps the card
- **GIVEN** the card of Helm, its sheet opened and Cuisine touched
- **WHEN** the sheet is closed by « Annuler », then opened again and pulled down
- **THEN** the card of Helm is still shown each time, with « Kubernetes »

#### Scenario: An item filed from its fiche keeps its card
- **GIVEN** the fiche of Helm opened from its card
- **WHEN** it is filed in Cuisine from « Corriger », then the user goes back
- **THEN** the card of Helm is shown, with « Cuisine »

#### Scenario: Annuler of a filing made from the list moves no card
- **GIVEN** the card of Helm passed by « Bien rangé », then Helm filed in Cuisine from the list
- **WHEN** « Annuler » is pressed in « Rangé dans Cuisine. », then « Cartes »
- **THEN** the card shown is still the one after Helm, « 2 sur 2 »

#### Scenario: A finger on the card keeps it
- **GIVEN** the card of Helm just filed in Cuisine from « Corriger », and not passed yet
- **WHEN** a finger is laid on it, held, then let go
- **THEN** Helm is still shown, « 1 sur 3 »

#### Scenario: Corriger works without network
- **GIVEN** the card of Helm, and a server that no longer answers
- **WHEN** its type is changed to Article technique from « Corriger », and the button of the sheet pressed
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

### Requirement: A card passed goes to its category, shown once it received one
Under the cards, a row SHALL show the root categories that received a card, in the order of the library, each with how many of its items were passed, those that received one last when there is no room for all; none at zero SHALL be shown but the one a card is about to go to. A card passed SHALL go to the one its item is filed in, which arrives with it when it was not there, and out by the right when its item has none. The room of the row SHALL be the same whatever it shows: no card moves when a category arrives or leaves. While the finger holds a card past the third to the right, and until it is gone, its category SHALL be in the row, stand out, a little larger, and the others fade. As a card lands, the ink of its category SHALL spread in its tile, once, and its number roll. Every number SHALL stay legible in both themes, over that ink too. As the last card flies, the row SHALL take the place of the buttons; once it has landed, the row SHALL leave as the night rises, and come back with « Précédente ». A write that waits MUST NOT move the card nor the row. The row is a picture of what is written on the cards: it SHALL be hidden from VoiceOver, MUST NOT be touched, and SHALL be absent at the accessibility text sizes and when the card would keep less than 320 points of height (RG-50, RG-132, RG-148).

#### Scenario: Only the categories that received a card are shown
- **GIVEN** a review of a note in À trier, Helm in Kubernetes under Tech, and Tarte tatin in Cuisine
- **WHEN** the cards of the note, then of Helm, are passed
- **THEN** the row showed nothing at first, nothing after the note, then Tech with 1, and never Cuisine

#### Scenario: A category arrives without moving a card
- **GIVEN** the review on its first card, the row empty
- **WHEN** the first card is passed, then brought back
- **THEN** the height of the cards and the place of the buttons are the same all along

#### Scenario: The last ones that received a card are kept when there is no room
- **GIVEN** a review whose items are in seven root categories, on a screen with room for six
- **WHEN** the seven cards are passed
- **THEN** the row shows the last six, in the order of the library

#### Scenario: The category a card would go to appears and stands out
- **GIVEN** the row showing Cuisine with 1, and the card of Helm, in Tech
- **WHEN** it is taken past a third of the width to the right, then let go on its way back
- **THEN** Tech was there with 0 and stood out, Cuisine had faded, then Cuisine alone is shown

#### Scenario: A write that waits moves nothing
- **GIVEN** the card of a proposed category, with the row
- **WHEN** « Accepter » is pressed and the server has not answered yet
- **THEN** « Envoi au serveur… » is shown in place of the count, the card and the row staying where they were

#### Scenario: Précédente takes the card back from its category
- **GIVEN** the row showing Tech with 1
- **WHEN** « Précédente » brings Helm back
- **THEN** the card comes from where Tech was, and Tech is no longer in the row

#### Scenario: A corrected item goes to its new category
- **GIVEN** the card of Helm, in Tech, and a row without Cuisine
- **WHEN** it is given Cuisine from « Corriger »
- **THEN** its card goes to Cuisine, which the row shows with 1, and Tech is not there

#### Scenario: The row leaves its room to the card
- **WHEN** the cards are shown at an accessibility text size, then on a screen too low for 320 points of card
- **THEN** the row is absent from both, and a card is passed as before

#### Scenario: What was alive in the review still is
- **GIVEN** a review of two items, with the real engine of the movements
- **WHEN** the first card is taken past the third by the finger and let go, the second filed from its sheet, and the last page reached
- **THEN** the iPhone vibrated at the threshold, then on the last page, the card held leaned in the light of the finger, the next card rose with it, each card flew to its category, which grew or arrived as it landed, with its ink, the place of the card rolled, and the mascot is on the night of the last page, awake

#### Scenario: With reduced motion a category is there at once
- **GIVEN** iOS set to reduce motion
- **WHEN** a card is passed
- **THEN** its category is in the row at once, without growing, and the others are at their new place at once

#### Scenario: The tile a card would go to grows
- **GIVEN** the row showing Cuisine with 1, and the card of Helm, in Tech
- **WHEN** it is taken past a third of the width to the right, then brought back
- **THEN** the tile of Tech was a little larger and that of Cuisine at its size, then both are at their size

#### Scenario: The ink of a category spreads as a card lands
- **GIVEN** the row showing Tech with 1
- **WHEN** another card of Tech is passed, then « Précédente » pressed
- **THEN** the ink of Tech spread once in its tile, as the card landed, not before, and not as the card came back

#### Scenario: A number is legible over the ink that spreads
- **WHEN** the ink of each colour of the palette, at its strongest, is laid over the ground of a tile, in both themes
- **THEN** the number keeps a contrast of 4.5:1 at least

#### Scenario: The row leaves with the night
- **GIVEN** the last card of a review, in Tech
- **WHEN** it is passed, then « Précédente » pressed
- **THEN** the row was where the buttons were as the card landed in Tech, then went under the edge of the screen, and is at its place again with the card

### Requirement: The card held leans towards the finger
While a finger rests on the card in front, of an item or of a proposal, the card SHALL lean towards it, what is under the finger going down, by 6.5 degrees at its edges, come a little closer and cast a deeper shadow; taken sideways, it SHALL lean on with the finger. It SHALL start 130 ms after the touch, or at once when it is taken sideways, so that a scroll which starts on it shows nothing, and be flat again once the finger lets go, the scroll or iOS takes the touch, or the card leaves. On its picture a light SHALL follow the finger while it is held, the icon keeping a contrast of 3:1 at least, and the curves of a picture without an image SHALL slide against the drag. A tall card SHALL lean less. Leaning MUST NOT write, open nor close anything, nor take a press from a button of the card. With reduced motion the card SHALL stay flat, and answer by its pressed colour alone (RG-148, ADR-0051).

#### Scenario: The card leans towards the corner that is held
- **GIVEN** the card of Helm
- **WHEN** a finger rests near its top left corner, then lets go
- **THEN** the card leaned towards that corner, a little larger, over its shadow of what is held, then is flat again at its level

#### Scenario: A scroll that starts on the card does not make it lean
- **WHEN** a finger is put on the card, and the scroll takes the touch 100 ms later
- **THEN** the card never leaned

#### Scenario: A card taken sideways leans on with the finger
- **GIVEN** the card of Helm
- **WHEN** a finger takes it to the right, then lets it go before the third
- **THEN** it leaned more the further it went, never by more than 16 degrees, and is flat again at its place

#### Scenario: The light and the curves follow the finger
- **GIVEN** the card of an item without an image
- **WHEN** a finger holds it, then takes it to the right
- **THEN** a light is on its picture, under the finger, and moves with it, and its curves slide to the left, by 24 points at most

#### Scenario: A button of a leaning card keeps its press
- **GIVEN** the card of the proposed category Kubernetes
- **WHEN** a finger holds « Accepter » until the card leans, then lets go
- **THEN** the server received the acceptance, once

#### Scenario: A tall card leans less
- **WHEN** a card as tall as two screens is held near its bottom
- **THEN** its edge does not come nearer than the one of a card that fits the screen

#### Scenario: A light leaves the icon readable
- **WHEN** the light, at its strongest, is laid over each colour of the palette
- **THEN** the icon of the kind keeps a contrast of 3:1 at least

#### Scenario: With reduced motion the held card stays flat
- **GIVEN** iOS set to reduce motion
- **WHEN** a finger holds the card of an item, then takes it to the right
- **THEN** it does not lean nor change its shadow, no light shows, and its pressed colour answers

### Requirement: The place of the card and the counts roll
The place of the card shown SHALL roll to its new number each time the card changes, and the count of a category as the card lands in it (`app-motion`). VoiceOver SHALL read them as before (RG-148).

#### Scenario: The place rolls from a card to the next
- **GIVEN** a review of twelve items on « 9 sur 12 »
- **WHEN** a card is passed, then « Précédente » pressed
- **THEN** « 10 sur 12 », then « 9 sur 12 » are on the screen at once, the digits rolling up, then down, « sur 12 » staying as it is

#### Scenario: The count of a category rolls as the card lands
- **GIVEN** the row showing Tech with 1
- **WHEN** another card of Tech is passed
- **THEN** its count is 2, whose digit rolls as the card lands and not before

### Requirement: The night rises at the end of the review
Once the last card has landed, the last page SHALL rise over the whole screen as a sea at night, from its lower edge: the sky, stars, three waves and the mascot, with what the last page says written on the water, readable at 4.5:1 at least. The native bar, the clock, the count and « Précédente » and « Liste » SHALL stay where they are, and turn to the colours of the night as it passes under them. « Précédente », « Liste » and « Terminer » SHALL answer all along: « Précédente », pressed at any time, SHALL bring the last card back, the night going down. The night itself MUST NOT take a touch while it moves, nor, with reduced motion, in the half second after the last card was passed: its button may be where « Bien rangé » was. VoiceOver, which touches only what it has reached, does not wait. The first time it rises since the review was opened, but on a review opened on its last page, the mascot SHALL be awake, stretch, then fall asleep; any other time it SHALL be asleep. A night called back or left before it starts to rise was not seen: it SHALL count for nothing. The night SHALL be there at once when the review opens on its last page or comes back from the list, with VoiceOver on, which goes to « Tout est vu », and with reduced motion, still. It moves for a minute at most, only while it is shown. At the accessibility text sizes the last page SHALL stay a page, without the night. Left by « Liste », the bar and the clock SHALL be those of the theme again (RG-71, RG-148, ADR-0051, ADR-0056).

#### Scenario: The night rises once the last card has landed
- **GIVEN** a review of two items, on its last card
- **WHEN** it is passed
- **THEN** the night is below the screen until the card has landed, then it rises to the top of the screen, and the count and the two actions, then the bar and the clock, are in the colours of the night as its edge passes them

#### Scenario: A press while the night rises completes nothing
- **GIVEN** a finger that goes on pressing where « Bien rangé » was, as the last card is passed
- **WHEN** « Terminer la revue » passes under it, the night on its way up, then on its way down
- **THEN** the server received no completion, and « Terminer la revue » answers once the night is in place

#### Scenario: With reduced motion a second tap on Bien rangé completes nothing
- **GIVEN** iOS set to reduce motion, and a last page longer than the screen
- **WHEN** the last card is passed, and « Terminer la revue » pressed at once where « Bien rangé » was
- **THEN** the server received no completion, and « Terminer la revue » answers half a second later

#### Scenario: The actions of the top answer while the night rises
- **GIVEN** the night on its way up
- **WHEN** « Liste » is pressed; another time, « Terminer »
- **THEN** the list is shown in the colours of the theme, without the night; the review is completed

#### Scenario: With VoiceOver on the night is there at once
- **GIVEN** VoiceOver on
- **WHEN** the last card is passed
- **THEN** the night is at its place without rising, and « Tout est vu » has the focus

#### Scenario: Précédente brings the night down
- **GIVEN** the night on its way up, then a second time once it is there
- **WHEN** « Précédente » is pressed
- **THEN** each time the last card is shown, the night goes down and is gone, and the bar and the clock are those of the theme

#### Scenario: The mascot stretches, then falls asleep
- **GIVEN** a review of two items
- **WHEN** both cards are passed, then « Précédente » and « Bien rangé » pressed
- **THEN** the mascot was awake, stretched, then asleep the first time, and asleep from the start the second time

#### Scenario: A review opened on its last page shows the night at once
- **GIVEN** a review whose cards were all passed, then left
- **WHEN** it is opened again
- **THEN** the night is at its place without rising, and the mascot asleep

#### Scenario: The list takes the colours of the night away
- **GIVEN** the night, in the light theme
- **WHEN** « Liste » is pressed, then « Cartes »
- **THEN** the bar and the clock are those of the theme over the list, then those of the night, which did not rise again

#### Scenario: With reduced motion the night is there at once
- **GIVEN** iOS set to reduce motion
- **WHEN** the last card is passed
- **THEN** the night fades in at its place, the mascot is asleep, and nothing moves

#### Scenario: What is written on the night is readable
- **WHEN** the texts of the last page, the count, « Envoi au serveur… » and the actions are compared to what is under them, in both themes
- **THEN** each keeps 4.5:1 at least

#### Scenario: A last page longer than the screen scrolls
- **GIVEN** the largest standard text size and proposals left
- **WHEN** the last page is shown on a small screen
- **THEN** the whole of it can be scrolled to, « Terminer la revue » included, and what goes under the native bar is kept apart from its title

#### Scenario: The night moves for a minute at most
- **GIVEN** the night at its place
- **WHEN** a minute goes by, or a fiche or a sheet covers the review
- **THEN** nothing of it moves by itself any more

#### Scenario: Large texts keep a plain last page
- **WHEN** the last page is shown at an accessibility text size
- **THEN** its texts and buttons are whole on the page, without the night nor the mascot

#### Scenario: The end called back before the night rises still plays when it does
- **GIVEN** the last card just passed, the night still under the edge of the screen
- **WHEN** « Précédente » is pressed, then « Bien rangé »
- **THEN** the texts of the night enter as it rises and the mascot is awake, without a second vibration; once it has started to rise, a night called back then reached again plays nothing

#### Scenario: The end left for the list before the night rises still plays when it does
- **GIVEN** the last card just passed, the night still under the edge of the screen
- **WHEN** « Liste », « Cartes », « Précédente », then « Bien rangé » are pressed
- **THEN** the night was there at once with « Cartes », the mascot asleep, then its texts enter as it rises and the mascot is awake, without a second vibration

### Requirement: The card of a proposal shows the items it is about
The card of a proposal SHALL show the covers of its latest items in a fan, five at most, an item without cover by its ink pattern, and the titles of three of them, one line each, then « et N autres » for the others of its count. They SHALL be read in the copy, for a category with those of the categories below it. The fan SHALL open once, as its card is shown, and be open at once with reduced motion; it SHALL be silent for VoiceOver, which reads the titles with the card. In the list and at the accessibility text sizes there SHALL be no picture, the titles staying. Without any item in the copy, neither SHALL be shown. What was treated SHALL keep its fan (RG-12, RG-72, RG-97, RG-148).

#### Scenario: A proposed category shows its items in a fan
- **GIVEN** a proposed category whose count is 7, with seven items in the copy, one of them without a cover
- **WHEN** its card is shown
- **THEN** five covers are in a fan, the titles of the three latest are written, then « et 4 autres », and VoiceOver reads those titles with the card and no picture

#### Scenario: A proposed type shows its items
- **GIVEN** a proposed type of two items
- **WHEN** its card is shown
- **THEN** two covers and two titles are shown, and no « autres »

#### Scenario: A proposal whose items are not in the copy shows none
- **GIVEN** a proposed category whose count is 3 and none of whose items is in the copy
- **WHEN** its card is shown
- **THEN** there is neither a fan nor a title, and its three gestures are there

#### Scenario: Large texts have the titles without the pictures
- **GIVEN** a proposed category of two items
- **WHEN** its card is shown at the largest text size, then in the list at the standard one
- **THEN** the two titles are shown, and no cover

#### Scenario: The fan is open at once with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** the card of a proposal is shown
- **THEN** its covers are at their place in the fan from the first image

#### Scenario: What was accepted keeps its fan
- **GIVEN** the card of a proposed category with its fan
- **WHEN** « Accepter » is pressed and the server answers `200`
- **THEN** « ✓ Acceptée » is shown with the fan

### Requirement: The name of a proposal is changed on its card
On a card, « Renommer » or a touch on the name SHALL turn the name into a field that holds it on one line, with the keyboard, « Le nouveau nom est lu par l'IA pour ranger tes éléments. » for a category, and « Annuler » and « Accepter » right under it. « Accepter » SHALL send the new name with the status `active` in one write; the name unchanged SHALL accept only; a blank name SHALL send nothing; a name too long SHALL be said under the field and send nothing. A name already taken or a server out of reach SHALL be said, the field keeping what was typed. « Annuler » SHALL send nothing and show the name again. While a name is changed, a finger SHALL not take the card (RG-09, RG-52, RG-72, RG-74, RG-97).

#### Scenario: A name changed on the card is sent once with its acceptance
- **GIVEN** the card of the proposed category Kubernetes, id 7
- **WHEN** its name is touched, « Conteneurs » typed in its place and « Accepter » pressed, the server answering `200`
- **THEN** no prompt was opened, the server received once `PATCH /api/categories/7` with the body `{"name":"Conteneurs","status":"active"}`, and the card shows « ✓ Renommée et acceptée » and « Kubernetes → Conteneurs »

#### Scenario: The name left as it was accepts only
- **GIVEN** the card of the proposed type Guide vidéo
- **WHEN** « Renommer », then « Accepter » are pressed
- **THEN** no sentence about the AI was shown, and the server received the body `{"status":"active"}`

#### Scenario: Nothing is sent for a blank name nor after Annuler
- **GIVEN** the card of the proposed category Kubernetes, its name being changed
- **WHEN** the field is emptied and « Accepter » pressed, then « Annuler »
- **THEN** nothing was sent, and « Kubernetes » and its three gestures are shown

#### Scenario: A name too long is said under the field
- **GIVEN** the card of the proposed category Kubernetes, its name being changed
- **WHEN** 51 characters are typed and « Accepter » pressed
- **THEN** « 50 caractères au plus. » is under the field and said, and nothing is sent

#### Scenario: A name already taken keeps what was typed
- **GIVEN** the card of the proposed category Kubernetes, « Infra » typed
- **WHEN** « Accepter » is pressed and the server answers `409` `urn:hippo:problem:name-taken`
- **THEN** « Ce nom est déjà pris. Pour réunir les deux, fusionne-les. » is said, and the field still holds « Infra »

#### Scenario: A card whose name is changed is not taken by a finger
- **GIVEN** the card of a proposal, its name being changed
- **WHEN** a finger goes sideways on it, then « Annuler » is pressed
- **THEN** the card stayed, and can be taken again

### Requirement: Plus tard sends the card of an item to the bottom of the pile
Under the card of an item, « Plus tard » SHALL put it at the bottom of the pile and show the next one: the place shown and the number of cards do not change, and the row of categories neither. Come back in front, the card SHALL say « Remise à plus tard », and VoiceOver SHALL read it. The message « Remise en bas de la pile. » SHALL offer « Annuler », which does what « Précédente » does; it SHALL leave as soon as anything else is done to a card. « Plus tard », « Corriger » and « Bien rangé » SHALL stand at the bottom of the screen in this order, the first two with an icon over their word in one pill. Putting a card off MUST NOT send, queue nor keep anything. No swipe does it. The card of a proposal keeps its own « Plus tard », which passes it (RG-71, RG-73, RG-148, ADR-0057).

#### Scenario: A card put off comes back after the others
- **GIVEN** a review of Helm, Tarte tatin and Vélo
- **WHEN** « Plus tard » is pressed on Helm, then « Bien rangé » on the two others
- **THEN** Tarte tatin was shown with « 1 sur 3 », then Vélo with « 2 sur 3 », then Helm with « 3 sur 3 » and « Remise à plus tard », and the server received nothing but the review and its sync

#### Scenario: Annuler of the message brings the card put off back
- **GIVEN** Helm just put off, Tarte tatin being shown
- **WHEN** « Annuler » is pressed in « Remise en bas de la pile. »
- **THEN** Helm is shown again with « 1 sur 3 », without « Remise à plus tard »

#### Scenario: The message of a card put off leaves with the next gesture
- **GIVEN** Helm just put off, and its message shown
- **WHEN** « Bien rangé » is pressed on Tarte tatin
- **THEN** « Remise en bas de la pile. » is no longer shown

#### Scenario: A card put off is passed as any other
- **GIVEN** Helm, in Tech, put off, then in front again
- **WHEN** « Bien rangé » is pressed
- **THEN** its card goes to Tech, and « Tout est vu » is shown after the last card

#### Scenario: The three gestures stand under the card of an item
- **WHEN** the card of an item is shown, then the one of an untreated proposal
- **THEN** « Plus tard », « Corriger » and « Bien rangé » are under the first, in this order, each with its icon, and « Plus tard » alone under the second

### Requirement: The pile steps aside to let a card go under it
As a card is put off, the pile SHALL step aside to the right, smaller, its first four cards seen one behind the other, each with an edge in the colour of its category; the card SHALL be drawn out on the left, whole and marked « Remise à plus tard », then go in under the others, which move up by one place, and the pile SHALL come back to its place: in about eight tenths of a second, and in about two thirds of it when another card was put off less than four seconds before. « Précédente » SHALL play it the other way round, in about six tenths of a second. The buttons SHALL answer from the start, whatever moves; the cards take no finger until the pile is back. Whatever stops the movement, the cards SHALL end at their place (RG-148, ADR-0051).

#### Scenario: The card is drawn out, then goes under the others
- **GIVEN** a review of five items, with the real engine of the movements
- **WHEN** « Plus tard » is pressed
- **THEN** the first card is over the others and on the left of the pile half-way, under them at the end, the second is in front at its full size and place, and nothing is left drawn of the first one

#### Scenario: A pile of two exchanges its cards
- **GIVEN** a review of two items
- **WHEN** « Plus tard » is pressed
- **THEN** at the end the second card is in front, and the first one behind it, at the place of the next card

#### Scenario: The buttons answer while the pile moves
- **GIVEN** a card just put off, the pile being aside
- **WHEN** « Bien rangé » is pressed
- **THEN** the card in front is passed at once, « 2 sur 5 », and every card ends at its place

#### Scenario: A second card put off soon after goes faster
- **GIVEN** a card put off, and the pile back at its place
- **WHEN** another card is put off two seconds later, then another one five seconds after that
- **THEN** the second movement is shorter than the first, and the third as long as the first

### Requirement: What was put off twice waits for the last page, which offers to keep it
A card put off again once it came back, or put off when no other card is left in the pile, SHALL be laid aside: it leaves by the top, « Mise de côté jusqu'à la fin. » is said when other cards are left, and it comes back no more by itself. After the last card, when at least one was laid aside, the last page SHALL say « Une fiche t'attend » or « 2 fiches t'attendent » in place of « Tout est vu », that they stay in the review and will be found tomorrow with those of the night, and how many proposals are left untreated; it SHALL offer « Garder pour demain », first, which closes the review and sends nothing, and « Terminer quand même », which completes it as « Terminer » does, everything counted as right. It is the last page in everything else (RG-71, RG-73, RG-148).

#### Scenario: A card put off twice is laid aside
- **GIVEN** a review of Helm and Tarte tatin, Helm put off, then Tarte tatin passed
- **WHEN** « Plus tard » is pressed on Helm
- **THEN** « Une fiche t'attend » is shown, with « Garder pour demain » and « Terminer quand même », and neither « Tout est vu » nor « Terminer la revue »

#### Scenario: The only card left is laid aside at once
- **GIVEN** a review of one item
- **WHEN** « Plus tard » is pressed
- **THEN** « Une fiche t'attend » is shown

#### Scenario: Two cards laid aside are counted
- **GIVEN** a review of Helm, Tarte tatin and Vélo, and one untreated proposal passed
- **WHEN** Vélo is passed, and the two others put off twice
- **THEN** « Mise de côté jusqu'à la fin. » was said for the first one only, and « 2 fiches t'attendent » is shown with « 1 proposition non traitée reviendra à la prochaine revue. »

#### Scenario: Garder pour demain leaves the review as it is
- **GIVEN** a review of three items, two passed and one laid aside
- **WHEN** « Garder pour demain » is pressed, then the review opened again
- **THEN** Aujourd'hui was shown with « Faire la revue », the server received no completion, and « 3 sur 3 » is shown on the item laid aside

#### Scenario: Terminer quand même completes the review
- **GIVEN** the last page saying « Une fiche t'attend »
- **WHEN** « Terminer quand même » is pressed
- **THEN** the server received one completion with the `reviewed_until` it had answered, and Aujourd'hui is shown

#### Scenario: The list holds what was laid aside
- **GIVEN** the last page saying « Une fiche t'attend »
- **WHEN** « Liste » is pressed, then « Cartes »
- **THEN** the item was in the list, and « Une fiche t'attend » is shown again

### Requirement: An item that leaves the review while it is open takes its card away
An item deleted while the review is open SHALL leave it: no card, no row of the list, and one less in the number of cards and in the count of items filed. So SHALL an item asked to be analysed again tonight, which the next review brings back. Done from the fiche of its card, its card SHALL still be the one shown until the fiche is closed, with what it said, then leave by itself: deleted, it dissolves where it is; to be analysed again, it rises and leaves by the top, and « Analyse cette nuit. Elle reviendra demain. » is said. A card already passed, put off or laid aside SHALL leave in the same way, unseen. A deletion or an analysis the server did not accept MUST NOT take anything away. When nothing is left, the last page SHALL be shown (RG-33, RG-70, RG-148).

#### Scenario: An item deleted from its fiche has no card any more
- **GIVEN** a review of Helm, Tarte tatin and Vélo, and the fiche of Helm opened from its card
- **WHEN** « Supprimer » is chosen and confirmed, and the server answers `204`
- **THEN** the review is shown on Tarte tatin with « 1 sur 2 », « 2 éléments rangés » is said, « Précédente » is disabled, and Helm is not in the list

#### Scenario: The card of a deleted item stays until its fiche is closed
- **GIVEN** the fiche of Helm opened from its card, and « Supprimer » just answered
- **WHEN** the fiche starts to close
- **THEN** the card of Helm is still shown with the essential of its fiche, then leaves once the fiche is closed, or within a second when iOS does not tell it

#### Scenario: An item deleted from the list leaves the list and the cards
- **GIVEN** the list of a review of three items, the first two passed
- **WHEN** the first one is opened, deleted, and « Cartes » pressed
- **THEN** its row was gone, and « 2 sur 2 » is shown on the third item

#### Scenario: An item laid aside then deleted no longer waits
- **GIVEN** a review of one item, laid aside, opened from the list
- **WHEN** it is deleted, and « Cartes » pressed
- **THEN** « Tout est vu » is shown, and « fiche t'attend » nowhere

#### Scenario: A deletion refused keeps the card
- **GIVEN** the fiche of Helm opened from its card
- **WHEN** « Supprimer » is confirmed, the server answers `500`, and the user goes back
- **THEN** the card of Helm is shown with « 1 sur 3 »

#### Scenario: Réanalyser cette nuit takes the card out of the review
- **GIVEN** a review of three items, and the fiche of Helm opened from its card
- **WHEN** « Réanalyser cette nuit » is chosen and the server accepts it
- **THEN** the review is shown on the next card with « 1 sur 2 », « Analyse cette nuit. Elle reviendra demain. » is said, and the server received one retry and no completion

#### Scenario: The only item of a review deleted leaves the last page
- **GIVEN** a review of one item, and its fiche opened from its card
- **WHEN** it is deleted
- **THEN** « Tout est vu » is shown, and « Terminer la revue » completes the review

### Requirement: The night of the review has the moon of the evening
The sky of the night that ends the review SHALL hold the moon in the phase it has then, with its name under it, « Dernier quartier ». VoiceOver SHALL read the name. It SHALL cover neither the mascot nor a text, at any text size, and SHALL NOT move by itself.

#### Scenario: The review ends under the moon of the evening
- **GIVEN** a review completed on 30 December 2026 at 21:00
- **WHEN** the night has risen
- **THEN** a moon half lit is in its sky, with « Dernier quartier » under it, read by VoiceOver
