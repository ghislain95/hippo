## ADDED Requirements

### Requirement: An item kept as a link says why it has no fiche
A link-only item SHALL show, instead of a template, « Pas de fiche », « Son site refuse l'IA, ou Hippo n'a pas pu le vérifier. Seuls le titre et le lien sont gardés. », and no button of analysis, in the page nor in its menu. A private one SHALL say the same (RG-112, RG-125).

#### Scenario: A link-only item offers its original and no analysis
- **GIVEN** a link-only item, then the same made private
- **WHEN** it is opened and its menu read
- **THEN** each time « Pas de fiche » and « Son site refuse l'IA, ou Hippo n'a pas pu le vérifier. Seuls le titre et le lien sont gardés. » are visible with the link to its original, « Corriger… » is offered, and no analysis is

### Requirement: An item waiting for the night can be analysed now
A public item at `extracted` without a fiche SHALL offer « Analyser maintenant · plein tarif » under « Fiche prévue cette nuit », after a confirmation that says its price, disabled offline with « Disponible avec le réseau ». A failed item without a fiche SHALL ask the same confirmation, which does not speak of a fiche to replace (RG-33, RG-81).

#### Scenario: A waiting item is analysed at once
- **GIVEN** a public link at `extracted` without a fiche, and a server that answers the analysis with the analysed item
- **WHEN** « Analyser maintenant · plein tarif » is pressed and confirmed
- **THEN** the server received one `POST /api/items/{id}/analyze`, and the fiche is shown after the sync

#### Scenario: Offline a waiting item cannot be analysed
- **GIVEN** the same item, and a server that does not answer
- **WHEN** it is opened
- **THEN** the button is disabled, with « Disponible avec le réseau »

#### Scenario: A failed item is told of a fiche replaced only when it has one
- **GIVEN** a failed public item without a fiche, then one that kept its fiche
- **WHEN** « Analyser maintenant · plein tarif » is pressed
- **THEN** « Analyser maintenant ? » is asked for the first, without « La fiche sera remplacée », and « Réanalyser maintenant ? » with it for the second
