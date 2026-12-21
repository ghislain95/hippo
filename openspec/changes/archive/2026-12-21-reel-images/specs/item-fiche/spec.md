# Delta for item-fiche

## MODIFIED Requirements

### Requirement: The fiche of a reel says what it was written from
For an item that has a fiche and `reel_sources`, the app SHALL show one line just above its cost: « Sources : » and what the fiche was written from, in this order, caption, voice, then « écran », or « couverture » for a cover; then why the voice or the screen is missing, each after « · ». It SHALL name the voice, the screen or the cover only when the fiche was written after it was read, say nothing of a voice or a screen that is null, and show nothing for any other item (RG-97, RG-106, RG-107).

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

#### Scenario: A reel read, heard and looked at shows three sources
- **GIVEN** an analysed reel with its caption, its voice `read`, its screen `read`, both in its fiche, and a cost
- **WHEN** its fiche is opened
- **THEN** « Sources : légende, voix, écran » is visible after « Lire la transcription et l'écran » and before « Coût de l'analyse »

#### Scenario: A missing screen says why
- **WHEN** the sources of a reel with its caption and its voice `read` in its fiche are written for each screen outcome
- **THEN** they read « Sources : légende, voix · rien à lire à l'écran » for `blank`, and « Sources : légende, voix · écran non lu (…) » with « vidéo non disponible » for `no_video`, « plus de 5 minutes » for `too_long`, « vidéo trop lourde » for `too_large`, « vidéo illisible » for `unreadable`, « service indisponible » for `unavailable` and « budget du mois atteint » for `budget`

#### Scenario: A cover is named as such
- **GIVEN** an analysed reel with its caption, its voice `no_video` and its screen `cover` in its fiche
- **WHEN** its fiche is opened
- **THEN** « Sources : légende, couverture · voix non écoutée (vidéo non disponible) » is visible

#### Scenario: A reel without speech names its screen
- **GIVEN** an analysed reel with its caption, its voice `no_speech` and its screen `read` in its fiche
- **WHEN** its fiche is opened
- **THEN** « Sources : légende, écran · pas de voix dans ce reel » is visible

#### Scenario: A reel looked at without a voice says nothing of the voice
- **GIVEN** an analysed reel with its caption, its voice null and its screen `read` in its fiche
- **WHEN** its fiche is opened
- **THEN** « Sources : légende, écran » is visible, without « voix »

#### Scenario: A fiche older than its screen does not claim it
- **GIVEN** an analysed reel with its caption, its voice `read` in its fiche, and its screen `read` with `screen_in_fiche` false
- **WHEN** its fiche is opened
- **THEN** « Sources : légende, voix » is visible without « écran », and « Lire la transcription et l'écran » is offered

#### Scenario: A screen outcome the app does not know is still said
- **GIVEN** a reel with its caption, its voice `read` in its fiche, and a screen outcome of a newer server
- **WHEN** its fiche is opened
- **THEN** « Sources : légende, voix · écran non lu » is visible

#### Scenario: A reel without caption nor voice names its screen alone
- **GIVEN** two reels without caption whose voices are null, one whose screen is `read` in its fiche, the other `unavailable`
- **WHEN** their fiches are opened
- **THEN** « Sources : écran » is visible on the first, « Écran non lu (service indisponible) » on the second

### Requirement: The transcript of a reel can be read
A reel with a transcript and without screen text SHALL offer « Lire la transcription », which opens a sheet headed « Transcription automatique, elle peut contenir des erreurs. » with the whole text, whatever its length and the text size, selectable, offline too, without recording any reading (RG-75, RG-97, RG-106, RG-107). « OK » SHALL close it, and it SHALL never be empty.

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
While an immediate analysis asked from the fiche waits for its answer, the fiche SHALL add one line under « Analyse en cours… » for a public reel or post of Instagram: « Hippo écoute la voix et lit l'écran, c'est un peu plus long. » when both are still to be done, « Hippo écoute aussi la voix, c'est un peu plus long. » when only the voice is, « Hippo lit aussi l'écran, c'est un peu plus long. » when only the screen is. A voice is still to be done when the reel has no sources, or a voice that may be tried again; a screen, when the reel has no sources, a null screen or a screen that may be tried again (RG-33, RG-106, RG-107).

#### Scenario: A reel not listened to yet says it takes longer
- **GIVEN** an analysed public reel whose `reel_sources` is null, and a server whose answer to `analyze` is held
- **WHEN** the analysis is confirmed
- **THEN** « Analyse en cours… » and « Hippo écoute la voix et lit l'écran, c'est un peu plus long. » are visible, announced once, then gone with the answer

#### Scenario: A reel heard before the screen says it reads the screen
- **GIVEN** an analysed public reel whose voice is `read` and whose screen is null, and a server whose answer to `analyze` is held
- **WHEN** the analysis is confirmed
- **THEN** « Hippo lit aussi l'écran, c'est un peu plus long. » is visible

#### Scenario: A reel whose voice is tried again says it listens
- **GIVEN** an analysed public reel whose voice is `unavailable` and whose screen is `read`
- **WHEN** the analysis is confirmed
- **THEN** « Hippo écoute aussi la voix, c'est un peu plus long. » is visible

#### Scenario: A reel already heard says nothing more
- **GIVEN** public reels whose voices are `read`, `no_speech`, `no_video`, `too_long`, `too_large` or null, and whose screens are `read`, `cover`, `blank`, `no_video`, `too_long` and `too_large`, and a web page
- **WHEN** their analyses are confirmed
- **THEN** « Analyse en cours… » is visible alone

## ADDED Requirements

### Requirement: The screen text of a reel can be read
A reel with a screen text SHALL offer « Lire la transcription et l'écran », or « Lire l'écran » without transcript, which opens one sheet titled « Transcription et écran », or « Lu à l'écran » without transcript, headed « Écrit par une machine, à partir du son et des images : il peut contenir des erreurs. », or « Écrit par une machine, à partir des images : il peut contenir des erreurs. » without transcript; then the parts « Voix », « Lu à l'écran » and « Montré », each only with its text, whole, selectable, offline too, without any link, without recording any reading (RG-75, RG-97, RG-106, RG-107). « OK » SHALL close it, and it SHALL never be empty.

#### Scenario: The transcript and the screen open in one sheet
- **GIVEN** an analysed reel with a transcript, a written text and a shown text
- **WHEN** « Lire la transcription et l'écran » is pressed
- **THEN** a sheet « Transcription et écran » shows « Écrit par une machine, à partir du son et des images : il peut contenir des erreurs. », then « Voix » and the transcript, « Lu à l'écran » and the written text, « Montré » and the shown text, selectable

#### Scenario: A reel without voice opens the screen alone
- **GIVEN** an analysed reel whose voice is `no_speech`, with a written text and a shown text
- **WHEN** « Lire l'écran » is pressed
- **THEN** a sheet « Lu à l'écran » shows « Écrit par une machine, à partir des images : il peut contenir des erreurs. », the written and the shown texts, and no « Voix »

#### Scenario: A part without text is not shown
- **GIVEN** a reel with a transcript, and a screen `read` with a shown text and no written text
- **WHEN** its sheet is opened
- **THEN** « Voix » and « Montré » are visible, « Lu à l'écran » is not

#### Scenario: An address read on screen is not a link
- **GIVEN** a reel whose written text holds `https://depot.example/grivelle`
- **WHEN** its sheet is opened and the address is pressed
- **THEN** nothing is opened, and the address can be selected

#### Scenario: The screen is read offline
- **GIVEN** a copy that holds a reel with its screen text, and no network
- **WHEN** « Lire l'écran » is pressed
- **THEN** the whole written and shown texts are visible

#### Scenario: A long screen text is drawn whole
- **GIVEN** a reel whose written text has 20 000 characters
- **WHEN** its sheet is opened
- **THEN** its whole text is shown in order, in selectable texts of 4 000 characters at most

#### Scenario: Reading the screen keeps the reading position
- **GIVEN** a reel in progress at 40 %
- **WHEN** its sheet is opened, then closed with « OK »
- **THEN** the fiche is still at 40 %, and no reading position was written

#### Scenario: A sheet opened for a reel without any text is not an empty sheet
- **GIVEN** a reel whose voice is `no_speech` and whose screen is `blank`
- **WHEN** its fiche is opened, and its sheet is opened by its address
- **THEN** no button opens the sheet, and the sheet says the same as for an item that is gone
