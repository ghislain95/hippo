## MODIFIED Requirements

### Requirement: Each listed entry is an item summary
Each entry of a page SHALL be an `ItemSummary`: the item's content type key, category id, the ids of its other categories and those of its live tags in ascending order, never its extracted content, fiche nor capture note (RG-79, ADR-0035).

#### Scenario: A listed item carries its classification
- **GIVEN** an analysed item of the user of type `tip`, in a category, with the tags `go` and `testing`, the second tag `golang` of the item being deleted
- **WHEN** the user lists the items
- **THEN** the entry has `content_type` `tip`, its `category_id`, `tag_ids` holding the ids of `go` and `testing` in ascending order, and no `fiche`, `user_note` nor `content_text` member

#### Scenario: An item not analysed yet is listed without classification
- **GIVEN** a queued item of the user
- **WHEN** the user lists the items
- **THEN** its entry has `content_type` null, `category_id` null, `secondary_category_ids` `[]` and `tag_ids` `[]`

### Requirement: Filters select the user's items and combine
`type` (key), `category` (with every category below it, an item being in each of its categories, the main one and the others), `tag` (every one required), `status`, `read_status`, `pinned=true` and `unsorted=true` (no category, À trier) SHALL each restrict the page and SHALL combine with each other and with `q`. `pinned=false` and `unsorted=false` SHALL filter nothing (RG-13, RG-50, RG-77, RG-96).

#### Scenario: Filter by content type
- **GIVEN** an item of type `recipe` and an item of type `tip` of the user
- **WHEN** the user lists the items with `type=recipe`
- **THEN** only the `recipe` item is in the page

#### Scenario: Filter by category includes its subcategories
- **GIVEN** a root category `Cuisine` with a subcategory `Desserts`, an item in each, and an item in another category
- **WHEN** the user lists the items with `category` set to the id of `Cuisine`
- **THEN** the items of `Cuisine` and `Desserts` are in the page, not the third one

#### Scenario: Filter by a subcategory lists only its items
- **GIVEN** a root category `Cuisine` with a subcategory `Desserts`, an item in each
- **WHEN** the user lists the items with `category` set to the id of `Desserts`
- **THEN** only the item of `Desserts` is in the page

#### Scenario: Filter by several tags requires every tag
- **GIVEN** an item with the tags `go` and `testing`, and an item with the tag `go` only
- **WHEN** the user lists the items with `tag` set to the ids of `go` and `testing`
- **THEN** only the first item is in the page

#### Scenario: Filter by processing status
- **GIVEN** a `queued` item and an `analyzed` item of the user
- **WHEN** the user lists the items with `status=analyzed`
- **THEN** only the `analyzed` item is in the page

#### Scenario: Filter by reading status
- **GIVEN** an item `to_read` and an item `read` of the user
- **WHEN** the user lists the items with `read_status=read`
- **THEN** only the `read` item is in the page

#### Scenario: Pinned items only
- **GIVEN** a pinned item and an item not pinned of the user
- **WHEN** the user lists the items with `pinned=true`
- **THEN** only the pinned item is in the page

#### Scenario: pinned=false and unsorted=false filter nothing
- **GIVEN** a pinned item in a category and an item without category, not pinned
- **WHEN** the user lists the items with `pinned=false&unsorted=false`
- **THEN** both items are in the page

#### Scenario: À trier lists the items without category
- **GIVEN** an item in a category and a private item without category
- **WHEN** the user lists the items with `unsorted=true`
- **THEN** only the item without category is in the page

#### Scenario: À trier with a category answers an empty page
- **GIVEN** an item without category and an item in a category `C`
- **WHEN** the user lists the items with `unsorted=true` and `category` set to the id of `C`
- **THEN** the answer is `200` with no item and `next_cursor` null

#### Scenario: Filters combine with each other and with the search
- **GIVEN** in the category `Cuisine`: a pinned `recipe` item about a tarte, a pinned `tip` item about a tarte, a `recipe` item about a tarte not pinned, and a pinned `recipe` item about a soupe
- **WHEN** the user lists the items with `category` set to `Cuisine`, `type=recipe`, `pinned=true` and `q=tarte`
- **THEN** only the pinned `recipe` item about a tarte is in the page

#### Scenario: Filter by category includes every level below
- **GIVEN** « Tech » holding « Dev », which holds « Java & Spring », an item in each, and an item in « Cuisine »
- **WHEN** the user lists the items with `category` set to the id of « Tech », then of « Dev »
- **THEN** the first page holds the three items of « Tech », the second those of « Dev » and « Java & Spring » only

#### Scenario: Filter by category finds the items it is another category of
- **GIVEN** « Tech » holding « Infra », an item in « IA » and in « Infra » as another category, and an item in « IA » only
- **WHEN** the user lists the items with `category` set to « Infra », then « Tech », then « IA »
- **THEN** the first two pages hold the first item, once each, with `category_id` « IA », and the third holds both
