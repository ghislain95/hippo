# Delta for markdown-export

## MODIFIED Requirements

### Requirement: The extracted text is never exported
The archive SHALL hold no part of an item's extracted content nor of the transcript of a reel (RG-91, RG-106).

#### Scenario: No extracted text in the archive
- **GIVEN** analysed and waiting links whose extracted content holds a marker string found nowhere else
- **WHEN** the user exports
- **THEN** no entry of the archive contains the marker

#### Scenario: No transcript in the archive
- **GIVEN** an analysed reel whose transcript holds a marker string found nowhere else
- **WHEN** the user exports
- **THEN** no entry of the archive contains the marker
