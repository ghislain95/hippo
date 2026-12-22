# Delta: item-deletion

## MODIFIED Requirements

### Requirement: Orphan image files are removed at start-up
Before the service accepts requests, every file of a user's assets folder named as an asset (`<ULID>.<jpg|png|heic|webp>`) that no asset nor cover of that user references SHALL be removed and their number logged. Any other file or folder SHALL be left as is. When the database holds no asset nor cover at all while files exist, nothing SHALL be removed and a warning SHALL be logged (RG-79, RG-147, ADR-0004).

#### Scenario: A file left by a crash during a capture is removed
- **GIVEN** an image file of the user in the assets folder, named as an asset, that no asset references, and a referenced image file
- **WHEN** the service starts
- **THEN** the first file is removed, the referenced file is kept, and a log line counts one removed file

#### Scenario: The file of a cover is not an orphan
- **GIVEN** a link with its cover, no captured image, and an image file that nothing references
- **WHEN** the service starts
- **THEN** the file of the cover is kept and the other one removed

#### Scenario: Unknown files are left alone
- **GIVEN** the files `.DS_Store`, `@eaDir/x.jpg` and `notes.txt` in the user's assets folder
- **WHEN** the service starts
- **THEN** the three files are still there

#### Scenario: An empty database never empties the assets folder
- **GIVEN** image files in the assets folder and a database with no asset
- **WHEN** the service starts
- **THEN** every file is still there, and a warning is logged
