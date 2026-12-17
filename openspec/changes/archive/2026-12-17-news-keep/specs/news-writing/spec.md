## ADDED Requirements

### Requirement: A morning without network marks no medium as refusing
When no site could be asked for its `robots.txt`, or the time of the edition was over before, the articles of the edition SHALL carry only the mark of their sources: nothing was learnt of their sites (RG-112, RG-116, RG-121).

#### Scenario: An edition made while the sites are unreachable marks the sources only
- **GIVEN** an article of a link-only source and one of an ordinary source, and no site that answers
- **WHEN** the edition is made without the AI
- **THEN** only the first is marked link-only in the edition
