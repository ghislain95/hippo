# Delta: offline-cache

## ADDED Requirements

### Requirement: A copy filled by an older app gains the covers it received
A copy filled by an app older than the covers SHALL give its lists the covers of the items it holds, as soon as the app of today opens it, without the network: the server never brings those items again. The copy SHALL keep its rows, its sync token and a full sync left interrupted (RG-97, RG-147).

#### Scenario: The lists of an older copy show the covers it received
- **GIVEN** two copies filled by an app older than the covers: one synced, with its token, holding an item answered with a cover, one with `cover` null and one without the member; the other cut after the first page of its first full sync, which held an item with a cover
- **WHEN** the app of today opens each, and the second one syncs
- **THEN** the lists of the first show that cover alone, before any sync, and its token is kept
- **AND** the second one resumes at its cursor, and its lists show the cover of its first page
