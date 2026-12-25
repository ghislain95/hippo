# Delta for today-scene

## ADDED Requirements

### Requirement: The mascot answers the finger
Touched in the scene, the mascot SHALL answer at once in one of four ways, one after the other: it turns a loop on itself; it lets out bubbles and stretches; it dives and comes back; it sways. Each SHALL come with a ring on the water and a light tap of the iPhone. A touch made while it still answers SHALL only bring the ring and the tap. It SHALL not answer once the page is scrolled by more than 60 points, nor to a finger that scrolls. It MUST NOT be a control: it opens nothing, says nothing, and VoiceOver does not meet it (ADR-0051).

#### Scenario: Four touches give four answers
- **GIVEN** Aujourd'hui at its top
- **WHEN** the mascot is touched four times, each once the answer before has ended, then a fifth time
- **THEN** it turns, stretches among bubbles, dives, sways, then turns again, and is at its place after each

#### Scenario: A touch during an answer does not cut it
- **GIVEN** the mascot in the middle of its loop
- **WHEN** it is touched again
- **THEN** a ring and a tap come, the loop goes on to its end, and the next touch brings the second answer

#### Scenario: A finger that scrolls gets no answer
- **WHEN** a finger is put on the mascot and scrolls the page
- **THEN** the page is scrolled and the mascot only dives with it

#### Scenario: The mascot does not answer once it goes under
- **GIVEN** the page scrolled by 100 points
- **WHEN** the place of the mascot is touched
- **THEN** nothing answers

#### Scenario: The mascot asleep, reading or awake answers the same way
- **WHEN** the mascot is touched at 23:00, 15:00, then 09:00
- **THEN** it answers each time, and is again asleep, reading, then awake

#### Scenario: With reduced motion a touch does nothing
- **GIVEN** iOS set to reduce motion
- **WHEN** the mascot is touched
- **THEN** nothing moves and the iPhone does not tap

### Requirement: The mascot leaves bubbles where it goes under
When the scroll brings the mascot half under the front wave, a ring SHALL open on the water and bubbles SHALL rise there, once; fewer when it comes back up. Neither SHALL be seen with reduced motion, nor drawn again by the scroll (ADR-0051).

#### Scenario: Bubbles rise as the mascot goes under
- **GIVEN** Aujourd'hui at its top
- **WHEN** it is scrolled until the mascot is half under, a little further, then back to its top
- **THEN** a ring and bubbles were seen once on the way down, and fewer once on the way up

#### Scenario: No bubbles with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** Aujourd'hui is scrolled past its scene, then back
- **THEN** neither ring nor bubble is seen

### Requirement: Light plays on the water
Under the sun or the moon, glitter SHALL lie on the waves, across the sea with it and gone with it. By day, bands of shade SHALL pass slowly in the water, under what is written. What is written there MUST keep its contrast of 4.5:1 at every moment of their passage.

#### Scenario: The glitter follows the sun
- **WHEN** the scene is shown at 08:00, 13:00, 18:00, 20:05, then 23:00
- **THEN** glitter is under the sun at each of the first three, there is none at 20:05, and it is under the moon at 23:00

#### Scenario: The shade takes nothing from the texts
- **WHEN** the bands are laid over the water of every minute of the day, in both themes
- **THEN** what is written on it has at least the contrast it has without them

### Requirement: What lived in Aujourd'hui is still there
No change of the scene SHALL take away what lives in it: the mascot in the pose of the hour, that blinks, dives and leans with the scroll, and hops at « J'ai terminé »; three waves, each at its pace; the sun, the moon, the stars; the strip of water and its ink line; the blocks that enter once.

#### Scenario: Nothing that lived has left Aujourd'hui
- **GIVEN** an edition to read, items to read, at 09:00 then at 23:00
- **WHEN** Aujourd'hui is shown, scrolled past its scene and back, and « J'ai terminé » is touched
- **THEN** the pose, the blink, the dive and its lean, the hop, the three waves, the sun then the moon and its stars, the strip with its line, and the entrance of the blocks were each seen

## MODIFIED Requirements

### Requirement: A scene that follows the hour heads Aujourd'hui
Aujourd'hui SHALL open on a scene, the sea under the sky with the mascot in it (`ink-drawings`), which takes the look of the hour of the phone. Its colours SHALL be those of the night until 5:00, of the dawn at 6:40, of the morning at 8:40, of the afternoon at 14:00, of the evening at 18:30, of the dusk at 20:35 and of the night from 22:00, and go from one to the next minute by minute; the top of the sky alone, in the light theme, SHALL change at once twice a day, over the greys where nothing written would be readable. The sun SHALL cross the sky, set, and leave it to a moon that rises and sets too; the stars SHALL come and go with the dark. The mascot SHALL be asleep from 21:30, awake from 6:00, reading from 11:00, awake from 18:00. The scene SHALL change by itself while it is shown. In the dark theme its sky SHALL be dark at every hour. The day of the edition SHALL stay the one of Paris (RG-122).

#### Scenario: The scene has the look of the hour
- **WHEN** Aujourd'hui is shown at 05:00, 06:40, 08:40, 14:00, 18:30, 20:35, then 22:00
- **THEN** the scene has the colours of night, dawn, morning, afternoon, evening, dusk, then night

#### Scenario: The colours go from one hour to the next without a jump
- **WHEN** the colours of the scene are read at every minute of the day, in both themes
- **THEN** none changes by more than 2 parts in 255 from one minute to the next, but the top of the sky of the light theme, twice

#### Scenario: The sun sets and the moon rises
- **WHEN** the scene is shown at every minute from 19:00 to 22:00, then from 3:00 to 6:00
- **THEN** the sun goes under the horizon before the moon comes out of it, then the moon before the sun, neither by a jump

#### Scenario: The mascot sleeps, wakes and reads
- **WHEN** Aujourd'hui is shown at 23:00, 08:00, 15:00, then 19:00
- **THEN** the mascot is asleep, awake, reading, then awake

#### Scenario: Night falls while the scene is shown
- **GIVEN** Aujourd'hui shown at 21:29
- **WHEN** one minute passes
- **THEN** the sky is darker, and the mascot is asleep

#### Scenario: The dark theme keeps a dark sky in the morning
- **WHEN** Aujourd'hui is shown at 09:00 in the light theme, then in the dark one
- **THEN** the sky is light, then dark, and the mascot is awake in both

#### Scenario: The scene follows the phone, the edition follows Paris
- **GIVEN** a phone set to Tokyo time, at 08:00 there on 17 December, and a copy that holds the edition of 16 December
- **WHEN** Aujourd'hui is shown
- **THEN** the scene has the colours of 08:00, and « L'édition d'hier » is shown

### Requirement: What is written on the scene is readable at every hour
What the scene writes on its sky and on its water, the icons of its bar included, SHALL have a contrast of 4.5:1 at least on the colour under it, at every minute and in both themes, where the mascot shows through the water too. The clock and the icons SHALL keep it wherever the page rests, whatever slides under the bar. The status bar SHALL be light over a dark sky and dark over a light one, whatever the theme.

#### Scenario: Every hour is readable in both themes
- **WHEN** the colours of every minute of the day are checked in both themes
- **THEN** what is written on the sky, on the water, and on the water over the lightest colour of the mascot has a contrast of 4.5:1 at least

#### Scenario: The status bar and the buttons follow the sky
- **GIVEN** the light theme
- **WHEN** Aujourd'hui is shown at 09:00, then at 23:00
- **THEN** the status bar, « Capturer » and « Réglages » are dark, then light

#### Scenario: The clock and the buttons are readable wherever the page rests
- **GIVEN** each of the six moments, and the minutes before and after the sky changes at once, in both themes, on two sizes of iPhone, with something to do then with the date alone
- **WHEN** the page is scrolled by small steps through the whole scene and past it, down then up, and rests at each
- **THEN** at each the status bar, « Capturer » and « Réglages » have a contrast of 4.5:1 at least on the one colour that is under them

#### Scenario: Another screen takes the status bar back
- **GIVEN** the light theme, and Aujourd'hui shown at 23:00
- **WHEN** an item is opened, then closed
- **THEN** the status bar is the one of the theme on the item, and light again on Aujourd'hui

### Requirement: The scene moves only while it is seen
The waves SHALL drift slowly while the scene is seen, the stars twinkle, the glitter shimmer and the bands of shade pass; all SHALL come to rest with the mascot, and cost nothing, when another screen is shown, when the app leaves the foreground, once the scene is scrolled past, and after one minute; they SHALL move again when next shown. With reduced motion nothing in the scene SHALL move (ADR-0051).

#### Scenario: The waves drift
- **WHEN** Aujourd'hui is shown
- **THEN** the three waves drift, each at its own pace

#### Scenario: The light moves with the waves
- **WHEN** Aujourd'hui is shown at 09:00, then at 23:00
- **THEN** the glitter and the bands of shade move, then the glitter and the stars

#### Scenario: The waves rest when they are not seen
- **GIVEN** Aujourd'hui shown
- **WHEN** another screen is opened above it, then closed; the app leaves the foreground, then comes back; the scene is scrolled past, then shown again
- **THEN** all that moves in the scene is at rest in each of the three, and moves again after each

#### Scenario: The waves rest after a minute
- **GIVEN** Aujourd'hui shown
- **WHEN** one minute passes
- **THEN** all that moves in the scene and the mascot are at rest

#### Scenario: The waves are still with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** Aujourd'hui is shown
- **THEN** nothing in the scene moves, and its stars and its glitter are drawn

### Requirement: The scene leaves room for what follows, at any text size
The drawing above the water SHALL take 26 % of the height of the window, between 170 and 212 points, and 120 at the accessibility text sizes, and 7 points more over the mascot, so that the top of the scene never cuts it, whatever it does; what is written on the scene SHALL never be drawn over by the mascot nor cut by the end of the scene.

#### Scenario: The drawing is measured on each iPhone
- **WHEN** Aujourd'hui is shown in windows of 375 × 667, 393 × 852, then 440 × 956 points
- **THEN** the drawing above the water is 180, 219, then 219 points high

#### Scenario: The drawing gives its room to the largest texts
- **GIVEN** a review that waits
- **WHEN** Aujourd'hui is shown at an accessibility text size in a window of 375 × 667
- **THEN** the drawing above the water is 127 points high, and the sentence of the scene and its button have no limit of lines

#### Scenario: The top of the scene never cuts the mascot
- **GIVEN** the mascot at the highest of its own movement, on a light or a dark ground
- **WHEN** it gives each of its four answers, then hops at « J'ai terminé »
- **THEN** its crest and its edge stay in the scene at every moment
