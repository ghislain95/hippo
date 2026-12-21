# Delta for markdown-export

## MODIFIED Requirements

### Requirement: The extracted text is never exported
The archive SHALL hold no part of an item's extracted content, of the transcript of a reel, nor of what was read on its screen (RG-91, RG-106, RG-107).

#### Scenario: No extracted text in the archive
- **GIVEN** analysed and waiting links whose extracted content holds a marker string found nowhere else
- **WHEN** the user exports
- **THEN** no entry of the archive contains the marker

#### Scenario: No transcript in the archive
- **GIVEN** an analysed reel whose transcript holds a marker string found nowhere else
- **WHEN** the user exports
- **THEN** no entry of the archive contains the marker

#### Scenario: No screen text in the archive
- **GIVEN** an analysed reel whose written and shown screen texts each hold a marker string found nowhere else
- **WHEN** the user exports
- **THEN** no entry of the archive contains either marker
