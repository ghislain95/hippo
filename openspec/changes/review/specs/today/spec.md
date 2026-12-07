## ADDED Requirements

### Requirement: « Revue de la nuit » shows what the AI filed since the last review
Aujourd'hui SHALL show first, above « Reprendre la lecture », a block « Revue de la nuit » read from the copy only, when at least one item of the copy was analysed after the review date of the copy, or any item was analysed when that date is null. It SHALL count those items and the proposed categories and types of the copy; it MUST be absent when no such item exists, even with proposals left, and while the copy does not know the review date (RG-70, RG-73, RG-97, RG-100).

#### Scenario: The block counts the items filed and the proposals
- **GIVEN** a copy whose review date is 4 December 2026 at 08:12, six items analysed after it, one item analysed before it, a proposed category and a proposed content type
- **WHEN** Aujourd'hui is shown
- **THEN** « Revue de la nuit » and « 6 éléments rangés · 1 catégorie et 1 type proposés » are visible, above « Reprendre la lecture »

#### Scenario: The counts agree in number
- **GIVEN** copies holding, in turn: one item analysed since the review and no proposal; two items and two proposed categories; one item and one proposed type; three items, one proposed category and two proposed types
- **WHEN** Aujourd'hui is shown on each
- **THEN** the block says « 1 élément rangé », « 2 éléments rangés · 2 catégories proposées », « 1 élément rangé · 1 type proposé », « 3 éléments rangés · 1 catégorie et 2 types proposés »

#### Scenario: Before any review every analysed item counts
- **GIVEN** a copy whose last page answered `last_review_at` null, with two analysed items and one item never analysed
- **WHEN** Aujourd'hui is shown
- **THEN** the block says « 2 éléments rangés »

#### Scenario: Proposals alone show no block
- **GIVEN** a copy whose items were all analysed before its review date, and a proposed category
- **WHEN** Aujourd'hui is shown
- **THEN** « Revue de la nuit » is absent

#### Scenario: An item analysed at the very instant of the review date does not count
- **GIVEN** a copy whose last page answered `last_review_at` `2026-12-07T02:01:00.1Z`, and an item whose `analyzed_at` is `2026-12-07T02:01:00.100Z`
- **WHEN** Aujourd'hui is shown
- **THEN** « Revue de la nuit » is absent

#### Scenario: A private item that kept its result counts
- **GIVEN** a copy with one private item analysed since the review date
- **WHEN** Aujourd'hui is shown
- **THEN** the block says « 1 élément rangé »

#### Scenario: A copy that does not know the review date shows no block
- **GIVEN** a copy filled by a server whose last page has no `last_review_at` member, with analysed items
- **WHEN** Aujourd'hui is shown
- **THEN** « Revue de la nuit » is absent

#### Scenario: The block is shown offline
- **GIVEN** a copy with an item analysed since the review date, and a server that does not answer
- **WHEN** Aujourd'hui is shown
- **THEN** the block is visible and the line starts with « Hors ligne »

#### Scenario: A sync that brings only a later review date removes the block
- **GIVEN** Aujourd'hui showing the block for two items analysed at 02:00 and 02:01
- **WHEN** a sync answers one empty last page with `last_review_at` 02:01
- **THEN** « Revue de la nuit » is absent

#### Scenario: A sync that brings an earlier review date shows the block again
- **GIVEN** a copy whose review date is 02:01 and an item analysed at 02:00, without block
- **WHEN** a sync answers one empty last page with `last_review_at` 01:00
- **THEN** the block says « 1 élément rangé »

### Requirement: The block opens the review
Pressing the « Revue de la nuit » block SHALL open the review screen in the Aujourd'hui tab; the block SHALL be one button whose accessibility label says its title and counts (RG-70).

#### Scenario: The block is a button that opens the review
- **GIVEN** a copy with six items analysed since the review date, one proposed category and one proposed type
- **WHEN** the block is read by its role and pressed
- **THEN** it is a button labelled « Revue de la nuit, 6 éléments rangés, 1 catégorie et 1 type proposés », and the review screen is shown in the Aujourd'hui tab

## MODIFIED Requirements

### Requirement: Nothing to read is said without filling
With a copy and neither « Reprendre la lecture » nor « À lire », Aujourd'hui SHALL show « Rien à lire » and « Partage un lien, un texte ou une image depuis n'importe quelle appli. Hippo le range dans la nuit. », below the « Revue de la nuit » block when it is shown (RG-01, RG-100).

#### Scenario: Nothing to read
- **GIVEN** a copy synced without any item
- **WHEN** Aujourd'hui is shown
- **THEN** « Rien à lire » and the capture explanation are visible

#### Scenario: Nothing to read under the review block
- **GIVEN** a copy whose only item is read and was analysed since the review date
- **WHEN** Aujourd'hui is shown
- **THEN** the « Revue de la nuit » block is visible, then « Rien à lire »
