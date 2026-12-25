# Spec Delta

## MODIFIED Requirements

### Requirement: The app opens on Aujourd'hui, with its tabs at the bottom
The app SHALL open on Aujourd'hui and show a native tab bar with the tabs Aujourd'hui and Bibliothèque, in that order, on every screen of the tabs where one navigates (`floating-bars`); a tab or a button whose content does not exist yet MUST NOT be shown (decided on 2026-12-03; the library took Explorer in on 2026-12-16, RG-131).

#### Scenario: The app opens on Aujourd'hui
- **WHEN** the app starts
- **THEN** Aujourd'hui is shown, and the tab bar holds Aujourd'hui and Bibliothèque, in that order

#### Scenario: A tab keeps its place
- **GIVEN** the page of Cuisine opened in the library
- **WHEN** the user goes to Aujourd'hui, then back to Bibliothèque by its tab
- **THEN** the page of Cuisine is still shown, and going back shows the shelves

#### Scenario: An item link opened from a cold start can go back
- **WHEN** the app starts on the link of an item
- **THEN** the item is shown, and going back shows Aujourd'hui
