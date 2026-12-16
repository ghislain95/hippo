# item-fiche Specification (delta)

## MODIFIED Requirements

### Requirement: The fiche shows what the item is
The fiche SHALL show, above its content, the category dot and the whole path of the category, from the root down (« Racine › Sous-catégorie »), when the copy holds the category, the title, the line « site · type · N min » without orphan separator, the tags by name, a pin when pinned and a lock when private, all as they stand with the pending writes (RG-11, RG-59, RG-77, RG-102).

#### Scenario: The header tells what the item is
- **GIVEN** a pinned link of spring.io in Dev › Java & Spring, of type Article technique, 8 minutes, tagged `java` and `spring-boot`, with the `tech_article` example fiche
- **WHEN** its fiche is opened
- **THEN** « Dev › Java & Spring », its title, « spring.io · Article technique · 8 min », `java`, `spring-boot` and « Épinglé » are visible

#### Scenario: A private item shows its lock
- **GIVEN** a private note with the `generic` example fiche
- **WHEN** its fiche is opened
- **THEN** « Privé » is visible next to its title

#### Scenario: The header shows the whole path of a category at any level
- **GIVEN** an item in Spring Boot, under Java & Spring, under Dev, under Tech
- **WHEN** its fiche is opened
- **THEN** « Tech › Dev › Java & Spring › Spring Boot » is visible
