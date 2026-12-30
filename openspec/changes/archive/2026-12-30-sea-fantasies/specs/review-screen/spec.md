# Spec delta: review-screen

## ADDED Requirements

### Requirement: The night of the review has the moon of the evening
The sky of the night that ends the review SHALL hold the moon in the phase it has then, with its name under it, « Dernier quartier ». VoiceOver SHALL read the name. It SHALL cover neither the mascot nor a text, at any text size, and SHALL NOT move by itself.

#### Scenario: The review ends under the moon of the evening
- **GIVEN** a review completed on 30 December 2026 at 21:00
- **WHEN** the night has risen
- **THEN** a moon half lit is in its sky, with « Dernier quartier » under it, read by VoiceOver
