# Delta for app-shell

## ADDED Requirements

### Requirement: The launch screen shows the mascot until the first screen can be read
At its launch, the app SHALL show the mascot on its line, still, on the background colour of the theme iOS reports, in light and in dark; a theme forced in Réglages SHALL change its colours once, as soon as the choice is read. The launch screen SHALL leave as soon as the first screen, whichever it is, shows what the copy answered, or why it cannot; 1.5 seconds at most after the app started to run, the screen being then shown as it is. It MUST NOT wait for the network, nor come back while the app runs. It SHALL leave by a fade of 200 milliseconds, the same with reduced motion (RG-97, ADR-0051).

#### Scenario: The launch screen has the colours of the page
- **WHEN** the configuration of the app is evaluated
- **THEN** its launch screen has, in light and in dark, the background token of that theme and the mascot drawn for it, as wide as the widest iPhone

#### Scenario: The launch screen leaves with the first screen readable
- **GIVEN** a copy that holds an item to read, slow to answer
- **WHEN** the app is opened
- **THEN** the launch screen is there until the copy answers, then leaves once, by a fade of 200 milliseconds, the item being in « À lire »

#### Scenario: The launch screen does not wait for the server
- **GIVEN** a copy that holds an item to read, and a server that does not answer
- **WHEN** the app is opened
- **THEN** the launch screen leaves, and the item is in « À lire »

#### Scenario: The first sync is not hidden by the launch screen
- **GIVEN** no copy, and a server slow to answer
- **WHEN** the app is opened
- **THEN** the launch screen leaves before the server answers, and « Première synchronisation » is visible

#### Scenario: A copy that cannot be opened is said at once
- **GIVEN** a copy that cannot be opened
- **WHEN** the app is opened
- **THEN** the launch screen leaves without waiting for its limit, and « Copie locale indisponible » is visible

#### Scenario: The launch screen has a limit
- **GIVEN** a copy that never answers
- **WHEN** 1.5 seconds pass after the start of the app
- **THEN** the launch screen leaves, and Aujourd'hui shows its date and its buttons

#### Scenario: Opened on an event, the app waits for that event
- **GIVEN** a copy that holds the edition of the day, slow to answer
- **WHEN** the app is opened by the link of one of its events
- **THEN** the launch screen leaves once the title of that event is shown

#### Scenario: The launch screen fades with reduced motion too
- **GIVEN** iOS set to reduce motion
- **WHEN** the app is opened
- **THEN** the launch screen leaves by the same fade

### Requirement: A screen with nothing to show says so in one form
A screen that has nothing to show, or cannot show it, SHALL say it in one form: a drawing, a title read as a header, a short text when the title is not enough, and one button at most, when there is something to do. The drawing SHALL be silent to VoiceOver. The same cause SHALL have the same icon on every screen: a server that does not answer, a refused access, a failure. An error of the server SHALL always offer « Réessayer ». A part of a screen that shows something else SHALL keep its discreet line (RG-97).

#### Scenario: The same cause has the same icon everywhere
- **WHEN** the library without any copy, the review, a shopping list never received and « Ta veille » are shown with a server that does not answer, then with a refused access, then with an error `500`
- **THEN** the four have the same icon for each cause, and « Réessayer »

#### Scenario: What is no longer there is said in the same form
- **WHEN** an item, an event, an edition, a followed event, a source and a topic that the app no longer holds are opened
- **THEN** each screen shows a drawing over « Cet élément n'est plus dans ta bibliothèque. », « Cette édition n'est plus disponible. » twice, « Cette nouvelle suivie n'est plus disponible. », « Cette source n'existe plus. » and « Ce thème n'existe plus. », without any button

#### Scenario: VoiceOver reads the title then the text
- **WHEN** a screen with nothing to show is read by VoiceOver
- **THEN** its title is a header, then come its text and its button, and its drawing is not met

## MODIFIED Requirements

### Requirement: An unknown link is said in French
A link to no screen of the app SHALL show « Page introuvable », « Ce lien ne mène à aucune page de Hippo. » and « Aller à Aujourd'hui », which shows Aujourd'hui.

#### Scenario: An unknown link offers to go to Aujourd'hui
- **WHEN** the app is opened on an unknown link and « Aller à Aujourd'hui » is pressed
- **THEN** « Page introuvable » and « Ce lien ne mène à aucune page de Hippo. » were visible, and Aujourd'hui is shown, with one set of tabs only
