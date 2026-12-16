# Spec Delta

## MODIFIED Requirements

### Requirement: Each user has the starting sources
When the reading is turned on, the service SHALL give each user the sources of the starting list, all active, each with its name, its media, its section (general news or tech watch), its address and whether it is link-only. The list SHALL own those five facts at every start; whether a source is active SHALL stay as the user's data holds it. A source gone from the list SHALL become inactive, its articles kept (RG-110, RG-90).

#### Scenario: The first start gives the starting sources
- **GIVEN** a user without any source
- **WHEN** the service starts with its real starting list
- **THEN** the user has 44 active sources, 16 of general news and 28 of tech watch, 7 of them link-only, and the two sources of the BBC have the same media

#### Scenario: A restart neither duplicates nor reactivates a source
- **GIVEN** a user who has the starting sources, one of them made inactive
- **WHEN** the service restarts
- **THEN** the user has the same sources, and that one is still inactive

#### Scenario: A new address in the starting list replaces the old one
- **GIVEN** a source already read, whose site gave a validator for conditional requests, and which is failing
- **WHEN** the service restarts with another address for that source
- **THEN** the next reading asks the new address, at once and without the old validator, the source is no longer failing, and its articles are still there

#### Scenario: A source gone from the starting list is no longer read
- **GIVEN** a source with one article
- **WHEN** the service restarts with a starting list without that source, and a reading time comes
- **THEN** its site receives no request, and its article is still there
