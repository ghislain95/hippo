## ADDED Requirements

### Requirement: An immediate analysis refuses a link-only item
An immediate analysis of a link-only item SHALL answer `409 link-only-item`, checked right after the privacy: nothing is read, sent nor written (RG-33, RG-112, RG-125).

#### Scenario: A link-only item is refused before the budget
- **GIVEN** a link-only item of the user and a month's spend that reached `MONTHLY_BUDGET_USD`
- **WHEN** the user analyses it now
- **THEN** the answer is `409` with the problem type `urn:hippo:problem:link-only-item`, and the item is unchanged

#### Scenario: A private link-only item answers private first
- **GIVEN** a link-only item made private
- **WHEN** the user analyses it now
- **THEN** the answer is `409` with the problem type `urn:hippo:problem:private-item`
