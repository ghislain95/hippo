# Delta for item-fiche

## ADDED Requirements

### Requirement: The fiche of a reel says what it was written from
For an item that has a fiche and `reel_sources`, the app SHALL show one line just above its cost: « Sources : légende, voix », or its caption and why the voice is missing. It SHALL name the voice only when the fiche was written after it was read, and show nothing for any other item (RG-97, RG-106).

#### Scenario: A reel read and heard shows both sources
- **GIVEN** an analysed reel with its caption, its voice `read` and a cost
- **WHEN** its fiche is opened
- **THEN** « Sources : légende, voix » is visible after « Ouvrir l'original » and before « Coût de l'analyse »

#### Scenario: A missing voice says why
- **WHEN** the sources of a reel with its caption are written for each voice outcome
- **THEN** they read « Sources : légende · pas de voix dans ce reel » for `no_speech`, and « Sources : légende · voix non écoutée (…) » with « vidéo non disponible » for `no_video`, « plus de 5 minutes » for `too_long`, « vidéo trop lourde » for `too_large`, « son illisible » for `unreadable`, « service indisponible » for `unavailable` and « budget du mois atteint » for `budget`

#### Scenario: A reel without caption names its voice alone
- **GIVEN** two reels without caption, one whose voice is `read`, the other `unavailable`
- **WHEN** their fiches are opened
- **THEN** « Sources : voix » is visible on the first, « Voix non écoutée (service indisponible) » on the second, and « légende » on neither

#### Scenario: A fiche older than its voice does not claim it
- **GIVEN** an analysed reel with its caption, its voice `read` with `in_fiche` false, and its transcript
- **WHEN** its fiche is opened
- **THEN** « Sources : légende » is visible without « voix », and « Lire la transcription » is offered

#### Scenario: An outcome the app does not know is still said
- **GIVEN** a reel with its caption and a voice outcome of a newer server
- **WHEN** its fiche is opened
- **THEN** « Sources : légende · voix non écoutée » is visible

#### Scenario: An item without sources shows no line
- **GIVEN** a web page whose `reel_sources` is null, and a reel that a server without voices answered
- **WHEN** each fiche is opened
- **THEN** neither « Sources » nor « Lire la transcription » is shown

### Requirement: The transcript of a reel can be read
A reel with a transcript SHALL offer « Lire la transcription », which opens a sheet headed « Transcription automatique, elle peut contenir des erreurs. » with the whole text, whatever its length and the text size, selectable, offline too, without recording any reading (RG-75, RG-97, RG-106). « OK » SHALL close it, and it SHALL never be empty.

#### Scenario: The transcript opens in its sheet
- **GIVEN** an analysed reel with a transcript of three sentences
- **WHEN** « Lire la transcription » is pressed
- **THEN** a sheet « Transcription » shows « Transcription automatique, elle peut contenir des erreurs. », then the three sentences, selectable

#### Scenario: The transcript is read offline
- **GIVEN** a copy that holds a reel with its transcript, and no network
- **WHEN** « Lire la transcription » is pressed
- **THEN** the whole transcript is visible

#### Scenario: A reel without transcript offers none
- **GIVEN** reels whose voices are `no_speech` and `unavailable`
- **WHEN** their fiches are opened
- **THEN** « Lire la transcription » is not shown

#### Scenario: Reading the transcript keeps the reading position
- **GIVEN** a reel in progress at 40 %
- **WHEN** its transcript is opened, then closed
- **THEN** the fiche is still at 40 %, and no reading position was written

#### Scenario: A transcript opened for an item that is gone says so
- **GIVEN** an item the copy does not hold
- **WHEN** its transcript sheet is opened by its address
- **THEN** the sheet says that the item is gone, as its fiche does

#### Scenario: A transcript opened for a reel that has none is not an empty sheet
- **GIVEN** a reel without transcript
- **WHEN** its transcript sheet is opened by its address
- **THEN** the sheet says the same as for an item that is gone

#### Scenario: A long transcript is drawn whole
- **GIVEN** a reel whose transcript has 20 000 characters
- **WHEN** « Lire la transcription » is pressed
- **THEN** its whole text is shown in order, in selectable texts of 4 000 characters at most

#### Scenario: OK closes the transcript
- **GIVEN** the transcript sheet of a reel, opened from its fiche
- **WHEN** « OK » is pressed
- **THEN** the sheet is closed and the fiche is shown

### Requirement: An analysis that listens says it takes longer
While an immediate analysis asked from the fiche waits for its answer, the fiche SHALL add « Hippo écoute aussi la voix, c'est un peu plus long. » under « Analyse en cours… » for a public reel or post of Instagram that has not been listened to, or whose voice may be tried again (RG-33, RG-106).

#### Scenario: A reel not listened to yet says it takes longer
- **GIVEN** an analysed public reel whose `reel_sources` is null, and a server whose answer to `analyze` is held
- **WHEN** the analysis is confirmed
- **THEN** « Analyse en cours… » and « Hippo écoute aussi la voix, c'est un peu plus long. » are visible, announced once, then gone with the answer

#### Scenario: A reel already heard says nothing more
- **GIVEN** public reels whose voices are `read`, `no_speech`, `no_video`, `too_long` and `too_large`, and a web page
- **WHEN** their analyses are confirmed
- **THEN** « Analyse en cours… » is visible alone
