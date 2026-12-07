# Spec Delta

## REMOVED Requirements

### Requirement: Any other fiche falls back without hiding anything
**Reason**: Its scenario « A recipe fiche is shown by the fallback » no longer holds: a recipe has its own template.
**Migration**: Replaced by « A fiche without its own template falls back without hiding anything » below, which keeps the unreadable fiche and adds an unknown template and an unreadable recipe.

## ADDED Requirements

### Requirement: A fiche without its own template falls back without hiding anything
A fiche whose template has no template in the app, or that the app cannot read as its template, SHALL be shown by the fallback: every string and number of the fiche in its order, its code blocks as code blocks; nothing of the fiche is ever hidden (RG-41, ADR-0011).

#### Scenario: A fiche of a template the app does not know is shown by the fallback
- **GIVEN** an item whose fiche says `event`, with a text, a number and a list of texts
- **WHEN** its fiche is opened
- **THEN** every string and number of the fiche is visible, in its order

#### Scenario: A fiche the app cannot read is shown by the fallback
- **GIVEN** an item whose fiche says `tech_article` but whose `details` is a text instead of a list
- **WHEN** its fiche is opened
- **THEN** every string of the fiche is visible and the screen shows no error

#### Scenario: A recipe the app cannot read is shown by the fallback
- **GIVEN** an item whose fiche is the `recipe` example with `ingredients` as a text
- **WHEN** its fiche is opened
- **THEN** every string and number of the fiche is visible, and no ingredient can be ticked

### Requirement: The tip template shows every part of its fiche
A fiche of template `tip` SHALL show « Astuce », the « Étapes » numbered, « Matériel » and « Précautions », each list in its order, an empty list without its heading, every text as written (RG-40, RG-41, RG-42, RG-43, ADR-0011).

#### Scenario: A tip fiche is shown whole
- **GIVEN** an item whose fiche is the `tip` example
- **WHEN** its fiche is opened
- **THEN** every text of the fiche is visible under « Astuce », « Étapes », « Matériel » and « Précautions », and the steps are numbered 1 to 3

#### Scenario: A tip in one sentence has only its tip
- **GIVEN** the `tip` example with no step, no material and no warning
- **WHEN** its fiche is opened
- **THEN** « Astuce » and its text are visible, and neither « Étapes », « Matériel » nor « Précautions » is

### Requirement: The recipe template shows every part of its fiche
A fiche of template `recipe` SHALL show « Portions », « Préparation » and « Cuisson » (in minutes, « N min ») when not null, « Ingrédients » with each quantity, name and note, the « Étapes » numbered and « Conseils », every text and number as written, an empty list or a null value without its label (RG-40, RG-41, RG-42, RG-43, ADR-0011).

#### Scenario: A recipe fiche is shown whole
- **GIVEN** an item whose fiche is the `recipe` example
- **WHEN** its fiche is opened
- **THEN** « Portions » « 2 personnes », « Préparation » « 5 min », « Cuisson » « 10 min », every ingredient with its quantity and its note, the steps numbered 1 to 3 and « Conseils » with its text are visible

#### Scenario: Unknown times are left out
- **GIVEN** the `recipe` example with `servings`, `prep_minutes` and `cook_minutes` null and no tip
- **WHEN** its fiche is opened
- **THEN** neither « Portions », « Préparation », « Cuisson » nor « Conseils » is visible

### Requirement: The ingredients of a recipe are grouped as in its export
The ingredients SHALL keep their order; each run of consecutive ingredients of the same non-null group SHALL be under the group's name; once the fiche has a group, each run without group (null or blank) SHALL be under « Autres ingrédients »; a recipe without any group SHALL show one list without sub-heading (RG-41, RG-43).

#### Scenario: Grouped ingredients are under their group
- **GIVEN** a recipe whose ingredients are farine and beurre in « Pâte », pommes in « Garniture », then sel without group
- **WHEN** its fiche is opened
- **THEN** « Pâte » comes before farine and beurre, « Garniture » before pommes, and « Autres ingrédients » before sel

#### Scenario: A recipe without group has no sub-heading
- **GIVEN** the `recipe` example, whose ingredients have no group
- **WHEN** its fiche is opened
- **THEN** « Autres ingrédients » is not visible and the four ingredients follow « Ingrédients »

### Requirement: An ingredient is ticked while the fiche is open
Pressing an ingredient's row SHALL tick it, shown checked and struck through, and pressing it again SHALL untick it; ticks SHALL last while the fiche stays open, the app in the background included, SHALL never be sent to the server nor written to the copy or the queue, and SHALL be gone when the fiche is opened again (RG-44, decided by Ghislain on 7 December 2026).

#### Scenario: Pressing an ingredient ticks and unticks it
- **GIVEN** the fiche of the `recipe` example
- **WHEN** « spaghetti » is pressed, then pressed again
- **THEN** it is announced checked, then not checked, and no request was sent

#### Scenario: Ticks are forgotten when the fiche is left
- **GIVEN** the fiche of the `recipe` example with « spaghetti » ticked
- **WHEN** the fiche is left, then opened again
- **THEN** no ingredient is ticked

### Requirement: Pas à pas shows a recipe one step at a time
« Pas à pas » SHALL open a full-screen mode whose first page is « Ingrédients » (the same ticks as the fiche), then one page per step in large text, titled « Étape N sur M », with « Précédente » and « Suivante », « Terminé » on the last step closing the mode, and « Fermer » always (RG-43, ADR-0011, decided by Ghislain on 7 December 2026).

#### Scenario: Pas à pas walks through the ingredients then each step
- **GIVEN** the fiche of the `recipe` example
- **WHEN** « Pas à pas » is pressed, then « Suivante » three times, then « Terminé »
- **THEN** « Ingrédients » is shown first, then « Étape 1 sur 3 », « Étape 2 sur 3 » and « Étape 3 sur 3 » with each step's text, « Terminé » replaces « Suivante » on the last step, and the fiche is shown again

#### Scenario: Ticks are shared between the fiche and Pas à pas
- **GIVEN** the fiche of the `recipe` example with « spaghetti » ticked
- **WHEN** « Pas à pas » is opened, « parmesan râpé » is ticked there, then « Fermer » is pressed
- **THEN** « spaghetti » was ticked in Pas à pas, and both are ticked on the fiche

#### Scenario: Précédente goes back a page
- **GIVEN** Pas à pas open on « Étape 2 sur 3 »
- **WHEN** « Précédente » is pressed
- **THEN** « Étape 1 sur 3 » is shown

### Requirement: The screen stays awake while Pas à pas is open
While Pas à pas is open the app SHALL keep the screen from sleeping, and SHALL let it sleep again as soon as the mode is closed or the fiche is left; the fiche alone SHALL never keep the screen awake (ADR-0011, decided by Ghislain on 7 December 2026).

#### Scenario: Opening Pas à pas keeps the screen awake until it closes
- **GIVEN** the fiche of the `recipe` example
- **WHEN** « Pas à pas » is opened, then « Fermer » is pressed
- **THEN** the screen was kept awake once while the mode was open, and released when it closed

#### Scenario: The fiche of a recipe does not keep the screen awake
- **GIVEN** the fiche of the `recipe` example
- **WHEN** it is opened and scrolled
- **THEN** the screen is never kept awake

### Requirement: The place template shows every part of its fiche
A fiche of template `place` SHALL show « Lieu », « Type de lieu », « Ville » and « Adresse » (a null value without its label), « Ouvrir dans Plans » (which carries `maps_query`, a search text, as the export's link does), « À faire », « Infos pratiques », « Meilleur moment » and « Site » with its label and URL, every text as written, an empty list or a null value without its label (RG-40, RG-41, RG-42, RG-43, ADR-0011).

#### Scenario: A place fiche is shown whole
- **GIVEN** an item whose fiche is the `place` example
- **WHEN** its fiche is opened
- **THEN** « Café Exemple », « café, brunch », « Lille », « Ouvrir dans Plans » and every text of the fiche but `maps_query` (carried by the button) are visible, and neither « Adresse » nor « Site » is

#### Scenario: A place with an address and a website shows both
- **GIVEN** the `place` example with an address and the website « Site officiel » `https://example.com/cafe`
- **WHEN** its fiche is opened
- **THEN** « Adresse » with the address, « Site », « Site officiel » and `https://example.com/cafe` are visible

### Requirement: Ouvrir dans Plans opens Apple Plans on the place
« Ouvrir dans Plans » SHALL open `https://maps.apple.com/?q=` followed by the fiche's `maps_query`, percent-encoded, outside the app; a failure to open SHALL be said under the button (RG-45, ADR-0011).

#### Scenario: Ouvrir dans Plans opens the search of the place
- **GIVEN** the fiche of the `place` example
- **WHEN** « Ouvrir dans Plans » is pressed
- **THEN** the app asks iOS to open `https://maps.apple.com/?q=Caf%C3%A9%20Exemple%20Vieux-Lille%20Lille`

#### Scenario: A failed opening is said
- **GIVEN** the fiche of the `place` example and iOS refusing to open the URL
- **WHEN** « Ouvrir dans Plans » is pressed
- **THEN** a message says the link could not be opened, and the fiche stays shown

### Requirement: The resource template shows every part of its fiche
A fiche of template `resource` SHALL show « Nom », « Lien » with the URL (opened outside the app when `http` or `https`), « Prix ou licence », « C'est quoi », « Cas d'usage », « Quand l'utiliser » and « Alternatives », each alternative's name followed by its note when there is one, every text as written, a null value or an empty list without its label (RG-40, RG-41, RG-42, RG-43, ADR-0011).

#### Scenario: A resource fiche is shown whole
- **GIVEN** an item whose fiche is the `resource` example
- **WHEN** its fiche is opened
- **THEN** every text of the fiche is visible, `https://example.com/sqlite-inspect` is under « Lien », « sqlite3 » is followed by its note, and « Prix ou licence » is not visible

#### Scenario: A resource without link nor alternatives hides their labels
- **GIVEN** the `resource` example with `url`, `when_to_use` null and no alternative
- **WHEN** its fiche is opened
- **THEN** neither « Lien », « Quand l'utiliser » nor « Alternatives » is visible

#### Scenario: The link of a resource opens outside the app
- **GIVEN** the fiche of the `resource` example
- **WHEN** its link is pressed
- **THEN** the app asks iOS to open `https://example.com/sqlite-inspect`

### Requirement: The note template shows every part of its fiche
A fiche of template `note` SHALL show « L'idée », « Points clés » and « Pistes », every text as written, an empty list without its heading; the text of a note item SHALL stay shown whole below it (RG-40, RG-41, RG-42, RG-43, RG-45, ADR-0011).

#### Scenario: A note fiche is shown whole
- **GIVEN** a note item whose fiche is the `note` example
- **WHEN** its fiche is opened
- **THEN** every text of the fiche is visible under « L'idée », « Points clés » and « Pistes », and « Texte de la note » with the note's text follows

#### Scenario: A note in one idea has only its idea
- **GIVEN** the `note` example with no key point and no lead
- **WHEN** its fiche is opened
- **THEN** neither « Points clés » nor « Pistes » is visible

### Requirement: Code is coloured by its language
A code block whose language the app knows SHALL colour its keywords, strings, comments, numbers, types and functions, with colours readable in the light and dark themes; a block whose language the app does not know, or `text`, SHALL be shown plain; colouring SHALL never change the code shown, selected or copied (RG-41, ADR-0011, decided by Ghislain on 7 December 2026).

#### Scenario: A Go block is coloured and unchanged
- **GIVEN** a code block in `go` « // ok\nfunc main() { return \"x\" } »
- **WHEN** its fiche is opened
- **THEN** the code shown is exactly the stored code, and `func`, the string `"x"` and the comment each have a colour other than the text's

#### Scenario: A block in an unknown language is plain
- **GIVEN** a code block in `text` and one in `brainfuck`
- **WHEN** its fiche is opened
- **THEN** both show their code exactly as stored, in the text's colour

#### Scenario: Copier copies the exact code of a coloured block
- **GIVEN** a fiche with a code block in `java`
- **WHEN** « Copier » is pressed
- **THEN** the clipboard received the exact code

#### Scenario: The colours follow the theme
- **GIVEN** a code block in `go`, shown in the light theme then in the dark theme
- **WHEN** its fiche is opened in each
- **THEN** the colour of `func` differs between the two themes, and each differs from the text's colour of its theme
