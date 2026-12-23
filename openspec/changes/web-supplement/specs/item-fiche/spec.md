# item-fiche

## ADDED Requirements

### Requirement: The fiche shows what was found on the web, apart
Below its template and « Lu ✓ », before « Dans tes autres fiches », the fiche of an item with a supplement SHALL show the heading « Trouvé sur le web », the words « Recherché et écrit par l'IA le … » with the date of the search in full, then each sentence, followed by « Source : » or « Sources : » and the name of each site, with its rank when several pages of a sentence are on the same site. Without supplement nothing SHALL show, neither a waiting state nor a failure (RG-143, RG-145).

#### Scenario: A supplement is shown below the fiche
- **GIVEN** an item with a supplement of 22 December 2026: « Orane est sous licence MIT. », cited from `orane.example`
- **WHEN** its fiche is opened
- **THEN** « Trouvé sur le web », « Recherché et écrit par l'IA le 22 décembre 2026 », « Orane est sous licence MIT. » and « Source : orane.example » are visible below the template

#### Scenario: A sentence with several pages names them all
- **GIVEN** a sentence cited from `orane.example` and `tyl.example`
- **WHEN** the fiche is opened
- **THEN** « Sources : », `orane.example` and `tyl.example` are visible under it

#### Scenario: Two pages of the same site are told apart
- **GIVEN** a sentence cited from two pages of `orane.example` and one of `tyl.example`
- **WHEN** the fiche is opened
- **THEN** « orane.example (1) », « orane.example (2) » and « tyl.example » are visible, and VoiceOver reads the second as « Source : orane.example, page 2 sur 2, ouvre le navigateur »

#### Scenario: The web comes before the other fiches
- **GIVEN** an item with a supplement and a link to another fiche
- **WHEN** its fiche is opened
- **THEN** the order is the template, « Trouvé sur le web », « Dans tes autres fiches », then the annotations

#### Scenario: An item without supplement shows no block
- **GIVEN** two items, one without supplement and one of an older server or copy, without the `web_supplement` member
- **WHEN** their fiches are opened
- **THEN** both are shown whole, without « Trouvé sur le web »

#### Scenario: An item without fiche shows no supplement
- **GIVEN** an item with a supplement and without fiche
- **WHEN** it is opened
- **THEN** « Trouvé sur le web » is not shown

#### Scenario: A private item shows the supplement it has
- **GIVEN** a private item with a supplement
- **WHEN** its fiche is opened
- **THEN** the supplement is visible

### Requirement: A site opens its page
Pressing the name of a site SHALL open the cited page outside the app, whatever the sync state, and SHALL say « Impossible d'ouvrir le lien. » when it cannot. VoiceOver SHALL read the heading as a heading, each sentence, then each site as a link named « Source : orane.example, ouvre le navigateur » (RG-45, RG-145).

#### Scenario: A site opens its page
- **GIVEN** the sync state offline, and a sentence cited from `https://orane.example/licence`
- **WHEN** « orane.example » is pressed
- **THEN** the iPhone is asked to open `https://orane.example/licence`

#### Scenario: A page that cannot be opened is said
- **GIVEN** an iPhone that refuses to open the address
- **WHEN** the site is pressed
- **THEN** « Impossible d'ouvrir le lien. » is visible

#### Scenario: An address that is not a web page is not opened
- **GIVEN** a supplement of a faulty server whose address is `javascript:alert(1)`
- **WHEN** the fiche is opened
- **THEN** the sentence is visible, the site is named without a link, and nothing can be opened

#### Scenario: A site is read as a link
- **WHEN** the fiche of the first scenario is read by VoiceOver
- **THEN** a link is named « Source : orane.example, ouvre le navigateur »

### Requirement: The supplement moves nothing in the fiche
A supplement that comes, changes or leaves while the fiche is open SHALL NOT move the text being read, the reading position nor the read status, which are measured on the template only (RG-75, RG-76, RG-143).

#### Scenario: A supplement that comes while reading moves nothing
- **GIVEN** a fiche open and read to its middle
- **WHEN** a sync brings a supplement
- **THEN** the block is there below the template, and the position shown, the scroll offset and the read status are unchanged

### Requirement: The supplement is removed from the fiche, with the network
The block SHALL have one button « Retirer », named « Retirer ce qui a été trouvé sur le web » for VoiceOver, which asks « Retirer ce qui a été trouvé sur le web ? » with « La fiche reste. Hippo ne cherchera plus sur internet pour cet élément, même après une nouvelle analyse. ». Once the server answered `204` or `404` the block SHALL leave the fiche and a sync be asked; without answer nothing changes and it is said. Offline the button SHALL be disabled with « Disponible avec le réseau » (RG-102, RG-143).

#### Scenario: A confirmed removal takes the supplement away
- **GIVEN** the fiche of an item with a supplement, and a server that answers `204`
- **WHEN** « Retirer » is pressed, then « Retirer » in the confirmation
- **THEN** the server received `DELETE /api/items/{item_id}/web-supplement`, and « Trouvé sur le web » is no longer shown before any sync

#### Scenario: Annuler keeps the supplement
- **WHEN** « Retirer » is pressed, then « Annuler »
- **THEN** no request was sent and the supplement is still shown

#### Scenario: A supplement already gone leaves without a message
- **GIVEN** a server that answers `404`
- **WHEN** the removal is confirmed
- **THEN** the supplement is no longer shown, no error is said, and a sync is asked

#### Scenario: A removal of the supplement without answer is said
- **GIVEN** a server that does not answer
- **WHEN** the removal is confirmed
- **THEN** « Retrait impossible : serveur injoignable. Réessaie avec le réseau. » is shown and the supplement is still shown

#### Scenario: Offline the supplement cannot be removed
- **GIVEN** the sync state offline
- **WHEN** the fiche of an item with a supplement is opened
- **THEN** the supplement is visible, and « Retirer » is disabled with « Disponible avec le réseau »

#### Scenario: The supplement logs nothing
- **WHEN** the fiche of an item with a supplement is opened, a site pressed, then the supplement removed with a server that answers `500`
- **THEN** no console output holds a sentence, an address nor the name of a site
