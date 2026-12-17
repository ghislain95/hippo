# news-edition Delta

## REMOVED Requirements

### Requirement: An edition stays apart from the items
**Reason**: its scenario « The API answers nothing of an edition » is no longer true: the edition now has routes of its own (`edition-reading`).
**Migration**: « An edition is never among the items », below, keeps every guarantee about the items. The test « The API answers nothing of an edition » takes the name of its new scenario, its checks unchanged.

## ADDED Requirements

### Requirement: An edition is never among the items
An edition SHALL be absent from the library, the search, the synchronisation of the items (`GET /api/sync`) and the export; only its own routes (`edition-reading`) SHALL answer it. The nightly analysis SHALL send nothing of it (RG-113, RG-124).

#### Scenario: The routes of the items answer nothing of an edition
- **GIVEN** a user with one item and one edition whose titles and sentences hold a word found nowhere else
- **WHEN** the user lists the items, searches that word, synchronises and exports
- **THEN** only the item is answered, and the word is in no answer nor in the archive

#### Scenario: The nightly analysis sends nothing of an edition
- **GIVEN** a user with one item waiting for its analysis and one edition
- **WHEN** the nightly analysis runs
- **THEN** the batch holds the item alone, and nothing of the edition
