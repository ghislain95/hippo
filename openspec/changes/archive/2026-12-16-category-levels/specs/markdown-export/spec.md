# markdown-export Specification (delta)

## MODIFIED Requirements

### Requirement: Each item is in the folder of its category
An item's file SHALL be in the folder of its category under the root folder, nested as the categories are, whatever the depth (`<root category>/<sub-category>/…/`), for an active or a proposed category alike. An item without a category, or whose category no longer exists, SHALL be in the folder `À trier/` (RG-50, RG-51, RG-91).

#### Scenario: An item in a sub-category is in its nested folder
- **GIVEN** an item in the sub-category « Spring » of the root category « Java »
- **WHEN** the user exports
- **THEN** its file is under `Java/Spring/`

#### Scenario: An item in a proposed category is in its folder
- **GIVEN** an item in the proposed root category « Jardinage »
- **WHEN** the user exports
- **THEN** its file is under `Jardinage/`

#### Scenario: An item without a category is in À trier
- **GIVEN** a private item that was never given a category
- **WHEN** the user exports
- **THEN** its file is under `À trier/`

#### Scenario: An item whose category is gone is in À trier
- **GIVEN** an item whose category row has been deleted (test fixture)
- **WHEN** the user exports
- **THEN** its file is under `À trier/` and the archive is complete

#### Scenario: An item at the fourth level is in its nested folder
- **GIVEN** an image item in « Spring Boot », under « Java », under « Dev », under « Tech »
- **WHEN** the user exports
- **THEN** its file is under `Tech/Dev/Java/Spring Boot/`, its front matter gives the four names, root first, and its image is embedded from `../../../../images/`
