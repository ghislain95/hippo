# item-fiche

## ADDED Requirements

### Requirement: The fiche of a post of Reddit says what little was known
Under its header, the fiche of a post of Reddit that was never opened, which its site name « Reddit · … » tells, SHALL say « Écrit par l'IA d'après l'adresse de la publication Reddit ». When its content is partial, the notice SHALL add « Hippo ne lit pas Reddit : partage une capture d'écran de la publication pour une fiche plus complète. » after the usual advice (RG-37, RG-145, RG-154).

#### Scenario: A post of Reddit says it was written from its address
- **GIVEN** posts of Reddit captured by a long and by a short address, never opened, each with a fiche
- **WHEN** each is opened
- **THEN** « Écrit par l'IA d'après l'adresse de la publication Reddit » is visible, and « l'aperçu de la page » is not

#### Scenario: A partial post of Reddit advises a screenshot
- **GIVEN** the fiche of a post of Reddit whose `content_ok` is false with a reason, and the one of another page
- **WHEN** each is opened
- **THEN** the first shows the reason, « Ouvre l'original pour la suite. » and the advice to share a screenshot, and the second no such advice

## MODIFIED Requirements

### Requirement: The fiche says in words where each thing comes from
Under its header, an item with a fiche SHALL say « Écrit par l'IA d'après … », followed by what the AI really read: « l'article » for a `tech_article` fiche and « la page » for another link; « l'aperçu de la page » when only the preview of the page could be read; « l'adresse de la publication Reddit » for a post of Reddit never opened (RG-154); « la description de la vidéo » for a YouTube video, a channel or a list being a page as any other; « le reel » or « la publication Instagram » with the parts that « Sources : » names, « la légende du reel » when only its caption was read, « l'aperçu du reel » when nothing of it was; « ta note »; « ton image ». For a link to `http` or `https` this line SHALL open the original, a failure being said under it. Below the fiche, the annotations and the note SHALL be under « Noté par toi », and « Ouvrir l'original » and what a machine read from it under « L'original ». None of these words SHALL say whether the site accepts the AI (RG-22, RG-23, RG-45, RG-104, RG-106, RG-107, RG-145).

#### Scenario: An article says it was read by the AI
- **GIVEN** a link read whole with a `tech_article` fiche, then one with a `resource` fiche
- **WHEN** each is opened
- **THEN** « Écrit par l'IA d'après l'article » is under the header of the first, and « Écrit par l'IA d'après la page » under the one of the second

#### Scenario: The line opens the original
- **GIVEN** the fiche of a link to `https://example.com/a`
- **WHEN** « Écrit par l'IA d'après la page » is pressed, then again on an iPhone that refuses to open it
- **THEN** the iPhone is asked to open `https://example.com/a`, then « Impossible d'ouvrir l'original. » is visible under the line

#### Scenario: A page that could not be read is not claimed
- **GIVEN** a link whose extraction is `fallback`, with a fiche
- **WHEN** it is opened
- **THEN** « Écrit par l'IA d'après l'aperçu de la page » is visible, and neither « l'article » nor « la page » alone is said

#### Scenario: A video is said to be known by its description
- **GIVEN** links to a video of `youtube.com`, `m.youtube.com` and `youtu.be`, each with a fiche
- **WHEN** each is opened
- **THEN** « Écrit par l'IA d'après la description de la vidéo » is visible

#### Scenario: A channel is not said to be a video
- **GIVEN** a link to a channel of `youtube.com` whose extraction is `fallback`, with a fiche
- **WHEN** it is opened
- **THEN** « Écrit par l'IA d'après l'aperçu de la page » is visible

#### Scenario: A link that cannot be opened is not a button
- **GIVEN** an item with a fiche whose address is neither `http` nor `https`
- **WHEN** it is opened
- **THEN** its origin is said, is not a button, and « Ouvrir l'original » is not shown

#### Scenario: A reel names what was read of it
- **GIVEN** a reel whose fiche was written from its caption, its voice and its screen, one whose voice was heard after its fiche, and one with a caption that was never listened to nor looked at
- **WHEN** each is opened
- **THEN** the first says « Écrit par l'IA d'après le reel : légende, voix, écran », the second does not name the voice, and the third says « Écrit par l'IA d'après la légende du reel »

#### Scenario: A note and an image say so without a link
- **GIVEN** a note and an image, each with a fiche
- **WHEN** each is opened
- **THEN** « Écrit par l'IA d'après ta note » and « Écrit par l'IA d'après ton image » are visible, and neither is a button

#### Scenario: What the user wrote is apart
- **GIVEN** a link with a fiche, annotations and a capture note
- **WHEN** it is opened
- **THEN** « Noté par toi » is below the fiche and above « Mes annotations » and « Note de capture », and « L'original » is above « Ouvrir l'original »

#### Scenario: Without fiche nothing is said to be written
- **GIVEN** an item without fiche, waiting, private or kept as a link
- **WHEN** it is opened
- **THEN** « Écrit par l'IA » is not shown
