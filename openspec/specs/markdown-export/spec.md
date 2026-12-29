# markdown-export Specification

## Purpose
Describes the Markdown export of `GET /api/export`: a zip archive, built on demand and streamed, that gives the user every live item as one Markdown file in its category folder, with its front matter, capture note with what it left out, added and asked, fiche with its free sections, links to other fiches, annotations and images, readable in Obsidian, and never stored (RG-91, RG-92, ADR-0007).

Terms used below: **the user** is the authenticated user, **another user** a second user of the same database; **the archive** is the body of a `200` answer to `GET /api/export`; **the root folder** is the folder `hippo-export-<date>/` that holds every entry of the archive; **an item's file** is its Markdown file in the archive; **AI text** is any text of a fiche. Every scenario runs on a real SQLite database with every migration applied and real image files in the assets directory; dates come from a clock the test sets; states the API cannot produce (a category gone under an item, a missing image file) are written by test fixtures. The French labels and the Markdown of each fiche field are the table « Labels and rendering » of the design.

## Requirements

### Requirement: The export answers a zip archive of the user's live items
`GET /api/export` SHALL answer `200` with `Content-Type: application/zip`, `Content-Disposition: attachment; filename="hippo-export-<date>.zip"` where `<date>` is the request's date in Paris time (`YYYY-MM-DD`), `Cache-Control: no-store`, and no `Content-Length`. Every entry SHALL sit under the root folder of the same name. The archive SHALL hold one Markdown file per live item of the user, and nothing for a deleted item (RG-79, RG-91).

#### Scenario: The archive holds one Markdown file per live item
- **GIVEN** a user with a link, an image and a note, all live
- **WHEN** the user sends `GET /api/export`
- **THEN** the answer is `200` `application/zip` with `Cache-Control: no-store` and no `Content-Length`, and the archive opens and holds exactly three Markdown files, all under the root folder

#### Scenario: The archive is named after the Paris date
- **GIVEN** the clock at 6 December 2026, 23:30 UTC, which is 7 December at 0:30 in Paris
- **WHEN** the user sends `GET /api/export`
- **THEN** `Content-Disposition` is `attachment; filename="hippo-export-2026-12-07.zip"` and the root folder is `hippo-export-2026-12-07/`

#### Scenario: A deleted item is not exported
- **GIVEN** two items, one of them deleted by the user
- **WHEN** the user sends `GET /api/export`
- **THEN** the archive holds one Markdown file, and no text and no image of the deleted item

#### Scenario: A user without items gets an empty archive
- **GIVEN** a user who never captured anything
- **WHEN** the user sends `GET /api/export`
- **THEN** the answer is `200` and the archive opens and holds no Markdown file

### Requirement: Each item is in the folder of its category
An item's file SHALL be, once, in the folder of its main category under the root folder, nested as the categories are, whatever the depth (`<root category>/<sub-category>/…/`), for an active or a proposed category alike. An item without a category, or whose category no longer exists, SHALL be in the folder `À trier/` (RG-50, RG-51, RG-91).

#### Scenario: An item in a sub-category is in its nested folder
- **GIVEN** an item in the sub-category « Spring » of the root category « Java »
- **WHEN** the user exports
- **THEN** its file is under `Java/Spring/`

#### Scenario: An item in a proposed category is in its folder
- **GIVEN** an item in the proposed root category « Jardinage »
- **WHEN** the user exports
- **THEN** its file is under `Jardinage/`

#### Scenario: An item without a category is in À trier
- **GIVEN** a private item that was never given a category
- **WHEN** the user exports
- **THEN** its file is under `À trier/`

#### Scenario: An item whose category is gone is in À trier
- **GIVEN** an item whose category row has been deleted (test fixture)
- **WHEN** the user exports
- **THEN** its file is under `À trier/` and the archive is complete

#### Scenario: An item at the fourth level is in its nested folder
- **GIVEN** an image item in « Spring Boot », under « Java », under « Dev », under « Tech »
- **WHEN** the user exports
- **THEN** its file is under `Tech/Dev/Java/Spring Boot/`, its front matter gives the four names, root first, and its image is embedded from `../../../../images/`

#### Scenario: An item in several categories has one file
- **GIVEN** an item in « IA », and in « Infra » as another category
- **WHEN** the user exports
- **THEN** its file is under `IA/`, and the archive holds no other file of this item

### Requirement: The front matter holds the item's fields and nothing else
An item's file SHALL start with a YAML front matter holding, in this order: `title`, `url` (when the item has one), `type` (content type name) and `type_key` (when it has one), `category` (the category names, root first, as written; empty in À trier), `other_categories` (the path of each other category, « Racine › Sous-catégorie », in the order of the category ids, only when there is one), `tags` (the live tag names), `captured_at`, `analyzed_at` (when analysed), `id` and `private`. Dates SHALL be ISO 8601 UTC (RG-91).

#### Scenario: An analysed link has every field
- **GIVEN** an analysed link in « Java/Spring », content type « Article tech » (`tech_article`), tags `spring-boot` and `java`
- **WHEN** the user exports
- **THEN** its front matter holds exactly `title`, `url`, `type: "Article tech"`, `type_key: "tech_article"`, `category` with `"Java"` and `"Spring"`, both tags, `captured_at`, `analyzed_at`, `id` and `private: false`

#### Scenario: A waiting note has no url, type nor analysis date
- **GIVEN** a note waiting for its analysis, without category
- **WHEN** the user exports
- **THEN** its front matter has no `url`, no `type`, no `type_key` and no `analyzed_at`, and `category` is an empty list

#### Scenario: A front matter value cannot break the YAML
- **GIVEN** an item titled `Spring: "le" guide` followed by a line break and the line `---`
- **WHEN** the user exports
- **THEN** its front matter parses as YAML and `title` reads back exactly as the item's title

#### Scenario: The other categories are in the front matter
- **GIVEN** an item in « IA », and in « Infra » and « Modèles », under « IA », as other categories
- **WHEN** the user exports
- **THEN** its front matter has `category` with `"IA"`, then `other_categories` with `"Infra"` and `"IA › Modèles"`, in the order of the category ids, then `tags`

### Requirement: An item's file follows a fixed order
After the front matter, an item's file SHALL hold, in this order: the title as a level-1 heading, its images, its capture note under « Note de capture » (or, for an item of kind `note`, its text under « Note »), what its capture note adds after « Noté par toi : », its fiche, what its capture note left out after « Laissé de côté à ta demande : », the answers to its requests under « Cherché à ta demande » and « Comparé à ta demande », its supplement under « Trouvé sur le web », its links under « Dans tes autres fiches », what its user wrote in a former fiche under « Noté par toi », then its annotations under « Annotations ». The supplement SHALL begin with the words that say the AI searched and wrote it, with the date of the search, then give each sentence followed by the names of its sites, each a link to its page. Each link to another fiche SHALL give its sentence and the title of the other item, « Complétée par » or « Complète », as text, under a heading followed by the words that say the AI wrote them. What the note adds and what it left out SHALL each be a paragraph of plain text on one line, without a word on the transcript nor the original, which the export does not hold. Each answer to a request SHALL begin with what was asked and with the words that say the AI wrote it, with its date; a search SHALL then give its sentences as the supplement does, and a comparison, for each other fiche named by its title as text, a table of the aspects with « Ici » and this title, « Ne le dit pas » in an empty cell. A request without answer SHALL NOT be exported. A part the item does not have SHALL be left out with its heading (RG-45, RG-91, RG-143, RG-144, RG-145, RG-155, RG-158, RG-165).

#### Scenario: An analysed link reads in order
- **GIVEN** an analysed link with a preview image, a capture note and annotations
- **WHEN** the user exports
- **THEN** its file holds, in order, the title heading, the image, « Note de capture » with the note, the fiche, and « Annotations » with the annotations

#### Scenario: A note's text is under « Note »
- **GIVEN** an analysed item of kind `note`
- **WHEN** the user exports
- **THEN** its text is under the heading « Note » and the file has no heading « Note de capture »

#### Scenario: The links of an item are between its fiche and its annotations
- **GIVEN** an analysed item with annotations, linked to the newer « Orane sur un NAS » with « Donne la commande de sauvegarde. »
- **WHEN** the user exports
- **THEN** its file holds, after the fiche and before « Annotations », the heading « Dans tes autres fiches », the words that say the AI wrote it, the sentence and « Complétée par « Orane sur un NAS » », and the file of the other item holds the sentence and « Complète » with its title

#### Scenario: The title of a link cannot break the file
- **GIVEN** a link to an item whose title holds Markdown characters and a line break
- **WHEN** the user exports
- **THEN** the title is read as plain text on one line, and the heading « Annotations » that follows is still a heading

#### Scenario: The supplement of an item is between its fiche and its links
- **GIVEN** an analysed item with annotations, a link to another item, and a supplement of 22 December 2026: « Orane est sous licence MIT. », cited from `https://orane.example/licence`
- **WHEN** the user exports
- **THEN** its file holds, after the fiche and before « Dans tes autres fiches », the heading « Trouvé sur le web », « Recherché et écrit par l'IA le 22 décembre 2026 », the sentence and `[orane.example](https://orane.example/licence)`

#### Scenario: A sentence of the web cannot break the file
- **GIVEN** a supplement whose sentence holds Markdown characters and an address that holds parentheses
- **WHEN** the user exports
- **THEN** the sentence is read as plain text, the link leads to the whole address, and the heading that follows is still a heading

#### Scenario: The front matter does not change with a supplement
- **GIVEN** an item with a supplement
- **WHEN** the user exports
- **THEN** its front matter holds the same fields as without it

#### Scenario: What the note adds and leaves out is around the fiche
- **GIVEN** an analysed link with a capture note, `note_added` « Fictor déjà testé, trop lent sur ton portable. », `note_left_out` « le bootcamp », a supplement and annotations
- **WHEN** the user exports
- **THEN** its file holds, in order, « Note de capture » with the note, « Noté par toi : » with the addition, the fiche, « Laissé de côté à ta demande : le bootcamp. », « Trouvé sur le web », then « Annotations », and no word on the transcript

#### Scenario: The two texts of the note cannot break the file
- **GIVEN** an analysed link whose `note_added` and `note_left_out` start with `# ` and hold an opened code mark
- **WHEN** the user exports
- **THEN** both are read as plain text, and the heading that follows each is still a heading

#### Scenario: The answers to the requests are between the fiche and the supplement
- **GIVEN** an analysed link with a `note_left_out`, an answered search « Quel est le prix de Fictor ? », a comparison with « Parlotte, dictée vocale » that has an empty cell, and a supplement
- **WHEN** the user exports
- **THEN** its file holds, in order, the fiche, « Laissé de côté à ta demande : », « Cherché à ta demande » with the question, the date, the sentence and its page, « Comparé à ta demande » with the title of the other item, the table and « Ne le dit pas », then « Trouvé sur le web »

#### Scenario: A request without answer is not exported
- **GIVEN** an analysed link with a waiting request
- **WHEN** the user exports
- **THEN** its file holds neither « Cherché à ta demande » nor the question

#### Scenario: A cell of a comparison cannot break its table
- **GIVEN** a comparison whose cells and other title hold `|`, a line break and an opened code mark
- **WHEN** the user exports
- **THEN** the table has as many rows and columns as the comparison, and the heading that follows is still a heading

#### Scenario: What went down is between the links and the annotations
- **GIVEN** an item with annotations and a link to another, analysed again after a passage was changed, one annotated and one added
- **WHEN** the user exports
- **THEN** its file holds, after « Dans tes autres fiches » and before « Annotations », the heading « Noté par toi » with « À la place de : », « À propos de : » and « Ajouté par toi », each with the words of the user

### Requirement: The fiche is rendered by its own template
The fiche SHALL be rendered from its stored JSON by the template it names, for each of the 8 templates, with the labels of the design, whatever the item's current content type (RG-43, RG-60, RG-72, ADR-0007, ADR-0011).

#### Scenario: The tech_article example is rendered
- **GIVEN** an analysed item whose fiche is the `tech_article` example of the fiche schemas
- **WHEN** the user exports
- **THEN** the fiche part of its file is exactly the expected Markdown of that example

#### Scenario: The tutorial example is rendered
- **GIVEN** an analysed item whose fiche is the `tutorial` example of the fiche schemas
- **WHEN** the user exports
- **THEN** the fiche part of its file is exactly the expected Markdown of that example

#### Scenario: The tip example is rendered
- **GIVEN** an analysed item whose fiche is the `tip` example of the fiche schemas
- **WHEN** the user exports
- **THEN** the fiche part of its file is exactly the expected Markdown of that example

#### Scenario: The recipe example is rendered
- **GIVEN** an analysed item whose fiche is the `recipe` example of the fiche schemas
- **WHEN** the user exports
- **THEN** the fiche part of its file is exactly the expected Markdown of that example, ingredients as a checklist

#### Scenario: The place example is rendered
- **GIVEN** an analysed item whose fiche is the `place` example of the fiche schemas
- **WHEN** the user exports
- **THEN** the fiche part of its file is exactly the expected Markdown of that example, with a link « Ouvrir dans Plans »

#### Scenario: The resource example is rendered
- **GIVEN** an analysed item whose fiche is the `resource` example of the fiche schemas
- **WHEN** the user exports
- **THEN** the fiche part of its file is exactly the expected Markdown of that example

#### Scenario: The note example is rendered
- **GIVEN** an analysed item whose fiche is the `note` example of the fiche schemas
- **WHEN** the user exports
- **THEN** the fiche part of its file is exactly the expected Markdown of that example

#### Scenario: The generic example is rendered
- **GIVEN** an analysed item whose fiche is the `generic` example of the fiche schemas
- **WHEN** the user exports
- **THEN** the fiche part of its file is exactly the expected Markdown of that example

#### Scenario: A fiche keeps its template after a change of type
- **GIVEN** an item analysed as a `recipe`, whose content type the user then changed to `tip`
- **WHEN** the user exports
- **THEN** its fiche is rendered by the `recipe` template, and its front matter says `type_key: "tip"`

### Requirement: Empty fiche fields are left out
A fiche field that is null or an empty list SHALL be left out of the item's file, with its label (RG-42).

#### Scenario: A tutorial without expected result nor troubleshooting
- **GIVEN** a `tutorial` fiche whose `expected_result` is null and `troubleshooting` is empty
- **WHEN** the user exports
- **THEN** its file has neither the heading « Résultat attendu » nor « Dépannage »

### Requirement: An item without fiche is exported without body
An item without fiche (waiting, failed, or private before any analysis) SHALL be exported with its front matter, title, images, capture note or text, and annotations, and without fiche part (RG-13, RG-35, RG-91).

#### Scenario: A link waiting for its analysis has no fiche part
- **GIVEN** a link at `extracted` with a capture note
- **WHEN** the user exports
- **THEN** its file holds its front matter, title and « Note de capture », and no other heading

#### Scenario: A failed item keeps its annotations
- **GIVEN** an item at `failed`, never analysed, with annotations
- **WHEN** the user exports
- **THEN** its file holds its front matter, title and « Annotations », and no other heading

### Requirement: Private items are exported
Private items SHALL be exported like the others, with `private: true` in their front matter, fiche included when they have one (RG-11, RG-14, RG-92).

#### Scenario: A private item analysed before it was made private keeps its fiche
- **GIVEN** an item analysed, then made private by the user
- **WHEN** the user exports
- **THEN** its file holds its fiche and `private: true`

#### Scenario: A private image never analysed is exported with its image
- **GIVEN** a private image captured with a capture note, never analysed
- **WHEN** the user exports
- **THEN** its file is under `À trier/`, embeds its image and holds its capture note and `private: true`

### Requirement: The extracted text is never exported
The archive SHALL hold no part of an item's extracted content, of the transcript of a reel, nor of what was read on its screen (RG-91, RG-106, RG-107).

#### Scenario: No extracted text in the archive
- **GIVEN** analysed and waiting links whose extracted content holds a marker string found nowhere else
- **WHEN** the user exports
- **THEN** no entry of the archive contains the marker

#### Scenario: No transcript in the archive
- **GIVEN** an analysed reel whose transcript holds a marker string found nowhere else
- **WHEN** the user exports
- **THEN** no entry of the archive contains the marker

#### Scenario: No screen text in the archive
- **GIVEN** an analysed reel whose written and shown screen texts each hold a marker string found nowhere else
- **WHEN** the user exports
- **THEN** no entry of the archive contains either marker

### Requirement: Images are exported unchanged and embedded by a relative path
Each image of a live item SHALL be in the archive under `images/<image id>.<ext>` of the root folder (`jpg`, `png`, `webp`, `heic` from its type), byte for byte. A JPEG, PNG or WebP image SHALL be embedded in the item's file by a Markdown image whose path is relative to that file (RG-91).

#### Scenario: An image in a sub-category is embedded from two levels down
- **GIVEN** an image item in « Java/Spring » with a JPEG image
- **WHEN** the user exports
- **THEN** its file embeds `../../images/<image id>.jpg`, and that entry holds the same bytes as the image file on the server

#### Scenario: An image in À trier is embedded from one level down
- **GIVEN** a private image item without category, with a PNG image
- **WHEN** the user exports
- **THEN** its file embeds `../images/<image id>.png`

### Requirement: HEIC images are linked, not embedded
A HEIC image SHALL be in the archive as its original file, unconverted, and the item's file SHALL link to it, labelled « Image (HEIC) », instead of embedding it (RG-91).

#### Scenario: A HEIC image is linked
- **GIVEN** an image item whose image is HEIC
- **WHEN** the user exports
- **THEN** `images/<image id>.heic` holds the original bytes, and the item's file holds the link `[Image (HEIC)](../images/<image id>.heic)` and no image embed

### Requirement: Folder and file names hold no forbidden character
Every folder and file name SHALL be in Unicode NFC, and each control character and each of `/ \ : * ? " < > | # ^ [ ]` SHALL be replaced by `-`, runs of white space collapsed to one space (RG-91).

#### Scenario: Separators and Obsidian characters are replaced
- **GIVEN** an item titled `C# 12 : quoi de neuf ?` in the root category `CI/CD`
- **WHEN** the user exports
- **THEN** its file is `CI-CD/C- 12 - quoi de neuf -.md`

### Requirement: No name is hidden or leaves its folder
A name SHALL never start with a dot nor end with a dot or a space, and SHALL never be `.` or `..`. A name that is empty after cleaning SHALL be « Sans titre » for an item and « Sans nom » for a category (RG-91).

#### Scenario: A category starting with a dot is visible
- **GIVEN** an item in the root category `.NET`
- **WHEN** the user exports
- **THEN** its file is under `NET/`

#### Scenario: A title of dots does not climb the tree
- **GIVEN** an item titled `..` and another titled `...` in the same category
- **WHEN** the user exports
- **THEN** both files are inside that category's folder, one named `Sans titre.md` and the other `Sans titre (<suffix>).md`, and no entry name holds a `..` component

### Requirement: Two names never collide on the iPhone
Two entries of the same folder SHALL never have names that differ only by case or Unicode normalisation. On a collision, the earliest captured item, or the category of smallest id, SHALL keep the name, and each later one SHALL get the suffix ` (<last 6 characters of its id>)` for an item, ` (<id>)` for a category (RG-91).

#### Scenario: Titles that differ by case get a suffix
- **GIVEN** two items of the same category titled `Go` and `GO`, `Go` captured first
- **WHEN** the user exports
- **THEN** the files are `Go.md` and `GO (<last 6 characters of its id>).md`

#### Scenario: Titles that differ by normalisation get a suffix
- **GIVEN** two items of the same category titled `Café` in NFC and in NFD
- **WHEN** the user exports
- **THEN** two distinct files exist, both names in NFC, the second with its suffix

#### Scenario: Categories that clean to the same name get a suffix
- **GIVEN** the root categories `CI/CD` (created first) and `CI-CD`
- **WHEN** the user exports
- **THEN** their folders are `CI-CD/` and `CI-CD (<id of the second>)/`

### Requirement: Category names never merge with the reserved folders
At the root folder, the names `images` and `À trier` SHALL be reserved: a root category whose name collides with one of them SHALL get the suffix ` (<id>)` (RG-91).

#### Scenario: A category named Images keeps its own folder
- **GIVEN** a root category `Images` holding an item, and an image item elsewhere
- **WHEN** the user exports
- **THEN** the item of `Images` is under `Images (<id>)/`, and `images/` holds image files only

### Requirement: Names are cut to fit the file system
A folder or file name SHALL be cut, on a character boundary, so that it holds at most 120 bytes before its suffix and its `.md` extension (RG-91).

#### Scenario: A very long title is cut
- **GIVEN** an item whose title is 200 times `é`
- **WHEN** the user exports
- **THEN** its file name is 60 times `é` followed by `.md`

### Requirement: AI text cannot break the Markdown
AI text SHALL be written so that it renders as text: a line start cannot open a heading, list, quote, table, rule or code block; HTML, links, wiki links, tags, math, comments and highlights SHALL be escaped; bold (`**…**`) and inline code SHALL be kept; a line break SHALL stay inside its list item (RG-40, RG-91).

#### Scenario: A heading-like line stays text
- **GIVEN** a `generic` fiche whose summary holds a line `# Titre` and a line `---`
- **WHEN** the user exports
- **THEN** those lines read `\# Titre` and `\---`

#### Scenario: HTML and Obsidian syntax are inert
- **GIVEN** a fiche text holding `<script>x</script>`, `[[Page]]`, `voir #astuce`, `de $5 à $10`, `%%caché%%` and `==surligné==`
- **WHEN** the user exports
- **THEN** the file holds `&lt;script>x&lt;/script>`, `\[\[Page\]\]`, `voir \#astuce`, `de \$5 à \$10`, `\%\%caché\%\%` and `\=\=surligné\=\=`

#### Scenario: Bold and inline code are kept
- **GIVEN** a fiche text holding `**important**` and `` `go test -run X*` ``
- **WHEN** the user exports
- **THEN** both are written unchanged

#### Scenario: A multi-line list entry stays in its item
- **GIVEN** a `tip` fiche whose first warning holds a line break followed by `- autre`
- **WHEN** the user exports
- **THEN** the continuation line is indented under the first list item and does not start a new item

### Requirement: Code blocks are kept exactly
Each code block of a fiche SHALL be written unchanged in a fence longer than any run of backticks it holds (three at least), with its language reduced to letters, digits and `_ + # . -` (RG-41).

#### Scenario: Code holding a fence keeps its content
- **GIVEN** a `tutorial` step whose code holds a line of three backticks
- **WHEN** the user exports
- **THEN** the block is fenced with four backticks and its content is the code, byte for byte

#### Scenario: A language with spaces is reduced
- **GIVEN** a code block whose language is `` shell `zsh` ``
- **WHEN** the user exports
- **THEN** its fence's language is `shellzsh`

### Requirement: Links of a fiche are safe links
A link of a fiche SHALL be written as a Markdown link only when its URL starts with `http://` or `https://`, its label escaped as AI text; the place's search text SHALL be the link « Ouvrir dans Plans » to `https://maps.apple.com/?q=<search text, percent-encoded>` (RG-91).

#### Scenario: A place opens in Plans
- **GIVEN** a `place` fiche whose `maps_query` is `Café (Lyon) & co`
- **WHEN** the user exports
- **THEN** its file holds `[Ouvrir dans Plans](https://maps.apple.com/?q=Caf%C3%A9+%28Lyon%29+%26+co)`

#### Scenario: A link label cannot close the link
- **GIVEN** a `tech_article` link labelled `JEP [draft]` to `https://openjdk.org/jeps/1 (x)`
- **WHEN** the user exports
- **THEN** its file holds `[JEP \[draft\]](https://openjdk.org/jeps/1%20%28x%29)`

### Requirement: The user's own text is kept as written
A capture note, a note's text and annotations SHALL be written as the user wrote them, except that a code fence they leave open SHALL be closed at their end (RG-78, RG-91).

#### Scenario: Annotations in Markdown are kept
- **GIVEN** annotations holding a line `- à tester` and a line `# idée`
- **WHEN** the user exports
- **THEN** both lines are written unchanged under « Annotations »

#### Scenario: An open fence in a note does not swallow the file
- **GIVEN** a capture note ending inside an opened code fence, and annotations
- **WHEN** the user exports
- **THEN** a closing fence follows the note, and « Annotations » is a heading of the file

### Requirement: The archive is never stored
Building the archive SHALL write no file on the server (RG-91).

#### Scenario: Nothing is written to the data directory
- **GIVEN** a user with items and images
- **WHEN** the user exports
- **THEN** the data directory, its temporary folder and the assets directory hold the same files as before

### Requirement: A failure before the archive starts answers 500
A failure before the first byte of the archive SHALL answer `500` with an `about:blank` problem (ADR-0017).

#### Scenario: An unreadable database answers 500
- **GIVEN** a database that can no longer be read
- **WHEN** the user exports
- **THEN** the answer is `500` `application/problem+json` with `type` `about:blank`

### Requirement: A failure during the transfer aborts it
A failure after the archive has started SHALL abort the connection, so that the client receives a transfer error and never a complete-looking archive (RG-91).

#### Scenario: An unreadable image aborts the transfer
- **GIVEN** a user with several items, one of them a live image whose file can no longer be read (a folder in its place, test fixture)
- **WHEN** the user exports
- **THEN** the status is `200`, reading the body ends with a transfer error, and the bytes received do not open as a zip archive

### Requirement: A transfer lasts as long as bytes flow
A transfer SHALL go on as long as the client keeps reading, beyond the server's usual timeouts, up to 2 hours. It SHALL be aborted after 2 minutes without any byte accepted by the client, or at 2 hours (RG-91).

#### Scenario: A slow client gets the whole archive
- **GIVEN** a server whose usual timeouts are shorter than the transfer (test durations), and a client that reads slowly but steadily
- **WHEN** the user exports
- **THEN** the client receives a complete archive that opens

#### Scenario: A stalled client is aborted
- **GIVEN** an archive larger than the network buffers, and a client that stops reading after the first bytes
- **WHEN** the idle time passes (test duration)
- **THEN** the server aborts the transfer and logs it with the reason `write_timeout`

#### Scenario: A transfer longer than the maximum is aborted
- **GIVEN** a maximum duration shorter than the transfer (test durations), and a client that reads slowly but steadily
- **WHEN** the maximum duration passes
- **THEN** the server aborts the transfer and logs it with the reason `max_duration`

### Requirement: A client that goes away stops the export
When the client closes the connection, the export SHALL stop reading the database and the image files and log the reason `client_gone` (RG-91).

#### Scenario: A client that goes away stops the export
- **GIVEN** an archive larger than the network buffers
- **WHEN** the client closes the connection after the first bytes
- **THEN** the server stops the export, logs it with the reason `client_gone`, and reads no further image

### Requirement: An item deleted during the export is left out
An item deleted after the export started SHALL be left out of the archive entirely when it was deleted before its page was read, or when one of its image files is gone when its file is written and the item is no longer live. An item without image deleted after its page was read SHALL be exported as its page read it: each page is a copy at one point in time (RG-79).

#### Scenario: An item deleted before its page is read is left out
- **GIVEN** an export paused after its first page (test hook), and an item of a later page deleted by the user
- **WHEN** the export resumes
- **THEN** the archive opens and holds neither that item's file nor its images

#### Scenario: An image item deleted after its page is read is left out
- **GIVEN** an export paused right after reading the page of an image item (test hook), and that item then deleted by the user
- **WHEN** the export resumes
- **THEN** the archive opens and holds neither that item's file nor its image

#### Scenario: A link deleted after its page is read is exported as read
- **GIVEN** an export paused right after reading the page of a link (test hook), and that link then deleted by the user
- **WHEN** the export resumes
- **THEN** the archive opens and holds the link's file as its page read it

### Requirement: A live item's missing image does not stop the export
When the file of a live item's image is missing, the item SHALL be exported without that image, its file holding « Image introuvable sur le serveur. » where the image would be, and the server SHALL log a warning naming the item and image ids (RG-79, RG-91).

#### Scenario: A live item with a missing image file is exported with a notice
- **GIVEN** a live image item whose image file was removed from the disk (test fixture)
- **WHEN** the user exports
- **THEN** the archive opens, the item's file holds « Image introuvable sur le serveur. », the archive holds no entry for that image, and a warning names the item and image ids

### Requirement: HEAD builds nothing
`HEAD /api/export` SHALL answer `200` with the headers of the export and no body, without reading the user's items (RG-91).

#### Scenario: HEAD answers the headers only
- **GIVEN** a user with items, one of them an image whose file can no longer be read
- **WHEN** the user sends `HEAD /api/export`
- **THEN** the answer is `200` with `Content-Type: application/zip`, `Content-Disposition` and `Cache-Control: no-store`, no body, and no export is logged

### Requirement: Two exports may run at once
Two exports of the same user SHALL be able to run at the same time, each answering a complete archive (RG-91).

#### Scenario: Two simultaneous exports both complete
- **GIVEN** a user with items and images
- **WHEN** two exports are read at the same time
- **THEN** both archives open and hold the same entries

### Requirement: The export holds only the user's data
The archive SHALL hold only the items, categories, tags and images of the user (RG-90).

#### Scenario: Another user's data is not in the archive
- **GIVEN** another user with items, categories, tags and images whose names and contents hold a marker
- **WHEN** the user exports
- **THEN** no entry name nor entry content of the archive contains the marker, and no image of the other user is in it

### Requirement: The export sends nothing to the AI
Exporting SHALL send nothing to the AI, for private and non-private items alike (RG-12).

#### Scenario: An export calls no AI
- **GIVEN** a user with private and non-private items at every status, and a recording AI double
- **WHEN** the user exports
- **THEN** the AI double has received no request

### Requirement: The export logs no item content
The export SHALL log one line when it ends, finished or aborted, with counts, durations and its reason, and no title, URL, note, annotation, fiche text, category, type or tag name, nor any entry name (RG-90, ADR-0027).

#### Scenario: A finished export logs no content
- **GIVEN** items whose title, URL, notes, annotations, fiche, category, type and tags hold a marker
- **WHEN** the user exports
- **THEN** the logs hold a line `export finished` with the counts, and no line contains the marker

#### Scenario: An aborted export logs no content
- **GIVEN** the same items, one of them a live image whose file can no longer be read
- **WHEN** the user exports
- **THEN** the logs hold a line `export aborted` with the reason `failed`, and no line contains the marker

### Requirement: The export requires the bearer token
`GET /api/export` SHALL answer `401` without a valid bearer token, and build nothing (RG-90, ADR-0016).

#### Scenario: An export without token is refused
- **WHEN** a client sends `GET /api/export` without a token
- **THEN** the answer is `401` `application/problem+json`

#### Scenario: An export with a wrong token is refused
- **WHEN** a client sends `GET /api/export` with a wrong token
- **THEN** the answer is `401` `application/problem+json`

### Requirement: Free sections are exported after the template
The free sections of a fiche SHALL be written after the last part of its template and before the annotations, in their order, each under a level-2 heading with its text then its code blocks, escaped as any AI text; a fiche without them SHALL be exported as before (RG-41, RG-42, RG-91, RG-103, ADR-0007).

#### Scenario: Free sections close the fiche of each template
- **GIVEN** in turn an analysed item whose `tutorial`, `tip`, `recipe`, `place`, `resource` and `note` fiche has a free section « Compatibilité » with a text and a code block, and annotations
- **WHEN** the user exports
- **THEN** its file holds the parts of the template, then `## Compatibilité` with the text and the fenced code, then « Annotations »

#### Scenario: A fiche without free sections is exported as before
- **GIVEN** an item analysed before the free sections existed, with a `tip` fiche
- **WHEN** the user exports
- **THEN** the fiche part of its file is exactly the expected Markdown of that fiche, without any other heading

#### Scenario: A free section cannot break the Markdown
- **GIVEN** a `resource` fiche with a free section whose heading is `[[Page]]` and whose text holds a line `# Titre`
- **WHEN** the user exports
- **THEN** they read `## \[\[Page\]\]` and `\# Titre`

### Requirement: The export holds the version of the user and says who wrote it
The fiche of an exported item SHALL be the one its user reads: a changed passage followed by « (modifié par toi) », an added one by « (ajouté par toi) », an annotation after its passage, after « Noté par toi : », and no removed passage. The words of the user SHALL be read as the plain text of a fiche (RG-91, RG-145, RG-164).

#### Scenario: Each word of the user is marked
- **GIVEN** a recipe with an ingredient and a step changed, a step added, one annotated and one removed
- **WHEN** the user exports
- **THEN** its file holds the version of the user with its marks, neither the text of Hippo that was changed nor the removed step, and the steps are numbered without a gap

#### Scenario: The words of the user cannot break the file
- **GIVEN** a passage changed into a text that holds `# `, a list, an opened code mark and an empty line
- **WHEN** the user exports
- **THEN** it is read as text in its place, and the heading that follows is still a heading

#### Scenario: A fiche without passages is exported as before
- **GIVEN** the example fiche of each content type, without passages
- **WHEN** the user exports
- **THEN** each file is what it was, byte for byte
