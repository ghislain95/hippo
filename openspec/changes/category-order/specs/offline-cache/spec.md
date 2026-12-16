## ADDED Requirements

### Requirement: The copy gives the categories in the order of the user
The copy SHALL give the categories of one parent, and the roots, in this order: those with a position first, by position, then the others by name in French order, accents and case aside. A category stored without a position, by a server or an app older than the positions, has none (RG-97, RG-132).

#### Scenario: Arranged siblings come first, then the others by name
- **GIVEN** under Tech, IA at the position 1, Dev at the position 2, then Zéro déchet, Écologie and Cloud without any
- **WHEN** the categories are read
- **THEN** they are, under Tech, IA, Dev, Cloud, Écologie, Zéro déchet

#### Scenario: Siblings never arranged come by name whatever the others do
- **GIVEN** the roots Tech and Cuisine arranged in that order, and Java and Go under Tech without a position
- **WHEN** the categories are read
- **THEN** they are Tech, Go, Java, then Cuisine

#### Scenario: A copy filled before the positions keeps its order
- **GIVEN** a copy whose categories were stored without the member `position`
- **WHEN** the categories are read, then a sync answers one of them with the position 1
- **THEN** they come by name, then that one first

#### Scenario: Positions half received still give every category
- **GIVEN** three roots arranged, and a sync cut after the page that gives the last one the position of the first
- **WHEN** the categories are read
- **THEN** the three are given once each, the two of the same position by name
