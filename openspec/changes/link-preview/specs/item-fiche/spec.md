# item-fiche

## ADDED Requirements

### Requirement: A link shows its shared preview
The fiche of a link that holds a shared preview SHALL show the picture on top, whole, in place of its cover, as the one of an image item: loaded with the token, « Image disponible avec le réseau » when it is not, full screen when pressed (RG-154, RG-45, RG-147).

#### Scenario: The preview takes the place of the cover
- **GIVEN** a post of Reddit that holds a preview and its cover, and another link with a cover alone
- **WHEN** each fiche is opened
- **THEN** the first shows the preview whole and not its cover, the second its cover, and pressing the preview shows it full screen

#### Scenario: A post waiting for the night shows its preview
- **GIVEN** a post of Reddit without fiche yet that holds a preview
- **WHEN** it is opened
- **THEN** the preview is visible

## MODIFIED Requirements

### Requirement: The fiche of a post of Reddit says what little was known
Under its header, the fiche of a post of Reddit that was never opened, which its site name « Reddit · … » tells, SHALL say « Écrit par l'IA d'après l'aperçu de la publication Reddit » once it is `analyzed` with a shared preview, and « Écrit par l'IA d'après l'adresse de la publication Reddit » otherwise, a new analysis with a preview still to come included. When its content is partial, the notice SHALL add after the usual advice, in the first case, « Hippo n'a que l'aperçu de cette publication : partage une capture d'écran pour une fiche plus complète. », in the second, « Hippo ne lit pas Reddit : partage une capture d'écran de la publication pour une fiche plus complète. » (RG-37, RG-145, RG-154).

#### Scenario: A post of Reddit says it was written from its address
- **GIVEN** posts of Reddit captured by a long and by a short address, never opened, each with a fiche
- **WHEN** each is opened
- **THEN** « Écrit par l'IA d'après l'adresse de la publication Reddit » is visible, and « l'aperçu de la page » is not

#### Scenario: A post of Reddit says it was written from its preview
- **GIVEN** a post of Reddit `analyzed` with a shared preview
- **WHEN** it is opened
- **THEN** « Écrit par l'IA d'après l'aperçu de la publication Reddit » is visible

#### Scenario: A preview not read yet is not named as the origin
- **GIVEN** a post of Reddit analysed from its address, whose preview came since and which waits for the night
- **WHEN** it is opened
- **THEN** the preview is visible, and « Écrit par l'IA d'après l'adresse de la publication Reddit » too

#### Scenario: A partial post of Reddit advises a screenshot
- **GIVEN** the fiche of a post of Reddit whose `content_ok` is false with a reason, one written from its preview, and the one of another page
- **WHEN** each is opened
- **THEN** the first shows the reason, « Ouvre l'original pour la suite. » and the advice that says Hippo does not read Reddit, the second the advice that says Hippo has the preview only, and the third no such advice
