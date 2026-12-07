# Spec Delta

## MODIFIED Requirements

### Requirement: The theme follows the iOS appearance
Unless Réglages forces « Clair » or « Sombre » (`settings-screen`), the app SHALL use the light theme when iOS is in light appearance or reports none, and the dark theme when iOS is in dark appearance, for its screens and its bars; every colour SHALL come from the theme tokens, except the colour of a category, which the server sends (RG-59).

#### Scenario: Dark appearance
- **WHEN** iOS reports the dark appearance and Aujourd'hui is shown
- **THEN** its background and text use the dark tokens

#### Scenario: Light appearance
- **WHEN** iOS reports the light appearance and Aujourd'hui is shown
- **THEN** its background and text use the light tokens

#### Scenario: No appearance reported
- **WHEN** iOS reports no appearance and Aujourd'hui is shown
- **THEN** it uses the light tokens

#### Scenario: A forced theme wins over iOS
- **GIVEN** « Sombre » chosen in Réglages
- **WHEN** iOS reports the light appearance and Aujourd'hui is shown
- **THEN** its background and text use the dark tokens
