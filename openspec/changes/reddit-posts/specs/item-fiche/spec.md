# item-fiche

## ADDED Requirements

### Requirement: The fiche of a post of Reddit says what little was known
Under its header, the fiche of a post of Reddit in `fallback` SHALL say « Écrit par l'IA d'après l'adresse de la publication Reddit ». When its content is partial, the notice SHALL add « Hippo ne lit pas Reddit : partage une capture d'écran de la publication pour une fiche plus complète. » after the usual advice (RG-37, RG-145, RG-154).

#### Scenario: A post of Reddit says it was written from its address
- **GIVEN** posts of Reddit captured by a long and by a short address, in `fallback`, each with a fiche
- **WHEN** each is opened
- **THEN** « Écrit par l'IA d'après l'adresse de la publication Reddit » is visible, and « l'aperçu de la page » is not

#### Scenario: A partial post of Reddit advises a screenshot
- **GIVEN** the fiche of a post of Reddit whose `content_ok` is false with a reason, and the one of another page
- **WHEN** each is opened
- **THEN** the first shows the reason, « Ouvre l'original pour la suite. » and the advice to share a screenshot, and the second no such advice
