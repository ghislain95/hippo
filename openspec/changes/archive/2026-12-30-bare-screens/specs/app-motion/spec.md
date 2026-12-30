# Spec delta: app-motion

## ADDED Requirements

### Requirement: One sign says that something is waited for
Wherever the app waits for an answer, it SHALL show one sign, a stroke of ink that runs along a swell, in the colour of the text it is with: small in a line or a button, larger on a whole screen. It MUST NOT move what is beside it when it comes or goes. It SHALL be read by VoiceOver as a progress where nothing beside it says the wait, and be silent elsewhere. With reduced motion, the swell SHALL be whole and only fade and come back. The pull that syncs a list keeps the wheel of iOS (ADR-0051).

#### Scenario: The sign runs while something is waited for
- **GIVEN** a button whose action is being done
- **WHEN** it is shown
- **THEN** a stroke of ink runs along the swell, in the colour of its text, and the button keeps its size and its name

#### Scenario: The sign of a wait keeps still with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** the sign is shown
- **THEN** its swell is whole, nothing of it goes sideways, and it fades and comes back

#### Scenario: The sign is read only where nothing else says it
- **WHEN** the sign is shown with a label, then without
- **THEN** VoiceOver reads the first as a progress, and does not meet the second
