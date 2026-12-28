## MODIFIED Requirements

### Requirement: The export asks first, then shares the archive
« Exporter en Markdown » SHALL first ask « Exporter toutes les fiches ? », saying the archive holds the private items and leaves the NAS if saved to iCloud Drive; on « Exporter » it SHALL download `GET /api/export` with the token into the app's caches, showing the megabytes received, then open the iOS share sheet with the file. Its icon SHALL stand before its words; while the archive is prepared, a wheel SHALL take the place of the icon (RG-91, RG-92).

#### Scenario: The export asks for a confirmation
- **WHEN** « Exporter en Markdown » is pressed
- **THEN** an alert « Exporter toutes les fiches ? » says « L'archive contient aussi les éléments privés. Si tu l'enregistres dans iCloud Drive, elle quitte le NAS. » with « Annuler » and « Exporter », and nothing is downloaded

#### Scenario: Cancelling sends nothing
- **WHEN** « Exporter en Markdown » then « Annuler » are pressed
- **THEN** no export request is sent and no share sheet opens

#### Scenario: The archive is downloaded then shared
- **GIVEN** a server that answers the export with a zip named `hippo-export-2026-12-07.zip`
- **WHEN** « Exporter en Markdown » then « Exporter » are pressed
- **THEN** one download of `/api/export` with the token is made into the app's caches, and the share sheet opens with that file

#### Scenario: The download shows its progress
- **GIVEN** the export confirmed and its download running
- **WHEN** the download has received 2.4 MB
- **THEN** « Préparation de l'archive… 2,4 Mo » is visible and the export cannot be pressed again

#### Scenario: The wheel of the export takes the place of the icon
- **WHEN** Réglages is shown, the export confirmed, then the share sheet closed
- **THEN** the icon was before « Exporter en Markdown », then the wheel alone in a place of the same width while the archive was prepared, then the icon again
