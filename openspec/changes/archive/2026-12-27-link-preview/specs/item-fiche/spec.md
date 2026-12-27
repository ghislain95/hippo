# item-fiche

## ADDED Requirements

### Requirement: A link shows its shared preview
The fiche of a link that holds a shared preview SHALL show the picture on top, whole, in place of its cover, as the one of an image item: loaded with the token, « Image disponible avec le réseau » when it is not, full screen when pressed. A preview that a sync brings to a fiche being read SHALL wait for its next opening, as a cover does, so that the picture does not push the text; without a fiche to read it SHALL show at once (RG-154, RG-45, RG-76, RG-147).

#### Scenario: The preview takes the place of the cover
- **GIVEN** a post of Reddit that holds a preview and its cover, and another link with a cover alone
- **WHEN** each fiche is opened
- **THEN** the first shows the preview whole and not its cover, the second its cover, and pressing the preview shows it full screen

#### Scenario: A preview that comes while reading waits
- **GIVEN** a post of Reddit without image, whose fiche is open
- **WHEN** a sync brings its preview, then the fiche is closed and opened again
- **THEN** the fiche kept its cover on top while it was open, and shows the preview instead at the second opening

#### Scenario: A post waiting for the night shows its preview
- **GIVEN** a post of Reddit without fiche yet that holds a preview
- **WHEN** it is opened
- **THEN** the preview is visible

## MODIFIED Requirements

### Requirement: The fiche of a post of Reddit says what little was known
Under its header, the fiche of a post of Reddit that was never opened SHALL say « Écrit par l'IA d'après l'aperçu de la publication Reddit » when the analysis that wrote it came after a shared preview, whatever the status of the item since, and « Écrit par l'IA d'après l'adresse de la publication Reddit » otherwise. Such a post SHALL be told by its shared preview, which no other link holds, or by its site name « Reddit · … »; one captured before Hippo named the posts of Reddit, whose page was asked, SHALL keep the words of any other page until its preview is read. When its content is partial, the notice SHALL add after the usual advice, in the first case, « Hippo n'a que l'aperçu de cette publication : partage une capture d'écran pour une fiche plus complète. », in the second, « Hippo ne lit pas Reddit : partage une capture d'écran de la publication pour une fiche plus complète. » (RG-37, RG-145, RG-154).

#### Scenario: A post of Reddit says it was written from its address
- **GIVEN** posts of Reddit captured by a long and by a short address, never opened, each with a fiche
- **WHEN** each is opened
- **THEN** « Écrit par l'IA d'après l'adresse de la publication Reddit » is visible, and « l'aperçu de la page » is not

#### Scenario: A post of Reddit says it was written from its preview
- **GIVEN** posts of Reddit whose shared preview came before their analysis: one `analyzed`, one waiting for a new analysis, one whose new analysis failed, and one captured before Hippo named the posts of Reddit
- **WHEN** each is opened
- **THEN** « Écrit par l'IA d'après l'aperçu de la publication Reddit » is visible

#### Scenario: A preview not read yet is not named as the origin
- **GIVEN** posts of Reddit analysed from their address, whose preview came since: one that waits for the night, and one made private meanwhile, `analyzed` again without any request
- **WHEN** each is opened
- **THEN** the preview is visible, and « Écrit par l'IA d'après l'adresse de la publication Reddit » too

#### Scenario: A partial post of Reddit advises a screenshot
- **GIVEN** the fiche of a post of Reddit whose `content_ok` is false with a reason, one written from its preview, and the one of another page
- **WHEN** each is opened
- **THEN** the first shows the reason, « Ouvre l'original pour la suite. » and the advice that says Hippo does not read Reddit, the second the advice that says Hippo has the preview only, and the third no such advice

### Requirement: An image item shows its image, loaded on demand
An image item SHALL show its image on top, loaded from `/api/assets/{asset_id}` with the build's token and kept by the system's cache; not loaded, it SHALL say « Image disponible avec le réseau » in the place of the image, a square at most, so that an image no taller than wide comes back without moving the text; pressed, it SHALL show full screen (RG-45, RG-76, RG-90, ADR-0016, ADR-0018).

#### Scenario: The image is asked with the token
- **GIVEN** an image item with the asset A1
- **WHEN** its fiche is opened
- **THEN** its image is asked at `<server>/api/assets/A1` with the header `Authorization: Bearer <token>`

#### Scenario: An image that does not load says so
- **GIVEN** an image item whose image fails to load
- **WHEN** its fiche is opened
- **THEN** « Image disponible avec le réseau » is visible

#### Scenario: Pressing the image shows it full screen
- **WHEN** the image of an image item is pressed
- **THEN** it is shown full screen, and closing it shows the fiche again
