# ink-drawings Delta

## ADDED Requirements

### Requirement: The thread of a story is drawn by hand
The thread of a followed event SHALL be one drawing for fifteen mornings, that waves around its middle and crosses it at each morning, so that a dot is on the ink wherever it is. It SHALL be tinted by the app and silent to VoiceOver (ADR-0056).

#### Scenario: The ink passes under each morning
- **WHEN** the image of the thread is read
- **THEN** its ink is at mid-height at each of its fifteen mornings, has no gap from the first to the last, and is cut nowhere
