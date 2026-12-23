# item-fiche

## ADDED Requirements

### Requirement: The fiche shows what the other fiches bring
Below its template and « Lu ✓ », apart from what comes from its own source, the fiche of a linked item SHALL show the heading « Dans tes autres fiches », the words « Lien trouvé et phrase écrite par l'IA » (« Liens trouvés et phrases écrites par l'IA » from two), then for each link the sentence and the title of the other fiche: « Complétée par « … » » when the other is newer, « Complète « … » » when it is older. Beyond three, the first three SHALL show and « Voir les N autres » (« Voir l'autre lien » for one) the rest. Without link nothing SHALL show (RG-144, RG-145).

#### Scenario: The older fiche shows what the newer one brings
- **GIVEN** the fiche of « Installer Orane », linked to the newer « Orane sur un NAS » with « Donne la commande de sauvegarde. »
- **WHEN** it is opened
- **THEN** « Dans tes autres fiches », « Lien trouvé et phrase écrite par l'IA », « Donne la commande de sauvegarde. » and « Complétée par « Orane sur un NAS » » are visible below the template

#### Scenario: The newer fiche shows the older one
- **GIVEN** the same link
- **WHEN** the fiche of « Orane sur un NAS » is opened
- **THEN** « Donne la commande de sauvegarde. » and « Complète « Installer Orane » » are visible

#### Scenario: More than three links are folded
- **GIVEN** an item with five links
- **WHEN** its fiche is opened, then « Voir les 2 autres » pressed
- **THEN** three links are visible, then the five

#### Scenario: An item without link shows no block
- **WHEN** the fiche of an item without link is opened
- **THEN** « Dans tes autres fiches » is not shown

#### Scenario: An item of an older server or copy shows no block
- **GIVEN** an item of the copy without the `related` member
- **WHEN** its fiche is opened
- **THEN** the fiche is shown whole, without the block

#### Scenario: A link to an item that is not in the copy is not shown
- **GIVEN** an item with two links, one of them to an item the copy does not hold
- **WHEN** its fiche is opened
- **THEN** one link is visible, and nothing says that another is missing

#### Scenario: A link follows the title of its fiche
- **GIVEN** a link to an item whose title then changes in the copy
- **WHEN** the fiche is opened
- **THEN** the link shows the new title

### Requirement: A link opens the other fiche
Pressing a link SHALL open the other fiche from the copy, also offline, and going back SHALL show the first fiche where it was left. VoiceOver SHALL read a link as one button, the relation and the title, then the sentence (RG-97, RG-102, RG-145).

#### Scenario: A link opens its fiche offline
- **GIVEN** the sync state offline and two linked items in the copy
- **WHEN** the link is pressed
- **THEN** the other fiche is shown

#### Scenario: A link is read as one button
- **WHEN** the fiche of « Installer Orane » of the scenarios above is read by VoiceOver
- **THEN** a button is named « Complétée par Orane sur un NAS. Donne la commande de sauvegarde. »

### Requirement: The links move nothing in the fiche
A link that comes, changes or leaves while the fiche is open SHALL NOT move the text being read, the reading position nor the read status, which are measured on the template only (RG-75, RG-76, RG-144).

#### Scenario: A link that comes while reading moves nothing
- **GIVEN** a fiche open and read to its middle
- **WHEN** a sync brings a link
- **THEN** the block is there below the template, and the position shown, the scroll offset and the read status are unchanged

### Requirement: A link is removed from the fiche, with the network
Each link SHALL have a button « Retirer », named « Retirer le lien avec … » for VoiceOver, which asks « Retirer ce lien ? » with « Les deux fiches restent. Hippo ne les reliera plus, même après une nouvelle analyse. ». Once the server answered `204` or `404` the link SHALL leave the fiche and a sync be asked; without answer nothing changes and it is said. Offline the button SHALL be disabled with « Disponible avec le réseau » (RG-102, RG-144).

#### Scenario: A confirmed removal takes the link away
- **GIVEN** the fiche of a linked item and a server that answers `204`
- **WHEN** « Retirer » is pressed, then « Retirer » in the confirmation
- **THEN** the server received `DELETE /api/items/{item_id}/related/{other_id}`, and the link is no longer shown before any sync

#### Scenario: Annuler keeps the link
- **WHEN** « Retirer » is pressed, then « Annuler »
- **THEN** no request was sent and the link is still shown

#### Scenario: A link already gone leaves without a message
- **GIVEN** a server that answers `404`
- **WHEN** the removal is confirmed
- **THEN** the link is no longer shown, no error is said, and a sync is asked

#### Scenario: A removal without answer is said
- **GIVEN** a server that does not answer
- **WHEN** the removal is confirmed
- **THEN** « Retrait impossible : serveur injoignable. Réessaie avec le réseau. » is shown and the link is still shown

#### Scenario: Offline a link cannot be removed
- **GIVEN** the sync state offline
- **WHEN** the fiche of a linked item is opened
- **THEN** its links are visible, and « Retirer » is disabled with « Disponible avec le réseau »

#### Scenario: The links log nothing
- **WHEN** the fiche of a linked item is opened, a link pressed, then removed with a server that answers `500`
- **THEN** no console output holds a title nor the sentence
