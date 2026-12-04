# Delta: item-deletion

## MODIFIED Requirements

### Requirement: Tombstones are purged after 30 days
At start-up and every night just before the nightly backup, every former tag name kept more than 30 days ago, then every tombstone of an item, category, content type or tag deleted more than 30 days ago SHALL be removed for good, unless another row still references it, as a merged category, type or tag does the one it was merged into. A younger one SHALL stay (RG-74, RG-79, ADR-0018, ADR-0035).

#### Scenario: A tombstone of 31 days is purged
- **GIVEN** an item of the user deleted 31 days ago and another deleted 29 days ago
- **WHEN** the purge runs
- **THEN** the first item no longer exists in the database, and the second is still a tombstone

#### Scenario: The purge runs before the nightly backup
- **GIVEN** an item of the user deleted 31 days ago
- **WHEN** the nightly backup runs
- **THEN** the copy of the database it writes no longer holds that item

#### Scenario: The purge runs at start-up
- **GIVEN** an item of the user deleted 31 days ago
- **WHEN** the service starts
- **THEN** the item no longer exists in the database

#### Scenario: A referenced category tombstone is kept
- **GIVEN** a category of the user deleted 31 days ago, still the parent of a live subcategory
- **WHEN** the purge runs
- **THEN** the category's tombstone is still there, and the subcategory is unchanged

#### Scenario: Merged categories are purged in their order
- **GIVEN** a category merged 33 days ago into a second one, itself merged 32 days ago into a third one, deleted by hand 31 days ago, and an item deleted 31 days ago
- **WHEN** the purge runs
- **THEN** none of the four is in the database any more

#### Scenario: The target of a merge stays as long as the category merged into it
- **GIVEN** a category merged 29 days ago into a second one whose tombstone, after the server's clock went back, is dated 31 days ago, and an item deleted 31 days ago
- **WHEN** the purge runs
- **THEN** the item is purged, and both categories' tombstones are still there

#### Scenario: A subcategory reunited by a merge is purged with its category
- **GIVEN** a root merged 31 days ago with a subcategory reunited with one of the target
- **WHEN** the purge runs
- **THEN** both tombstones are gone, and the target and its subcategory are unchanged

#### Scenario: A failed purge does not stop the backup
- **GIVEN** a purge that fails on a database error
- **WHEN** the nightly backup runs
- **THEN** the failure is logged and the backup is written

#### Scenario: Merged types are purged in their order
- **GIVEN** a type merged 32 days ago into a proposed one, itself merged 31 days ago into `resource`
- **WHEN** the purge runs
- **THEN** neither tombstone is in the database any more, and `resource` is unchanged

#### Scenario: The target of a type merge stays as long as the type merged into it
- **GIVEN** a type merged 29 days ago into a second one whose tombstone, after the server's clock went back, is dated 31 days ago
- **WHEN** the purge runs
- **THEN** both tombstones are still there, and an answer choosing the first is filed under the final target

#### Scenario: Merged tags are purged in their order
- **GIVEN** a tag merged 32 days ago into a second one, itself merged 31 days ago into a third
- **WHEN** the purge runs
- **THEN** neither tombstone is in the database any more, and the third tag is unchanged

#### Scenario: A former tag name is purged after 30 days
- **GIVEN** a tag renamed 31 days ago and another renamed 29 days ago
- **WHEN** the purge runs
- **THEN** the database no longer holds the first former name, and still holds the second

#### Scenario: A purged tag id given again is never reached by a former name
- **GIVEN** the last tag created, `golang`, merged 31 days ago into `go`, the purge run, then a new tag `rust` created with the same id, and a valid answer with the tags `golang` and `api`
- **WHEN** the batch is applied
- **THEN** the item carries a new tag `golang` and `api`, and not `rust`
