# Delta for item-fiche

## MODIFIED Requirements

### Requirement: A filing made from the fiche can be undone
Once « Ranger » or the choice of the type is closed after a change, a message SHALL say what the item is now, « Rangé dans <main category>. » or « Dans À trier. » when its categories changed, followed by « Type : <type>. » when its type did, with « Annuler », which SHALL write back what it was just before the first change made in the sheet. An item that is no longer where the last change put it, moved from elsewhere or that change refused, SHALL get no message for it. A type given to an item that had none is said without « Annuler », or stays and is said to when « Annuler » brings back the categories. When one of the categories to bring back no longer exists, nothing SHALL be written for them and a message SHALL say it (RG-60, RG-74, RG-102).

#### Scenario: Annuler brings back every category
- **GIVEN** an item in IA, and in Infra as another category, both unchecked in « Ranger », then Cuisine checked, and the sheet closed
- **WHEN** « Annuler » is pressed in « Rangé dans Cuisine. »
- **THEN** the header shows IA and « Aussi dans Infra », and the last request received is `{"category_id":<IA>,"secondary_category_ids":[<Infra>]}`

#### Scenario: A filing that ends as it began says nothing
- **GIVEN** « Ranger » opened on an item in Dev
- **WHEN** Cuisine is checked, then unchecked, and the sheet closed
- **THEN** the item is in Dev only, and no message is shown

#### Scenario: An item moved from elsewhere after the last gesture is not said
- **GIVEN** « Ranger » opened on an item in IA, and Cuisine checked
- **WHEN** a sync brings the item moved to Maison, and the sheet is closed
- **THEN** no message is shown, the item is in Maison, and nothing else was sent

#### Scenario: Annuler brings back the type
- **GIVEN** an item of type Astuce given the type Tuto from the header
- **WHEN** « Annuler » is pressed in « Type : Tuto. »
- **THEN** the header shows « Astuce », and the last request received is `{"content_type":"tip"}`

#### Scenario: Annuler brings back the categories and the type
- **GIVEN** an item in Dev, of type Astuce, put in Cuisine only and given the type Tuto in one opening of « Ranger »
- **WHEN** « Annuler » is pressed in « Rangé dans Cuisine. Type : Tuto. »
- **THEN** the header shows Dev and « Astuce »

#### Scenario: A first type is said without Annuler
- **GIVEN** an item without type given the type Note from the header
- **WHEN** the message « Type : Note. » is shown
- **THEN** it has no « Annuler »

#### Scenario: Annuler brings back the categories and leaves a first type
- **GIVEN** an item in Dev, without type, put in Cuisine too and given the type Note in one opening of « Ranger »
- **WHEN** « Annuler » is pressed in « Rangé dans Dev. Type : Note. »
- **THEN** the item is in Dev only, « Le type reste : Note. » is said, and no write of the type was sent

#### Scenario: A category deleted meanwhile is not brought back
- **GIVEN** an item moved from IA to Cuisine in « Ranger », the sheet closed, then IA deleted from elsewhere and the copy synced
- **WHEN** « Annuler » is pressed
- **THEN** « Une de ces catégories n'existe plus. L'élément reste où il est. » is said, nothing is sent, and the header shows Cuisine

#### Scenario: A message stands above what floats over a fiche
- **GIVEN** a fiche with its button « Sommaire » at the bottom
- **WHEN** its item is filed from « Ranger », the sheet is closed, then the user goes back to the list
- **THEN** the message stands above the button as soon as it is shown, and above the tabs alone once on the list
