## ADDED Requirements

### Requirement: The editions of an older copy are asked again
A copy of the former version SHALL be migrated with its library, its sync token and its editions kept, and the next sync SHALL ask each edition again, for what each article says of the AI. An edition answered without it, by a server older than the app, SHALL still be shown (RG-97, RG-122, RG-124).

#### Scenario: A copy of the former version gets its editions again
- **GIVEN** a copy of schema version 3 with an item, its sync token and an edition read
- **WHEN** the app opens it without network, then syncs
- **THEN** the item and the edition were shown without network, the sync went on from its token, and the edition is held again, still read, with the marks of its articles
