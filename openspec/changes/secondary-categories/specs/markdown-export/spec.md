## MODIFIED Requirements

### Requirement: Each item is in the folder of its category
An item's file SHALL be, once, in the folder of its main category under the root folder, nested as the categories are, whatever the depth (`<root category>/<sub-category>/…/`), for an active or a proposed category alike. An item without a category, or whose category no longer exists, SHALL be in the folder `À trier/` (RG-50, RG-51, RG-91).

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

#### Scenario: An item in several categories has one file
- **GIVEN** an item in « IA », and in « Infra » as another category
- **WHEN** the user exports
- **THEN** its file is under `IA/`, and the archive holds no other file of this item

### Requirement: The front matter holds the item's fields and nothing else
An item's file SHALL start with a YAML front matter holding, in this order: `title`, `url` (when the item has one), `type` (content type name) and `type_key` (when it has one), `category` (the category names, root first, as written; empty in À trier), `other_categories` (the path of each other category, « Racine › Sous-catégorie », in the order of the category ids, only when there is one), `tags` (the live tag names), `captured_at`, `analyzed_at` (when analysed), `id` and `private`. Dates SHALL be ISO 8601 UTC (RG-91).

#### Scenario: An analysed link has every field
- **GIVEN** an analysed link in « Java/Spring », content type « Article tech » (`tech_article`), tags `spring-boot` and `java`
- **WHEN** the user exports
- **THEN** its front matter holds exactly `title`, `url`, `type: "Article tech"`, `type_key: "tech_article"`, `category` with `"Java"` and `"Spring"`, both tags, `captured_at`, `analyzed_at`, `id` and `private: false`

#### Scenario: A waiting note has no url, type nor analysis date
- **GIVEN** a note waiting for its analysis, without category
- **WHEN** the user exports
- **THEN** its front matter has no `url`, no `type`, no `type_key` and no `analyzed_at`, and `category` is an empty list

#### Scenario: A front matter value cannot break the YAML
- **GIVEN** an item titled `Spring: "le" guide` followed by a line break and the line `---`
- **WHEN** the user exports
- **THEN** its front matter parses as YAML and `title` reads back exactly as the item's title

#### Scenario: The other categories are in the front matter
- **GIVEN** an item in « IA », and in « Infra » and « Modèles », under « IA », as other categories
- **WHEN** the user exports
- **THEN** its front matter has `category` with `"IA"`, then `other_categories` with `"Infra"` and `"IA › Modèles"`, in the order of the category ids, then `tags`
