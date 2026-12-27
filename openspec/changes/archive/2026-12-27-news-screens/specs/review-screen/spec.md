# review-screen Delta

## ADDED Requirements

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

## MODIFIED Requirements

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
