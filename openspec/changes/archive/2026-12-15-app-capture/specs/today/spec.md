# Spec Delta

## ADDED Requirements

### Requirement: Aujourd'hui shows the captures to send first
While captures wait to be sent, Aujourd'hui SHALL show the « À envoyer » block (`capture-screen`) above « Revue de la nuit » and the reading blocks, even before the first sync; « Rien à lire » SHALL NOT depend on it (RG-06, RG-70).

#### Scenario: The captures come before the review
- **GIVEN** a copy whose review has items to show, and a link captured without network
- **WHEN** Aujourd'hui is shown
- **THEN** « À envoyer · 1 » is visible above « Revue de la nuit »

#### Scenario: A capture made before the first sync is shown
- **GIVEN** an app never synced and a server that does not answer
- **WHEN** a note is captured
- **THEN** Aujourd'hui shows « À envoyer · 1 » above the reason why it is empty

## MODIFIED Requirements

### Requirement: « Revue de la nuit » shows what the AI filed since the last review
Aujourd'hui SHALL show above « Reprendre la lecture », and under the captures to send when there are any, a block « Revue de la nuit » read from the copy only, when at least one item of the copy was analysed after the review date of the copy, or any item was analysed when that date is null. It SHALL count those items and the proposed categories and types of the copy; it MUST be absent when no such item exists, even with proposals left, and while the copy does not know the review date (RG-70, RG-73, RG-97, RG-100).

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
