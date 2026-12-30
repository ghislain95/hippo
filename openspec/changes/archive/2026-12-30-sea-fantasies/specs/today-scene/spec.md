# Spec delta: today-scene

## ADDED Requirements

### Requirement: A bottle floats on the sea
When there is a bottle (`today`), it SHALL float between the middle wave and the front one, on the side the mascot is not, over neither the date nor what is written. It SHALL go up and down and lean with the swell while the scene moves, rest with it, and leave with the scroll as the middle wave. Its place for a finger SHALL be at least 44 points on each side, and VoiceOver SHALL meet it there, after the date and before the sentence. With reduced motion it SHALL be still (ADR-0051).

#### Scenario: The bottle floats and rests with the scene
- **GIVEN** a Sunday with a bottle
- **WHEN** Aujourd'hui is shown, then a minute goes by
- **THEN** the bottle moves, then is still at its place

#### Scenario: With reduced motion the bottle is still
- **GIVEN** iOS set to reduce motion, and a Sunday with a bottle
- **WHEN** Aujourd'hui is shown and the bottle is touched
- **THEN** the bottle does not move, and its card is there at once

### Requirement: The moon has its phase
The moon of the scene SHALL be drawn in the phase it has at that hour, lit on its right while it grows and on its left while it wanes, and silent to VoiceOver. The phase SHALL be computed on the iPhone, right to one degree.

#### Scenario: The phases are those of the sky
- **WHEN** the phase is asked for at the solar eclipse of 12 August 2026, the lunar eclipse of 7 September 2025, and on 12 April 1992 at 0 h
- **THEN** the moon is « Nouvelle lune », then « Pleine lune », then lit at 68 % and growing

#### Scenario: The moon of a night is not always full
- **GIVEN** 30 December 2026 at 23:00
- **WHEN** Aujourd'hui is shown
- **THEN** the moon is half lit, on its left
