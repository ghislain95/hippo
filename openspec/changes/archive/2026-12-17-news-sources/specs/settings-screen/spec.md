# settings-screen Delta

## MODIFIED Requirements

### Requirement: Réglages shows its sections in order
Réglages SHALL show, top to bottom: the budget alert when the budget is reached, then the sections « Serveur », « Analyse », « Ta veille », « Échecs », « Apparence », « Export » and « Application » (the version) (RG-81, RG-82, RG-126).

#### Scenario: Sections are shown in order
- **GIVEN** statistics with the budget not reached
- **WHEN** Réglages is shown
- **THEN** the section titles read « Serveur », « Analyse », « Ta veille », « Échecs », « Apparence », « Export », « Application », in that order

#### Scenario: Réglages opens the page of the watch
- **GIVEN** Réglages opened from the Bibliothèque
- **WHEN** « Thèmes et sources » is pressed under « Ta veille »
- **THEN** Réglages is closed, and the page « Ta veille » is open in Aujourd'hui, with Aujourd'hui behind it
