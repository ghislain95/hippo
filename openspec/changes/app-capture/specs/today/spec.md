# Spec Delta

## ADDED Requirements

### Requirement: Aujourd'hui shows the captures to send first
While captures wait to be sent, Aujourd'hui SHALL show the « À envoyer » block (`capture-screen`) above « Revue de la nuit » and the reading blocks, even before the first sync; « Rien à lire » SHALL NOT depend on it (RG-06, RG-70).

#### Scenario: The captures come before the review
- **GIVEN** a copy whose review has items to show, and a link captured without network
- **WHEN** Aujourd'hui is shown
- **THEN** « À envoyer · 1 » is visible above « Revue de la nuit »

#### Scenario: A capture made before the first sync is shown
- **GIVEN** an app never synced and a server that does not answer
- **WHEN** a note is captured
- **THEN** Aujourd'hui shows « À envoyer · 1 » above the reason why it is empty
