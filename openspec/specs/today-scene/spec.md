# today-scene Specification

## Purpose
The top of Aujourd'hui: a sea under a sky that takes the look of the hour of the phone, the mascot in it, and the one thing to do now, the review of the night or the item to resume. How it moves with the scroll, what its bar shows, and what of it stays still.

## Requirements

### Requirement: A scene that follows the hour heads Aujourd'hui
Aujourd'hui SHALL open on a scene, the sea under the sky with the mascot in it (`ink-drawings`), which takes the look of the hour of the phone: night from 21:30, dawn from 6:00, morning from 7:30, afternoon from 11:00, evening from 18:00, dusk from 20:00. The mascot SHALL be asleep at night, reading in the afternoon, awake otherwise. The scene SHALL change by itself while it is shown. In the dark theme its sky SHALL be dark at every hour. The day of the edition SHALL stay the one of Paris (RG-122).

#### Scenario: The scene has the look of the hour
- **WHEN** Aujourd'hui is shown at 05:59, 06:00, 07:30, 11:00, 18:00, 20:00, then 21:30
- **THEN** the scene has the colours of night, dawn, morning, afternoon, evening, dusk, then night

#### Scenario: The mascot sleeps, wakes and reads
- **WHEN** Aujourd'hui is shown at 23:00, 08:00, 15:00, then 19:00
- **THEN** the mascot is asleep, awake, reading, then awake

#### Scenario: Night falls while the scene is shown
- **GIVEN** Aujourd'hui shown at 21:29
- **WHEN** one minute passes
- **THEN** the scene has the colours of night, and the mascot is asleep

#### Scenario: The dark theme keeps a dark sky in the morning
- **WHEN** Aujourd'hui is shown at 09:00 in the light theme, then in the dark one
- **THEN** the sky is light, then dark, and the mascot is awake in both

#### Scenario: The scene follows the phone, the edition follows Paris
- **GIVEN** a phone set to Tokyo time, at 08:00 there on 17 December, and a copy that holds the edition of 16 December
- **WHEN** Aujourd'hui is shown
- **THEN** the scene has the colours of morning, and « L'édition d'hier » is shown

### Requirement: What is written on the scene is readable at every hour
What the scene writes on its sky and on its water, the icons of its bar included, SHALL have a contrast of 4.5:1 at least on the colour under it, at every hour and in both themes, where the mascot shows through the water too. The clock and the icons SHALL keep it wherever the page rests, whatever slides under the bar. The status bar SHALL be light over a dark sky and dark over a light one, whatever the theme.

#### Scenario: Every hour is readable in both themes
- **WHEN** the colours of the six moments are checked in both themes
- **THEN** what is written on the sky, on the water, and on the water over the lightest colour of the mascot has a contrast of 4.5:1 at least

#### Scenario: The status bar and the buttons follow the sky
- **GIVEN** the light theme
- **WHEN** Aujourd'hui is shown at 09:00, then at 23:00
- **THEN** the status bar, « Capturer » and « Réglages » are dark, then light

#### Scenario: The clock and the buttons are readable wherever the page rests
- **GIVEN** each of the six moments, in both themes, on two sizes of iPhone, with something to do then with the date alone
- **WHEN** the page is scrolled by small steps through the whole scene and past it, down then up, and rests at each
- **THEN** at each the status bar, « Capturer » and « Réglages » have a contrast of 4.5:1 at least on the one colour that is under them

#### Scenario: Another screen takes the status bar back
- **GIVEN** the light theme, and Aujourd'hui shown at 23:00
- **WHEN** an item is opened, then closed
- **THEN** the status bar is the one of the theme on the item, and light again on Aujourd'hui

### Requirement: The mascot dives as the page is scrolled
While the page is scrolled, the mascot SHALL sink under the front wave faster than the page and lean forward, 46° at most, and come back to its place at the top; the sun and the waves behind SHALL follow by smaller shares. What is written on the scene SHALL follow the page, whole and at its full strength. No image SHALL be made nor drawn again by the scroll (ADR-0051).

#### Scenario: The mascot dives
- **GIVEN** Aujourd'hui at its top
- **WHEN** it is scrolled by 200 points, then back to its top
- **THEN** the mascot is 124 points lower in the scene and leans by 34°, then is upright at its place

#### Scenario: The scroll draws nothing again
- **GIVEN** Aujourd'hui at its top
- **WHEN** it is scrolled through the whole scene by twenty steps
- **THEN** the drawings of the scene were rendered again once in all, when the bar turned to the water, and none was by the scroll itself

#### Scenario: The mascot keeps still with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** Aujourd'hui is scrolled by 200 points
- **THEN** the mascot, the sun and the waves keep their place in the scene

### Requirement: The sea stays at the top once the scene is passed
The top of the sky SHALL stay under the native bar while the scene is scrolled under it. Once the last of its waves has passed there, the bar SHALL turn to their water, with « Aujourd'hui », « Capturer », « Réglages » and the clock readable on it: by itself in 200 ms, wherever the page stops, and at once with reduced motion. Once the end of the scene passes, the ink line SHALL end that water, and the page SHALL slide under it; back up, the line then the water SHALL be gone. No text of the scene SHALL be seen under the title nor under the clock. The title SHALL be read by VoiceOver at any scroll, and the back button of a screen opened from Aujourd'hui SHALL say « Aujourd'hui ».

#### Scenario: The strip comes when the scene is passed
- **GIVEN** a long edition, and Aujourd'hui at its top
- **WHEN** it is scrolled past the scene, then back to its top
- **THEN** the strip was shown with « Aujourd'hui » in ivory, then neither the strip nor the title is seen

#### Scenario: The strip has the colour of the water it follows
- **WHEN** the scene is passed at 09:00, then at 23:00
- **THEN** the strip has the colour of the near water of each hour

#### Scenario: « J'ai terminé » brings the scene back
- **GIVEN** an edition to read, scrolled to its end
- **WHEN** « J'ai terminé » is touched
- **THEN** the screen is back at its top, and the strip is gone

#### Scenario: The title is there at the top too
- **WHEN** Aujourd'hui is shown at its top, then an item is opened from it
- **THEN** the native title of the first was « Aujourd'hui », and the way back of the second says « Aujourd'hui »

### Requirement: The scene moves only while it is seen
The waves SHALL drift slowly while the scene is seen, and SHALL come to rest with the mascot, and cost nothing, when another screen is shown, when the app leaves the foreground, once the scene is scrolled past, and after one minute; they SHALL move again when next shown. With reduced motion nothing in the scene SHALL move (ADR-0051).

#### Scenario: The waves drift
- **WHEN** Aujourd'hui is shown
- **THEN** the three waves drift, each at its own pace

#### Scenario: The waves rest when they are not seen
- **GIVEN** Aujourd'hui shown
- **WHEN** another screen is opened above it, then closed; the app leaves the foreground, then comes back; the scene is scrolled past, then shown again
- **THEN** the waves are at rest in each of the three, and drift again after each

#### Scenario: The waves rest after a minute
- **GIVEN** Aujourd'hui shown
- **WHEN** one minute passes
- **THEN** the waves and the mascot are at rest

#### Scenario: The waves are still with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** Aujourd'hui is shown
- **THEN** the waves and the mascot do not move

### Requirement: The blocks under the scene enter once
The sections of the edition, « Reprendre la lecture », « À lire » and the item that comes back up, when laid out below the visible area at the opening, SHALL enter the first time a scroll of the user reaches them, as `app-motion` says (« What is further down enters once, when it first comes into view »); the scene and its text SHALL be there at once (ADR-0051).

#### Scenario: « À lire » enters when the scroll reaches it
- **GIVEN** a long edition, with « À lire » below the visible area
- **WHEN** the user scrolls to « À lire », away, then back
- **THEN** each of its cards entered once, with its buttons, the first time the scroll reached it, and the sentence of the scene was visible from the first drawing

#### Scenario: The return to the top hides nothing
- **GIVEN** a long edition whose end was reached by the scroll
- **WHEN** « J'ai terminé » is touched
- **THEN** every block of the screen is fully visible

### Requirement: The mascot greets the end of the edition
When « J'ai terminé » is touched, the mascot SHALL hop once, the screen being back at its top. It MUST NOT once a finger has touched the page on its way back or the page has stopped elsewhere, for an edition read on another iPhone, at the opening of the app, nor with reduced motion (RG-123).

#### Scenario: The mascot hops once
- **GIVEN** an edition to read
- **WHEN** « J'ai terminé » is touched
- **THEN** the mascot rises and comes back to its place once

#### Scenario: The mascot does not hop once the page is taken back by a finger
- **GIVEN** « J'ai terminé » just touched, the screen on its way back to its top
- **WHEN** a finger takes the page and brings it to its top itself
- **THEN** the mascot does not hop

#### Scenario: The mascot does not hop for an edition read elsewhere
- **GIVEN** an edition shown to read
- **WHEN** a sync gives it as read
- **THEN** the mascot does not hop

#### Scenario: The mascot does not hop with reduced motion
- **GIVEN** an edition to read, and iOS set to reduce motion
- **WHEN** « J'ai terminé » is touched
- **THEN** the mascot keeps its place

### Requirement: The scene leaves room for what follows, at any text size
The drawing above the water SHALL take 26 % of the height of the window, between 170 and 212 points, and 120 at the accessibility text sizes; what is written on the scene SHALL never be drawn over by the mascot nor cut by the end of the scene.

#### Scenario: The drawing is measured on each iPhone
- **WHEN** Aujourd'hui is shown in windows of 375 × 667, 393 × 852, then 440 × 956 points
- **THEN** the drawing above the water is 173, 212, then 212 points high

#### Scenario: The drawing gives its room to the largest texts
- **GIVEN** a review that waits
- **WHEN** Aujourd'hui is shown at an accessibility text size in a window of 375 × 667
- **THEN** the drawing above the water is 120 points high, and the sentence of the scene and its button have no limit of lines

### Requirement: VoiceOver reads the scene in words
The sea, the sky, the sun and the mascot SHALL be hidden from VoiceOver. It SHALL read the date, then the sentence as a header, then the button, whose label SHALL be understood alone. The hour SHALL never be the only bearer of an information.

#### Scenario: VoiceOver reads the date, the sentence, then the button
- **GIVEN** six items analysed since the review, a proposed category and a proposed type
- **WHEN** the elements of the scene are read in order
- **THEN** they are the date, « J'ai rangé 6 éléments. » as a header, « 1 catégorie et 1 type proposés », and the button « Faire la revue, 6 éléments rangés, 1 catégorie et 1 type proposés », and nothing else
