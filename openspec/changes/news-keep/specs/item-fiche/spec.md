## ADDED Requirements

### Requirement: An item kept as a link says why it has no fiche
A link-only item SHALL show, instead of a template, « Pas de fiche », « Son site refuse l'IA : Hippo n'a gardé que le titre et le lien. », and no button of analysis, in the page nor in its menu. A private one SHALL say the same (RG-112, RG-125).

#### Scenario: A link-only item offers its original and no analysis
- **GIVEN** a link-only item, then the same made private
- **WHEN** it is opened and its menu read
- **THEN** each time « Pas de fiche » and « Son site refuse l'IA : Hippo n'a gardé que le titre et le lien. » are visible with the link to its original, « Corriger… » is offered, and no analysis is

### Requirement: An item waiting for the night can be analysed now
A public item at `extracted` without a fiche SHALL offer « Analyser maintenant · plein tarif » under « Fiche prévue cette nuit », after a confirmation that says its price, disabled offline with « Disponible avec le réseau » (RG-33, RG-81).

#### Scenario: A waiting item is analysed at once
- **GIVEN** a public link at `extracted` without a fiche, and a server that answers the analysis with the analysed item
- **WHEN** « Analyser maintenant · plein tarif » is pressed and confirmed
- **THEN** the server received one `POST /api/items/{id}/analyze`, and the fiche is shown after the sync

#### Scenario: Offline a waiting item cannot be analysed
- **GIVEN** the same item, and a server that does not answer
- **WHEN** it is opened
- **THEN** the button is disabled, with « Disponible avec le réseau »
