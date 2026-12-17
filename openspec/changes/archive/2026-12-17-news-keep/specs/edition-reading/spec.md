## ADDED Requirements

### Requirement: Each article of an edition tells whether the AI is refused
Each article of an edition SHALL carry `link_only`: true when its source is link-only, when a link-only source announced the same page, or when its site refused the AI that morning (RG-112, RG-121, RG-122).

#### Scenario: The articles the AI could not read are marked
- **GIVEN** an edition written that morning with an article of a link-only source, one whose site refused the AI, and one the AI read
- **WHEN** the user reads the edition
- **THEN** the first two have `link_only` true and the third false

#### Scenario: The editions already kept are marked by their sources
- **GIVEN** an edition made before the update, with an article that a link-only source of the user announced, one of an ordinary source, and one that only another user's link-only source announced
- **WHEN** the service is updated and the user reads the edition
- **THEN** only the first has `link_only` true, and the day, the date it was made and the rest of the edition are unchanged
