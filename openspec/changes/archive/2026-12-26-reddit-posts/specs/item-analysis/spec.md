# item-analysis

## ADDED Requirements

### Requirement: A title Hippo wrote is not sent as an original title
The `<element>` block of a post of Reddit SHALL have no `titre_original` while its title is the one its captured address gave, short title or name Hippo made (« Publication dans r/<community> », « Publication de u/<name> », « Publication Reddit »), nor while it is the host name: `url` and `site` already say what the address holds. A short title read in a redirect, the one of a short address or of a link that leads to the post, SHALL be sent as `titre_original` (RG-26, RG-37, RG-154).

#### Scenario: A post of Reddit without a title of its own
- **GIVEN** `extracted` public posts of Reddit: one captured by its long address, one by a short address whose redirect gave nothing
- **WHEN** the pass runs
- **THEN** the `<element>` block of each has `url:`, `site: Reddit · r/example` and `extraction: repli sur les métadonnées`, and no `titre_original`

#### Scenario: A post of Reddit named by its redirect
- **GIVEN** an `extracted` public post captured by a short address whose redirect gave a short title
- **WHEN** the pass runs
- **THEN** its `<element>` block has that short title as `titre_original`
