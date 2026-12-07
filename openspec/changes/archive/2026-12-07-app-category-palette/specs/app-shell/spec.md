# Spec Delta

## ADDED Requirements

### Requirement: A category colour is drawn in the shade of the theme
In the light theme, a category colour SHALL be drawn as the server sends it. In the dark theme, a colour of the category palette SHALL be drawn as the dark colour of its pair, case ignored, and any other colour SHALL be lightened towards white until it reaches a contrast of 4.5:1 at least on the dark surface. A value that is not a colour SHALL be drawn as the theme's accent (RG-59).

#### Scenario: A palette colour keeps its light shade in the light theme
- **GIVEN** iOS in light appearance and an item of Dev coloured `#3F71D3`
- **WHEN** its card is shown in the library
- **THEN** its dot is `#3F71D3`

#### Scenario: A palette colour takes its dark pair in the dark theme
- **GIVEN** iOS in dark appearance and an item of Dev coloured `#3F71D3`
- **WHEN** its card is shown in the library
- **THEN** its dot is `#7BA7F8`

#### Scenario: A colour outside the palette is lightened in the dark theme
- **GIVEN** iOS in dark appearance and an item of a category coloured `#3A5BC7`, outside the palette
- **WHEN** its card is shown in the library
- **THEN** its dot is lighter than `#3A5BC7` and has a contrast of 4.5:1 at least on the dark surface

#### Scenario: A colour already readable in the dark theme is kept
- **GIVEN** iOS in dark appearance and a category coloured `#FFFF00`, outside the palette
- **WHEN** its colour is drawn
- **THEN** it is `#FFFF00`

#### Scenario: Every pair is readable in its theme
- **WHEN** the nine pairs of the category palette are checked
- **THEN** each light colour has a contrast of 4.5:1 at least on the light surface, and each dark colour one of 4.5:1 at least on the dark surface
