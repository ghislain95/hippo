# item-extraction

## MODIFIED Requirements

### Requirement: A failed extraction falls back
When the page cannot be read — no answer within 15 s in total, an HTTP error status, an HTML body over 2 MB, a body that is neither HTML nor PDF, an empty or too short main content, a page whose reading needs more memory or time than allowed — the item SHALL still become `extracted` with `extraction_mode` `fallback`: its title is `og:title`, else the page `<title>`, else the provisional title, `og:description`, its line breaks kept, is its content; both are read only on a success status; `reading_minutes` SHALL stay null, and a description longer than 120 000 characters is cut and marked `content_truncated` as content is (RG-24). A verification page, the one a site answers with a success status to a client it takes for a robot, is not the page asked: when it bears the marks of Anubis or of Reddit, the item falls back whatever the length of its text, which is never kept, and its `<title>` never becomes the title; the `og:title`, `og:description` and image it may pass on from the page are kept as for any fallback (RG-23, RG-147). A link never gets `extraction_mode` `none`, which is kept for notes and images (RG-23, RG-26). A PDF that cannot be read falls back as its own requirement says (RG-28). An Instagram reel or post comes here only when its caption cannot be read (RG-104). A YouTube video is always written with `extraction_mode` `fallback` and follows its own requirements instead: its title comes from its player data, else from oEmbed, else the provisional title, and its duration is its `reading_minutes` (RG-22).

#### Scenario: Page that does not answer in time
- **GIVEN** a page that answers after 20 s
- **WHEN** the user captures its URL
- **THEN** the item becomes `extracted` with `extraction_mode` `fallback` and its provisional title, within about 15 s

#### Scenario: Error status ignores the page metadata
- **GIVEN** a page answered `404` whose body holds `og:title` `Page not found`
- **WHEN** the user captures `https://example.com/gone`
- **THEN** the item becomes `extracted` with `extraction_mode` `fallback` and keeps the title `example.com`

#### Scenario: Page whose content needs JavaScript
- **GIVEN** a recorded page with an empty body but `og:title` `App` and `og:description` `Loading`
- **WHEN** the user captures its URL
- **THEN** the item becomes `extracted` with `extraction_mode` `fallback` and `title` `App`

#### Scenario: Fallback keeps the description as content
- **GIVEN** a recorded page answered `200` whose only text is `og:description` `A short summary`
- **WHEN** the user captures its URL
- **THEN** the item has `extraction_mode` `fallback`, its content is `A short summary` and `reading_minutes` is null

#### Scenario: Fallback keeps the line breaks of the description
- **GIVEN** a recorded page answered `200` whose only text is an `og:description` of three lines, with repeated spaces inside a line and three empty lines between the last two
- **WHEN** the user captures its URL
- **THEN** its content holds the three lines in order, single spaces inside each, and one empty line between the last two

#### Scenario: Page too heavy to read
- **GIVEN** a page of about 200 KB built so that its tree needs more memory than the reading is allowed
- **WHEN** the user captures its URL
- **THEN** the item becomes `extracted` with `extraction_mode` `fallback`, and the backend keeps answering

#### Scenario: Oversized page
- **GIVEN** a page whose body exceeds 2 MB, compressed or not
- **WHEN** the user captures its URL
- **THEN** the item becomes `extracted` with `extraction_mode` `fallback` without the body being read beyond the limit

#### Scenario: Verification page with a text of its own
- **GIVEN** a page answered `200` with the marks of Anubis, the `<title>` `Making sure you're not a bot!` and more than 200 characters that explain the verification
- **WHEN** the user captures `https://blog.example.com/post`
- **THEN** the item becomes `extracted` with `extraction_mode` `fallback`, keeps the title `blog.example.com`, has no content, and its log line holds the reason `verification`

#### Scenario: Verification page without text
- **GIVEN** a page answered `200` with the marks of Reddit's verification, the `<title>` `Reddit` and no text
- **WHEN** the user captures `https://www.reddit.com/r/example/comments/abc123/a_post/`
- **THEN** the item becomes `extracted` with `extraction_mode` `fallback`, keeps the title `www.reddit.com` and has no content

#### Scenario: Verification page that passes on the description of the page
- **GIVEN** a page answered `200` with the marks of Anubis, `og:title` `A real post` and `og:description` `What the post says`
- **WHEN** the user captures its URL
- **THEN** the item has `extraction_mode` `fallback`, the title `A real post` and the content `What the post says`

#### Scenario: Verification page that passes on the image of the page
- **GIVEN** a page answered `200` with the marks of Anubis and an `og:image`
- **WHEN** the user captures its URL
- **THEN** the item has `extraction_mode` `fallback` and that image as its cover

#### Scenario: Article whose form has a field against robots
- **GIVEN** an article of more than 200 characters followed by a form with a field named `js_challenge`
- **WHEN** the user captures its URL
- **THEN** the item has `extraction_mode` `full` and its content holds the article text

#### Scenario: Article that quotes a verification page
- **GIVEN** an article of more than 200 characters that shows the marks of both verifications as code
- **WHEN** the user captures its URL
- **THEN** the item has `extraction_mode` `full` and its content holds the article text
