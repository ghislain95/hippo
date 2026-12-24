# Delta for app-shell

## ADDED Requirements

### Requirement: The colours of the theme are readable
In both themes, every colour the app writes with SHALL have a contrast of 4.5:1 at least on the page, on a card and on a quiet surface; so SHALL what is written on a filled control. A colour that only marks SHALL have 3:1 at least on them, and MUST NOT write a text nor be the only bearer of an information.

#### Scenario: Every text colour is readable on every surface
- **WHEN** the colours of text, muted text, links, success, warning and danger are checked on the page, a card and a quiet surface, in both themes
- **THEN** each pair has a contrast of 4.5:1 at least

#### Scenario: What is written on a filled control is readable
- **WHEN** the texts written on the main button, on a selected control and on the four backgrounds of a swiped row are checked in both themes
- **THEN** each has a contrast of 4.5:1 at least

#### Scenario: Any tinted surface keeps its texts readable
- **WHEN** a card is tinted with any colour, in both themes
- **THEN** the text, the muted text and the links on it have a contrast of 4.5:1 at least

### Requirement: Ink acts, teal links, vermilion signals
The main button SHALL be filled with ink in the light theme and with ivory in the dark one; links and selection SHALL be teal; vermilion SHALL be kept for what waits to be read, in the app and in the widget, whose label, or the header of the widget, still says so.

#### Scenario: The main button is in ink
- **WHEN** « Réessayer » is shown in the light theme, then in the dark one
- **THEN** it is filled with ink, then with ivory, and its text has the colour of the page

#### Scenario: What is unread is marked in vermilion
- **GIVEN** an item to read, and an unread event of the edition
- **WHEN** the row of the first and the line of the second are shown in both themes
- **THEN** each has a vermilion dot, « À lire » is read for the first, and the label of the second still says it is not read

### Requirement: Titles are in the title font
The titles of the screens, of the fiches, of their sections, of the cards of the review and of the messages SHALL be in Instrument Serif, embedded in the app, never downloaded; every other text, the title of an item in a list, card or row, included, SHALL stay in the iPhone's font. Without that font a title SHALL still be written in full, in bold, in the iPhone's font.

#### Scenario: Titles and texts have each their font
- **WHEN** Aujourd'hui, the shelves of the library, a fiche with its sections, the review and an empty state are shown
- **THEN** their titles are in Instrument Serif, and their other texts are not

#### Scenario: A title without its font is still a bold title
- **WHEN** a title is drawn
- **THEN** it asks for the bold weight, which iOS gives in its own font when Instrument Serif is missing

#### Scenario: The build embeds the title font with its licence
- **WHEN** the configuration of the app is evaluated
- **THEN** it embeds a font file that is in the repository, whose family is the one the titles ask for, with its licence beside it

#### Scenario: The large title of a tab follows the text size
- **WHEN** Aujourd'hui is shown at the standard text size, at the largest standard one, then at the largest accessibility one
- **THEN** its large title is in Instrument Serif, at 44, 52, then 78 points

### Requirement: The icon of the app follows the appearance of the home screen
The icon SHALL show the mascot, in one drawing for each appearance of the iOS home screen: light, dark and tinted.

#### Scenario: The icon has its three appearances
- **WHEN** the configuration of the app is evaluated
- **THEN** it gives a light, a dark and a tinted icon, three different images of 1024 × 1024 pixels without transparency

### Requirement: The launch screen shows the mascot on the page
Until its first screen is ready, the app SHALL show the mascot, still, on the background colour of the theme iOS reports, in light and in dark.

#### Scenario: The launch screen has the colours of the page
- **WHEN** the configuration of the app is evaluated
- **THEN** its launch screen has, in light and in dark, the background token of that theme and the mascot drawn for it

## MODIFIED Requirements

### Requirement: The theme follows the iOS appearance
Unless Réglages forces « Clair » or « Sombre » (`settings-screen`), the app SHALL use the light theme when iOS is in light appearance or reports none, and the dark theme when iOS is in dark appearance, for its screens and its bars; every colour SHALL come from the theme tokens, except those of a category, drawn from the colour the server sends (RG-59), of the code, and of the drawings.

#### Scenario: Dark appearance
- **WHEN** iOS reports the dark appearance and Aujourd'hui is shown
- **THEN** its background and text use the dark tokens

#### Scenario: Light appearance
- **WHEN** iOS reports the light appearance and Aujourd'hui is shown
- **THEN** its background and text use the light tokens

#### Scenario: No appearance reported
- **WHEN** iOS reports no appearance and Aujourd'hui is shown
- **THEN** it uses the light tokens

#### Scenario: A forced theme wins over iOS
- **GIVEN** « Sombre » chosen in Réglages
- **WHEN** iOS reports the light appearance and Aujourd'hui is shown
- **THEN** its background and text use the dark tokens

### Requirement: Text sizes follow the iOS text size setting
Every text the app draws SHALL take its size from the theme's text sizes, those of the titles included, and SHALL keep font scaling enabled, so that the iOS text size setting (Dynamic Type) enlarges or reduces it. The texts of the native bars (tabs, titles, search) are drawn by iOS; the app SHALL give the large title the size iOS would have given it at each setting; a button the app draws in a native bar may be reduced to fit it.

#### Scenario: Texts of the home screen scale
- **WHEN** Aujourd'hui (the screen the app opens on), the shelves of the library with their categories, types and tags unfolded, a list, the sheet « Filtrer », an item, the sheet « Nouvelle catégorie » and Réglages are shown
- **THEN** every text has a font size from the theme's text sizes and none disables font scaling

### Requirement: A category colour is drawn in the shade of the theme
The app SHALL draw a category colour in the tones of the art direction, without ever changing the colour stored (RG-59). A colour of the category palette, case ignored, SHALL have one shade for the light theme, one for the dark theme, and one for a filled surface, the same in both, with the colour written on it. Any other colour SHALL keep its hue: darkened in the light theme, lightened in the dark one, by the least that gives it a contrast of 4.5:1 on a card; a surface filled with it SHALL carry white. A value that is not a colour SHALL be drawn as the theme's accent.

#### Scenario: A palette colour keeps its light shade in the light theme
- **GIVEN** iOS in light appearance and an item of Dev coloured `#3F71D3`
- **WHEN** its row is shown in a list of the library
- **THEN** its icon is drawn `#34587C`

#### Scenario: A palette colour takes its dark pair in the dark theme
- **GIVEN** iOS in dark appearance and an item of Dev coloured `#3F71D3`
- **WHEN** its row is shown in a list of the library
- **THEN** its icon is drawn `#8FB3D6`

#### Scenario: A colour outside the palette is lightened in the dark theme
- **GIVEN** iOS in dark appearance and an item of a category coloured `#3A5BC7`, outside the palette
- **WHEN** its row is shown in a list of the library
- **THEN** its icon is drawn lighter than `#3A5BC7` and has a contrast of 4.5:1 at least on the dark surface

#### Scenario: A colour outside the palette is darkened in the light theme
- **GIVEN** iOS in light appearance and an item of a category coloured `#FFFF00`, outside the palette
- **WHEN** its row is shown in a list of the library
- **THEN** its icon is drawn darker than `#FFFF00` and has a contrast of 4.5:1 at least on the light surface

#### Scenario: A colour already readable in the dark theme is kept
- **GIVEN** iOS in dark appearance and a category coloured `#FFFF00`, outside the palette
- **WHEN** its colour is drawn
- **THEN** it is `#FFFF00`

#### Scenario: A colour already readable in the light theme is kept
- **GIVEN** iOS in light appearance and a category coloured `#3A5BC7`, outside the palette
- **WHEN** its colour is drawn
- **THEN** it is `#3A5BC7`

#### Scenario: Every pair is readable in its theme
- **WHEN** the nine colours of the category palette are checked
- **THEN** each light shade has a contrast of 4.5:1 at least on the light surface, and each dark shade one of 4.5:1 at least on the dark surface

#### Scenario: Every filled surface carries a readable text
- **WHEN** a surface is filled with each colour of the palette, with any other colour, and for an item without category
- **THEN** what is written on it has a contrast of 4.5:1 at least, in ink on the ochre and in white on every other
