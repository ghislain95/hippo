# item-extraction Specification

## Purpose
Describes what happens to a captured item between `queued` and `extracted`: the local extraction of a link's web page, PDF, YouTube video metadata or Instagram caption without AI, its fallback, also when a site answers with a page that checks for robots, a post of Reddit named from its address without being opened, and the immediate passage of notes and images, as observed on the stored item.

## Requirements

### Requirement: Every captured item reaches extracted without blocking
After a capture, and at start-up for any item left `queued`, the backend SHALL extract the item in the background, without any AI call, and set its `status` to `extracted` with `extracted_at`, whatever the outcome of the page; a capture SHALL never wait for it. Only a stop of the backend, a network outage on the NAS side, or a failure of the NAS itself (the reading process cannot start, no room to store a PDF) leaves an item `queued`, to be retried; a link that alone keeps failing on the network, while other links succeed, falls back at its third such failure (RG-20, RG-23).

#### Scenario: A captured link becomes extracted
- **GIVEN** a page served with a title and an article
- **WHEN** the user captures its URL
- **THEN** the capture answers `201` with `status` `queued`, and the stored item later has `status` `extracted` and an `extracted_at`

#### Scenario: Items left queued are extracted at start-up
- **GIVEN** a link item still `queued` when the backend stops
- **WHEN** the backend starts again
- **THEN** the item becomes `extracted`

#### Scenario: A stop during a download leaves the item queued
- **GIVEN** a page that answers slowly
- **WHEN** the backend is stopped while downloading it, then started again
- **THEN** the item was not written as a fallback and becomes `extracted` after the restart

#### Scenario: A NAS network outage leaves items queued
- **GIVEN** the NAS cannot resolve any host name
- **WHEN** the user captures a link
- **THEN** the item stays `queued`, and becomes `extracted` once the network is back

#### Scenario: A link that keeps failing on the network falls back
- **GIVEN** a link whose resolution fails on the NAS side at every pass, while another link succeeds between passes
- **WHEN** three passes have taken place
- **THEN** the item becomes `extracted` with `extraction_mode` `fallback`

#### Scenario: A NAS outage never makes a link fall back
- **GIVEN** no link can succeed during 5 passes
- **WHEN** the five passes have taken place
- **THEN** the item stays `queued`

#### Scenario: A page that crashed the backend is not fetched again
- **GIVEN** a link whose extraction had started when the backend stopped abruptly
- **WHEN** the backend starts again
- **THEN** the link is not downloaded again and becomes `extracted` with `extraction_mode` `fallback`

#### Scenario: Private links are extracted too
- **WHEN** the user captures a link marked private
- **THEN** its page is read and the item becomes `extracted` with `extraction_mode` `full` (RG-92)

#### Scenario: Notes and images are extracted at once
- **WHEN** the user captures a note, then an image
- **THEN** both items become `extracted` with `extraction_mode` `none`, without any network request

#### Scenario: No room on the NAS for a PDF leaves the item queued
- **GIVEN** a URL answered as a PDF, and a NAS that cannot write the PDF's temporary file
- **WHEN** the user captures it
- **THEN** the item stays `queued` without being written as a fallback, and becomes `extracted` with `extraction_mode` `full` once the NAS can write again

### Requirement: A web page is read with its main content
For a link to an HTML page answered with a success status, the extraction SHALL keep the page title as the item `title`, the site name (`og:site_name`, else the page's, else the host name) as `site_name`, the main content as plain text, `extraction_mode` `full`, and a reading time of the content's word count divided by 230, rounded up, at least 1 (RG-21, RG-25, RG-26).

#### Scenario: Article page
- **GIVEN** a recorded fictional article page titled `Tuning SQLite` with `og:site_name` `Example Blog`, a menu, a comment section and an article of 920 words
- **WHEN** the user captures its URL
- **THEN** the item has `title` `Tuning SQLite`, `site_name` `Example Blog`, `extraction_mode` `full`, `reading_minutes` 4, and its content holds the article text but neither the menu nor the comments

#### Scenario: Page without site name
- **GIVEN** a recorded article page without `og:site_name` nor site name
- **WHEN** the user captures `https://blog.example.com/post`
- **THEN** the item's `site_name` is `blog.example.com`

#### Scenario: Page in another charset
- **GIVEN** a recorded page encoded in ISO-8859-1 with the title `Crème brûlée`
- **WHEN** the user captures its URL
- **THEN** the item's `title` is `Crème brûlée`

### Requirement: Long content is truncated and marked
Content longer than 120 000 characters SHALL be cut at a word boundary at most 120 000 characters long and the item marked `content_truncated`; shorter content SHALL be kept whole (RG-24). This applies to the description kept by a fallback as to the main content of a page.

#### Scenario: Very long article
- **GIVEN** a recorded page whose main content is 200 000 characters long
- **WHEN** the user captures its URL
- **THEN** the item has `content_truncated` true and its content is at most 120 000 characters long and ends on a whole word

#### Scenario: Normal article
- **WHEN** the user captures the URL of an article of 5 000 characters
- **THEN** the item has `content_truncated` false and its content holds the whole article

#### Scenario: Very long description in a fallback
- **GIVEN** a page answered `200` whose only text is an `og:description` of 2 000 000 characters
- **WHEN** the user captures its URL
- **THEN** the item has `extraction_mode` `fallback`, `content_truncated` true, `reading_minutes` null, and its content is at most 120 000 characters long and ends on a whole word

### Requirement: A failed extraction falls back
When the page cannot be read — no answer within 15 s in total, an HTTP error status, an HTML body over 2 MB, a body that is neither HTML nor PDF, an empty or too short main content, a page whose reading needs more memory or time than allowed — the item SHALL still become `extracted` with `extraction_mode` `fallback`: its title is `og:title`, else the page `<title>`, else the provisional title, `og:description`, its line breaks kept, is its content; both are read only on a success status; `reading_minutes` SHALL stay null, and a description longer than 120 000 characters is cut and marked `content_truncated` as content is (RG-24). A verification page, the one a site answers with a success status to a client it takes for a robot, is not the page asked: when it bears the marks of Anubis or of Reddit, the item falls back whatever the length of its text, which is never kept, and its `<title>` never becomes the title; the `og:title`, `og:description` and image it may pass on from the page are kept as for any fallback (RG-23, RG-147). A link never gets `extraction_mode` `none`, which is kept for notes and images (RG-23, RG-26). A PDF that cannot be read falls back as its own requirement says (RG-28). An Instagram reel or post comes here only when its caption cannot be read (RG-104). A post of Reddit is never opened and follows its own requirement (RG-154). A YouTube video is always written with `extraction_mode` `fallback` and follows its own requirements instead: its title comes from its player data, else from oEmbed, else the provisional title, and its duration is its `reading_minutes` (RG-22).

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
- **WHEN** the user captures `https://www.reddit.com/r/example/`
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

### Requirement: Local and private addresses are never fetched
The extraction SHALL never connect to a loopback, private, link-local, unspecified, multicast, Tailscale (`100.64.0.0/10`) or IPv6 unique-local address, whether the captured URL names it directly, its host resolves to it, or a redirect leads to it; such a link SHALL become `extracted` with `extraction_mode` `fallback` and its provisional title (RG-27).

#### Scenario: Link to the home network
- **WHEN** the user captures `http://192.168.1.1/admin`
- **THEN** no connection is opened and the item becomes `extracted` with `extraction_mode` `fallback`

#### Scenario: Host resolving to a local address
- **GIVEN** a host name that resolves to `127.0.0.1`
- **WHEN** the user captures a URL on that host
- **THEN** no connection is opened and the item becomes `extracted` with `extraction_mode` `fallback`

#### Scenario: Redirect to a private address
- **GIVEN** a public page that redirects to `http://10.0.0.5/`
- **WHEN** the user captures its URL
- **THEN** the redirect is not followed and the item becomes `extracted` with `extraction_mode` `fallback`

### Requirement: Extraction keeps content out of the logs
The logs of the extraction SHALL contain neither the URL, nor the host, the title or the content of the page, nor, for a PDF, the file name of its URL, its metadata, the path of its temporary file or a message of the PDF reader; only the item id, the extraction mode, a reason class, the HTTP status and durations (RG-90, ADR-0027).

#### Scenario: Extraction logs no content
- **WHEN** the user captures `https://secret.example.com/a` whose page is titled `Private thought`
- **THEN** no log line contains `secret.example.com` nor `Private thought`

#### Scenario: PDF extraction logs no content
- **GIVEN** a PDF titled `Private thought` in its metadata at `https://secret.example.com/private-report.pdf`, and a damaged PDF at `https://secret.example.com/broken-plan.pdf`
- **WHEN** the user captures both
- **THEN** no log line contains `secret.example.com`, `private-report`, `broken-plan`, `Private thought`, nor the path of the temporary directory

### Requirement: A PDF is read with its text
For a link answered with a success status as a PDF (media type `application/pdf`, or a body starting with `%PDF-` whatever its declared type) of at most 50 MB, whose text holds at least 200 characters, the extraction SHALL keep that text as content with `extraction_mode` `full`, the host name as `site_name`, and a reading time of the document's words divided by 230, rounded up, at least 1 (RG-25, RG-26, RG-28).

#### Scenario: PDF article
- **GIVEN** a generated fictional PDF of 10 pages, titled `Tuning SQLite` in its metadata, holding 1 951 words, served with `Content-Type: application/pdf` at `https://docs.example.com/papers/tuning.pdf`
- **WHEN** the user captures its URL
- **THEN** the item has `title` `Tuning SQLite`, `site_name` `docs.example.com`, `extraction_mode` `full`, `reading_minutes` 9, `content_truncated` false, and its content holds the first and the last sentence of the document

#### Scenario: PDF served under another type
- **GIVEN** the same PDF served with `Content-Type: application/octet-stream`, then with `Content-Type: text/html`
- **WHEN** the user captures each URL
- **THEN** both items have `extraction_mode` `full` and the title `Tuning SQLite`

#### Scenario: Words placed without spaces
- **GIVEN** a PDF whose sentence `Le moteur lit chaque page` is drawn glyph by glyph, its words separated by moves of the text position and no space character
- **WHEN** the user captures its URL
- **THEN** the item's content holds `Le moteur lit chaque page`

#### Scenario: Text in a two-byte font
- **GIVEN** a PDF whose text `Crème brûlée à l'œuf` is written with a font of two-byte codes and a map to Unicode
- **WHEN** the user captures its URL
- **THEN** the item's content holds `Crème brûlée à l'œuf`

#### Scenario: Ligatures and hyphenated line ends
- **GIVEN** a PDF of three lines: `Une`, the ligature U+FB01 for `fi`, `ne réfle-`; then `xion sur le porte` followed by a soft hyphen (U+00AD); then `monnaie`
- **WHEN** the user captures its URL
- **THEN** the item's content holds `Une fine réfle-xion sur le portemonnaie`

#### Scenario: Encrypted PDF that opens without a password
- **GIVEN** a PDF encrypted with AES-128 that opens without a password, titled `Copie fictive` in its metadata
- **WHEN** the user captures its URL
- **THEN** the item has `extraction_mode` `full`, `title` `Copie fictive` with no trailing control character, and its content holds the document's text

#### Scenario: PDF of version 2.0
- **GIVEN** a PDF whose header declares version 2.0
- **WHEN** the user captures its URL
- **THEN** the item has `extraction_mode` `full` and its content holds the document's text

#### Scenario: A page that cannot be read is skipped
- **GIVEN** a PDF of 3 pages whose second page's content cannot be decoded
- **WHEN** the user captures its URL
- **THEN** the item has `extraction_mode` `full` and its content holds the text of pages 1 and 3

#### Scenario: Private PDF links are read too
- **WHEN** the user captures a PDF link marked private
- **THEN** the PDF is read and the item becomes `extracted` with `extraction_mode` `full` (RG-92)

### Requirement: The title of a PDF follows its metadata, then its file name
A PDF link's title SHALL be its metadata title, without control characters and with spaces collapsed, unless it is empty or junk: starting with `Microsoft Word - `, `Microsoft PowerPoint - ` or `Microsoft Excel - `, a file name (ending with a document extension such as `.docx` or `.html`), or `Untitled`, `Sans titre`, `Document1` or `PowerPoint Presentation` ignoring case. Else the last path segment of the URL the PDF was served from, when it ends with `.pdf`, percent-decoded, without that suffix; else the provisional title. This holds when a PDF falls back too (RG-23, RG-26, RG-28).

#### Scenario: Junk metadata title
- **GIVEN** PDFs served at `https://example.com/docs/rapport-annuel-2025.pdf` whose metadata title is `Microsoft Word - rapport.docx`, `page.html`, `Untitled`, or only tabs
- **WHEN** the user captures each of them
- **THEN** each item's title is `rapport-annuel-2025`

#### Scenario: Metadata title kept when it only looks like a file name
- **GIVEN** a PDF whose metadata title is `Node.js en production`
- **WHEN** the user captures its URL
- **THEN** the item's title is `Node.js en production`

#### Scenario: File name of the URL is decoded
- **GIVEN** a PDF without metadata title served at `https://example.com/files/Rapport%20d%27activit%C3%A9.PDF`
- **WHEN** the user captures its URL
- **THEN** the item's title is `Rapport d'activité`

#### Scenario: File name after a redirect
- **GIVEN** `https://example.com/download?id=7` redirecting to `https://cdn.example.com/files/guide-installation.pdf`, which serves a PDF without metadata title
- **WHEN** the user captures `https://example.com/download?id=7`
- **THEN** the item's title is `guide-installation` and its `site_name` is `example.com`

#### Scenario: PDF without title nor file name
- **GIVEN** a PDF without metadata title served at `https://example.com/download?id=7`
- **WHEN** the user captures its URL
- **THEN** the item's title is `example.com`

#### Scenario: Broken metadata does not lose the text
- **GIVEN** a PDF at `https://example.com/docs/notice.pdf` whose metadata cannot be decoded but whose pages can
- **WHEN** the user captures its URL
- **THEN** the item has `extraction_mode` `full`, `title` `notice`, and its content holds the document's text

### Requirement: Long PDF text is cut and its reading time counts the whole document
A PDF's text longer than 120 000 characters SHALL be cut and marked as any content, while its reading time SHALL count the words of every page. When the reading reaches its time limit first, the item SHALL keep the text read, be marked `content_truncated`, and its reading time SHALL add the words of the pages not read, estimated pro rata of the pages read (RG-24, RG-25, RG-28).

#### Scenario: Very long PDF
- **GIVEN** a PDF of 400 pages holding 78 000 words
- **WHEN** the user captures its URL
- **THEN** the item has `content_truncated` true, its content is at most 120 000 characters long and ends on a whole word, and `reading_minutes` is 340

#### Scenario: Page with an enormous text
- **GIVEN** a PDF whose only page decompresses to more than 100 MB of words
- **WHEN** the user captures its URL
- **THEN** the item has `extraction_mode` `full`, `content_truncated` true, a content of at most 120 000 characters and a `reading_minutes`, and the backend keeps answering

#### Scenario: PDF whose reading reaches the time limit
- **GIVEN** a PDF of 400 pages of 200 words each, whose reading reaches its time limit once 50 pages are read
- **WHEN** the user captures its URL
- **THEN** the item has `extraction_mode` `full`, its content holds the text of the first 50 pages and not of the 51st, `content_truncated` is true and `reading_minutes` is 348

### Requirement: A PDF that cannot be read falls back
When a PDF holds less than 200 characters of text, needs a password, is encrypted with AES-256, is damaged, exceeds 50 MB, does not download within 15 s, or needs more memory or time to read than allowed, the item SHALL become `extracted` with `extraction_mode` `fallback`, its title in the order of the PDF title requirement, the host name as `site_name`, no content and a null `reading_minutes` (RG-23, RG-28).

#### Scenario: Scanned PDF
- **GIVEN** a PDF of 3 pages holding only images, titled `Facture fictive` in its metadata
- **WHEN** the user captures its URL
- **THEN** the item has `extraction_mode` `fallback`, `title` `Facture fictive`, no content and `reading_minutes` null

#### Scenario: Password-protected PDF
- **GIVEN** a PDF that needs a password to open, served at `https://example.com/docs/plan-fictif.pdf`
- **WHEN** the user captures its URL
- **THEN** the item has `extraction_mode` `fallback`, `title` `plan-fictif` and no content

#### Scenario: PDF encrypted with AES-256
- **GIVEN** a PDF encrypted with AES-256 that needs no password to open, served at `https://example.com/docs/notice-fictive.pdf`
- **WHEN** the user captures its URL
- **THEN** the item has `extraction_mode` `fallback`, `title` `notice-fictive` and no content

#### Scenario: Damaged PDF
- **GIVEN** a PDF cut in its middle, a PDF whose pointer to its cross-reference table is wrong, and an HTML page served as `application/pdf`, each at a URL whose file name is `rapport-fictif.pdf`
- **WHEN** the user captures each URL
- **THEN** each item has `extraction_mode` `fallback`, `title` `rapport-fictif` and no content

#### Scenario: Oversized PDF
- **GIVEN** a PDF body of 50 MB plus one byte, served with its exact `Content-Length`, without `Content-Length`, and compressed with gzip; and a PDF announced by its `Content-Length` as larger than 50 MB
- **WHEN** the user captures each URL
- **THEN** each item has `extraction_mode` `fallback` and the title of its file name, no body is read beyond 50 MB, and the announced one is not read at all

#### Scenario: PDF that does not download in time
- **GIVEN** a PDF at `https://example.com/docs/lent.pdf` whose headers arrive at once and whose body takes 20 s
- **WHEN** the user captures its URL
- **THEN** the item becomes `extracted` with `extraction_mode` `fallback` and `title` `lent`, within about 15 s

#### Scenario: PDF too heavy to read
- **GIVEN** a PDF whose page holds a single string of more than 100 MB
- **WHEN** the user captures its URL
- **THEN** the item becomes `extracted` with `extraction_mode` `fallback` and the title of its file name, and the backend keeps answering

#### Scenario: PDF whose structure loops
- **GIVEN** a PDF whose page tree contains itself, and a PDF whose cross-reference sections point to each other
- **WHEN** the user captures each URL
- **THEN** each item becomes `extracted` with `extraction_mode` `fallback` within the reading time limit, and the backend keeps answering

### Requirement: A PDF leaves no copy on the NAS
A downloaded PDF SHALL never be kept on the NAS: its temporary file under the data directory SHALL be gone from the directory before the download starts and released once the item is written or left `queued`; a file left by a crash SHALL be removed at start-up; and the memory of the service SHALL not grow with the size of the PDF (RG-92, ADR-0019).

#### Scenario: No file is left after a PDF
- **GIVEN** a PDF read in full, a PDF over 50 MB, and a PDF whose download is cut by a stop of the backend
- **WHEN** each is extracted or left `queued`
- **THEN** the temporary directory holds no file during nor after the extraction, and the service keeps no descriptor open on a temporary file

#### Scenario: Leftover temporary files are removed at start-up
- **GIVEN** a file left in the temporary directory by a crash
- **WHEN** the backend starts
- **THEN** the file is removed

#### Scenario: A large PDF does not grow the memory of the service
- **GIVEN** a PDF of 45 MB
- **WHEN** the user captures its URL
- **THEN** the item has `extraction_mode` `full`, and the heap of the service grows by less than 8 MiB while the PDF is downloaded and read

### Requirement: Links left waiting as PDFs are picked up
A link left `queued` as a PDF by the previous version SHALL be downloaded once more and extracted like any queued link, each for its own user (RG-28, RG-90).

#### Scenario: Link left waiting as a PDF is extracted
- **GIVEN** a PDF link left `queued` as a PDF before this version
- **WHEN** the backend starts
- **THEN** its URL is requested once and the item becomes `extracted` with `extraction_mode` `full`

#### Scenario: Links left waiting as PDFs of two users
- **GIVEN** two users, each with a PDF link left `queued` as a PDF before this version, at different URLs
- **WHEN** the backend starts
- **THEN** each item becomes `extracted` with the content of its own URL, written for its own user only

### Requirement: A YouTube video is read with its metadata
For a link whose host is `youtube.com`, one of its subdomains or `youtu.be`, and whose URL names an 11-character video id (`watch?v=<id>`, `youtu.be/<id>`, `/shorts/<id>`, `/live/<id>`, `/embed/<id>`, `/v/<id>`), the extraction SHALL download the page `https://www.youtube.com/watch?v=<id>`, never the captured URL, and keep, from the player data of that video, its title as `title`, its channel as `site_name`, its description as content, cut at 120 000 characters and marked `content_truncated` beyond, and its duration as `reading_minutes`, in minutes rounded up, at least 1, null when the duration is 0 or unknown. The item SHALL get `extraction_mode` `fallback`, since no transcript is read. Private videos are read too: only the video id is sent, to YouTube (RG-22, RG-23, RG-24, RG-25, RG-92).

#### Scenario: Video with a description
- **GIVEN** a fictional video page for id `aaaaaaaaaa1` whose player data hold the title `Tuning SQLite`, the channel `Example Talks`, a duration of 754 s and a description of 900 characters on several lines
- **WHEN** the user captures `https://www.youtube.com/watch?v=aaaaaaaaaa1&t=42s&utm_source=x`
- **THEN** the only page requested is `https://www.youtube.com/watch?v=aaaaaaaaaa1`, and the item has `title` `Tuning SQLite`, `site_name` `Example Talks`, `extraction_mode` `fallback`, `reading_minutes` 13, `content_truncated` false and the description as content, its line breaks kept

#### Scenario: Short link, Short and live forms
- **WHEN** the user captures `https://youtu.be/aaaaaaaaaa1?si=x`, `https://m.youtube.com/shorts/aaaaaaaaaa1` and `https://www.youtube.com/live/aaaaaaaaaa1`
- **THEN** each extraction requests `https://www.youtube.com/watch?v=aaaaaaaaaa1`, and neither `youtu.be` nor `m.youtube.com` is requested

#### Scenario: Video without description
- **GIVEN** a fictional video page whose player data hold an empty description and a duration of 59 s
- **WHEN** the user captures its URL
- **THEN** the item has its title and channel, no content, `reading_minutes` 1 and `extraction_mode` `fallback`

#### Scenario: Live stream without duration
- **GIVEN** a fictional video page whose player data hold a duration of 0 s
- **WHEN** the user captures its URL
- **THEN** the item has its title and channel and `reading_minutes` null

#### Scenario: Very long description
- **GIVEN** a fictional video page whose description holds 130 000 characters
- **WHEN** the user captures its URL
- **THEN** the content holds 120 000 characters at most, ends on a whole word, and `content_truncated` is true

#### Scenario: Player data of another video are ignored
- **GIVEN** a fictional video page for id `aaaaaaaaaa1` whose player data name the video `bbbbbbbbbb2` with the title `Other video`, and oEmbed answering the title `Tuning SQLite`
- **WHEN** the user captures `https://www.youtube.com/watch?v=aaaaaaaaaa1`
- **THEN** the item has `title` `Tuning SQLite`, not `Other video`

#### Scenario: Private video links are extracted too
- **WHEN** the user captures a video link marked private
- **THEN** its page is requested and the item becomes `extracted` with the video's title and `extraction_mode` `fallback` (RG-92)

### Requirement: A video whose page gives no metadata falls back on oEmbed
When the video page gives no usable player data — an error status, no answer within 10 s, a body over 2 MB, a consent page, a redirect off YouTube, no player data, player data without `videoDetails`, of another video, or malformed — the extraction SHALL ask `https://www.youtube.com/oembed?url=<page>&format=json`, within 5 s, and keep its `title` as `title` and its `author_name` as `site_name`, without content nor reading time. When oEmbed fails too, the item SHALL fall back with its provisional title and its host as `site_name`. The download of a video SHALL take at most about 15 s in total, and the item SHALL always become `extracted` with `extraction_mode` `fallback`, except as the requirement « Every captured item reaches extracted without blocking » says for a stop, a network outage of the NAS or a failure of the NAS (RG-20, RG-23, RG-26).

#### Scenario: Page without player data
- **GIVEN** a video page answered `200` without player data, and oEmbed answering the title `Tuning SQLite` and `author_name` `Example Talks`
- **WHEN** the user captures the video URL
- **THEN** the item has `title` `Tuning SQLite`, `site_name` `Example Talks`, no content, `reading_minutes` null and `extraction_mode` `fallback`

#### Scenario: Unavailable video
- **GIVEN** a video page answered `200` with player data of status `ERROR` and no `videoDetails`, and oEmbed answering `400`
- **WHEN** the user captures `https://www.youtube.com/watch?v=aaaaaaaaaa1`
- **THEN** the item becomes `extracted` with `extraction_mode` `fallback`, its provisional title `www.youtube.com` and `site_name` `www.youtube.com`

#### Scenario: Consent page
- **GIVEN** a video page request redirected to `https://consent.youtube.com/…`, and oEmbed answering a title
- **WHEN** the user captures the video URL
- **THEN** the item gets the oEmbed title

#### Scenario: Video page that does not answer in time
- **GIVEN** a video page that answers after 20 s, and oEmbed answering the title `Tuning SQLite`
- **WHEN** the user captures the video URL
- **THEN** the item has `title` `Tuning SQLite` and `extraction_mode` `fallback`, within about 15 s

#### Scenario: Neither the page nor oEmbed answers in time
- **GIVEN** a video page and an oEmbed answer that both come after 20 s
- **WHEN** the user captures `https://youtu.be/aaaaaaaaaa1`
- **THEN** the item becomes `extracted` with `extraction_mode` `fallback`, its provisional title `youtu.be` and `site_name` `youtu.be`, within about 15 s

#### Scenario: A NAS network outage leaves a video queued
- **GIVEN** the NAS cannot resolve any host name
- **WHEN** the user captures a video link
- **THEN** oEmbed is not asked, the item stays `queued`, and becomes `extracted` with the video's metadata once the network is back

#### Scenario: A video that crashed the backend is not fetched again
- **GIVEN** a video link whose extraction had started when the backend stopped abruptly
- **WHEN** the backend starts again
- **THEN** neither the video page nor oEmbed is requested, and the item becomes `extracted` with `extraction_mode` `fallback` and its provisional title

### Requirement: A YouTube link that is not a video is read as a web page
A link whose host is `youtube.com`, one of its subdomains or `youtu.be`, and whose URL names no video id (a channel, a playlist without video, the home page), SHALL be extracted as any web page (RG-21, RG-23).

#### Scenario: Channel page
- **GIVEN** a fictional channel page at `https://www.youtube.com/@exampletalks` with `og:title` `Example Talks`
- **WHEN** the user captures its URL
- **THEN** the page itself is requested and the item becomes `extracted` with the title `Example Talks`

### Requirement: Links left waiting as YouTube links are picked up
The YouTube links left `queued` by the previous extraction SHALL be extracted by the next pass, without action from the user (RG-20).

#### Scenario: Waiting YouTube link
- **GIVEN** a YouTube video link left `queued`
- **WHEN** the extraction runs
- **THEN** the item becomes `extracted` with the video's metadata

### Requirement: Video extraction keeps content out of the logs
The logs of a video's extraction SHALL contain neither the URL, the host nor the video id, the title, the channel or the description; only the item id, the extraction mode, a reason class, the HTTP statuses and durations (RG-90, ADR-0027).

#### Scenario: Video extraction logs no content
- **GIVEN** a fictional video `aaaaaaaaaa1` titled `Private thought` by the channel `Secret Channel`
- **WHEN** the user captures `https://www.youtube.com/watch?v=aaaaaaaaaa1`, and a second video whose page fails and whose oEmbed answers the same title
- **THEN** no log line contains `aaaaaaaaaa1`, `youtube.com`, `Private thought` nor `Secret Channel`

### Requirement: The caption of an Instagram reel or post is its content
For the address of an Instagram reel or post, the extraction SHALL ask Instagram's public embed page, built from the id alone, and keep the whole caption as content, line breaks, hashtags and emojis included. The item SHALL get `extraction_mode` `full`, `site_name` `Instagram`, the first line holding a letter or a digit as `title`, cut at 80 characters, and as `reading_minutes` the duration of the video rounded up, else the reading time of the caption (RG-24, RG-25, RG-92, RG-104).

#### Scenario: Reel with a caption
- **GIVEN** a fictional embed page for the reel `AAAAAAAAAA1` whose caption has 900 characters on 12 lines with hashtags and emojis, and whose video lasts 64.2 s
- **WHEN** the user captures `https://www.instagram.com/reel/AAAAAAAAAA1/?abcd=x1`
- **THEN** the only page requested is `https://www.instagram.com/reel/AAAAAAAAAA1/embed/captioned/`, and the item has `extraction_mode` `full`, `site_name` `Instagram`, `reading_minutes` 2, `content_truncated` false, the first line as `title` and the 12 lines as content

#### Scenario: Forms of the address of a reel
- **WHEN** the user captures `https://www.instagram.com/reels/AAAAAAAAAA1/`, `https://instagram.com/example.user/reel/AAAAAAAAAA1` and `https://m.instagram.com/reel/AAAAAAAAAA1/?abcd=x1`
- **THEN** each extraction requests `https://www.instagram.com/reel/AAAAAAAAAA1/embed/captioned/` only

#### Scenario: Address of a post
- **WHEN** the user captures `https://www.instagram.com/p/AAAAAAAAAA1/?img_index=2`
- **THEN** the extraction requests `https://www.instagram.com/p/AAAAAAAAAA1/embed/captioned/`, and the item has the caption of the post as content

#### Scenario: Post without video
- **GIVEN** a fictional embed page whose caption has 460 words and which gives no duration
- **WHEN** the user captures the address of the post
- **THEN** the item has `reading_minutes` 2

#### Scenario: Caption that starts with emojis
- **GIVEN** a fictional embed page whose caption has a first line of emojis only, then a line of 100 characters
- **WHEN** the user captures the reel
- **THEN** the item's `title` is the first 80 characters of the second line followed by `…`, and its content starts with the emojis

#### Scenario: Very long caption
- **GIVEN** a fictional embed page whose caption holds 130 000 characters
- **WHEN** the user captures the reel
- **THEN** the content holds 120 000 characters at most, ends on a whole word, and `content_truncated` is true

### Requirement: Only the address of a reel or post is read through the embed page
An address SHALL name a reel or post when its host is `instagram.com`, `www.instagram.com` or `m.instagram.com` and its path starts with `/reel/<id>`, `/reels/<id>` or `/p/<id>`, with or without one user name before, the id being 10 to 40 characters among `A-Z`, `a-z`, `0-9`, `-` and `_`. `share` SHALL not be taken for a user name: what follows it is not an id. Any other address SHALL be read as a web page (RG-21, RG-104).

#### Scenario: Other Instagram addresses are read as web pages
- **WHEN** the user captures `https://www.instagram.com/example.user/`, `https://www.instagram.com/share/reel/BBBBBBBBB2`, `https://www.instagram.com/reels/audio/1234567890123/` and `https://www.instagram.com/reel/short/`
- **THEN** each extraction requests the captured page itself, and no embed page

#### Scenario: A look-alike host is not Instagram
- **WHEN** the user captures `https://www.instagram.com.example.com/reel/AAAAAAAAAA1/`
- **THEN** the extraction requests that page itself, and nothing from `www.instagram.com`

### Requirement: A reel whose caption cannot be read falls back on its page
When the embed page gives no caption of that reel, the extraction SHALL read `https://www.instagram.com/reel/<id>/` (`/p/<id>/` for a post) as any web page, without the captured query nor user name. The embed page SHALL have 10 s and the page 5 s, so that a reel takes about 15 s at most. A stop or a network outage of the NAS SHALL leave the item `queued`, as for any link (RG-20, RG-23, RG-104).

#### Scenario: Reel without caption
- **GIVEN** a fictional embed page of the reel without any caption, and a page whose `og:title` is `Example User on Instagram`
- **WHEN** the user captures `https://www.instagram.com/reel/AAAAAAAAAA1/?abcd=x1`
- **THEN** the second page requested is `https://www.instagram.com/reel/AAAAAAAAAA1/`, and the item has `extraction_mode` `fallback` and the title `Example User on Instagram`

#### Scenario: Embed page without its data
- **GIVEN** an embed page answered `200` without the data of the reel, and a page with an `og:description` of two lines
- **WHEN** the user captures the reel
- **THEN** the item has `extraction_mode` `fallback` and the two lines as content

#### Scenario: Data of another reel are ignored
- **GIVEN** an embed page for the reel `AAAAAAAAAA1` whose data name the reel `CCCCCCCCCC3`
- **WHEN** the user captures the reel `AAAAAAAAAA1`
- **THEN** the caption of `CCCCCCCCCC3` is not kept, and the page of `AAAAAAAAAA1` is read

#### Scenario: Embed page redirected to the login page
- **GIVEN** an embed page redirected to `https://www.instagram.com/accounts/login/`
- **WHEN** the user captures the reel
- **THEN** the page of the reel is read, and the item becomes `extracted` with `extraction_mode` `fallback`

#### Scenario: Embed page redirected off Instagram
- **GIVEN** an embed page redirected to `https://example.com/`, whose body holds a caption for the id asked
- **WHEN** the user captures the reel
- **THEN** that caption is not kept, and the page of the reel is read

#### Scenario: Embed page refused
- **GIVEN** an embed page answered `429`
- **WHEN** the user captures the reel
- **THEN** the embed page is asked once, the page of the reel once, and the item becomes `extracted`

#### Scenario: Oversized embed page
- **GIVEN** an embed page whose body exceeds 2 MB
- **WHEN** the user captures the reel
- **THEN** the page of the reel is read, and the item becomes `extracted`

#### Scenario: Neither page answers in time
- **GIVEN** an embed page and a page of the reel that both answer after 20 s
- **WHEN** the user captures `https://www.instagram.com/reel/AAAAAAAAAA1/`
- **THEN** the item becomes `extracted` with `extraction_mode` `fallback` and the title `www.instagram.com`, within about 15 s

#### Scenario: A NAS network outage leaves a reel queued
- **GIVEN** the NAS cannot resolve any host name
- **WHEN** the user captures a reel
- **THEN** the page of the reel is not asked, the item stays `queued`, and becomes `extracted` with its caption once the network is back

#### Scenario: A reel that crashed the backend is not fetched again
- **GIVEN** a reel whose extraction had started when the backend stopped abruptly
- **WHEN** the backend starts again
- **THEN** nothing is requested, and the item becomes `extracted` with `extraction_mode` `fallback` and its provisional title

### Requirement: A private reel is read and never sent to the AI
A reel or post captured as private SHALL be read like any other, and neither its address nor its caption SHALL reach the AI, by the night or by an immediate analysis (RG-12, RG-92, RG-104).

#### Scenario: A private reel keeps its caption on the NAS
- **GIVEN** a private reel whose caption holds a distinctive sentence, and one public link
- **WHEN** both are extracted, the nightly pass runs, and the user asks for an immediate analysis of the reel
- **THEN** the reel has its caption as content and its first line as title, the analysis answers `409` with the problem type `urn:hippo:problem:private-item`, and no byte sent to the AI service holds its id, its address, its title or the sentence

### Requirement: Reel extraction keeps content out of the logs
The logs of the extraction of a reel or post SHALL contain neither the address, the host, the id nor the user name, nor the caption; only the item id, the extraction mode, the reason classes, the HTTP statuses, the format and durations. When the caption was not read, the log SHALL say why by its class (RG-90, ADR-0027).

#### Scenario: Reel extraction logs no content
- **GIVEN** a fictional reel `AAAAAAAAAA1` whose caption is `Private thought`, and a second one whose embed page holds no data
- **WHEN** the user captures both, with the user name `secret.user` in their addresses
- **THEN** no log line contains `AAAAAAAAAA1`, the second id, `instagram.com`, `secret.user` nor `Private thought`, and the line of the second one holds `embed_reason` `no_caption`

### Requirement: A post of Reddit is read from its address and never opened
Hippo SHALL never load the page of a post of Reddit that the user shares. From a long address (`/r/<community>/comments/<id>/…`) it SHALL ask nothing. From a short one (`/r/<community>/s/<code>`) it SHALL make one request, to `www.reddit.com`, under its own name and the address policy of any page, without the query of the captured address; it SHALL stop at the first answer, read no body, and read the short title in the address the redirect gives, never asking for that address. The item SHALL be in `fallback`, without content, its site name « Reddit · r/<community> », its title the short title, else « Publication dans r/<community> ». A target that is not a post of the same community SHALL be ignored. A post of a profile (`/user/<name>/…`, `/u/<name>/…`) SHALL be read the same way, `u/<name>` in place of `r/<community>`. An address that holds the id of the post alone (`/comments/<id>`, `/gallery/<id>`, `https://redd.it/<id>`) SHALL be asked as a short one, from `https://www.reddit.com/comments/<id>`; when its redirect gives no post, the title is « Publication Reddit » and the site « Reddit · publication ». Any other link SHALL be asked as any link, and its download SHALL stop before a post it redirects to: the item is then in `fallback`, with the site of that post, and its short title when its address holds one. A network outage SHALL leave the item waiting as any link. A kept news item SHALL first follow its own rules, on the site of its link, then on Reddit when a redirect leads there (RG-23, RG-27, RG-112, RG-125, RG-154).

#### Scenario: A long address asks nothing
- **GIVEN** a captured `https://www.reddit.com/r/example/comments/abc123/tuning_sqlite_on_a_small_nas/`
- **WHEN** it is extracted
- **THEN** no request was made, the item is `extracted` in `fallback` without content, titled `Tuning sqlite on a small nas`, and its site is `Reddit · r/example`

#### Scenario: A short address gives the title of its redirect
- **GIVEN** a captured `https://reddit.com/r/example/s/AbCdEf1234?share_id=x`, which redirects to the long address of a post of the same community
- **WHEN** it is extracted
- **THEN** one request was made, for `https://www.reddit.com/r/example/s/AbCdEf1234`, the long address was not asked, and the item has the short title of the long address

#### Scenario: A short address that leads to no post
- **GIVEN** short addresses that answer a page with `200`, a `404`, a redirect to a login page, a redirect to another site, and a redirect to a post of another community
- **WHEN** each is extracted
- **THEN** one request was made for each, no body was read, and each item is in `fallback` titled `Publication dans r/example`

#### Scenario: A short address during a network outage
- **GIVEN** a captured short address and a NAS without network
- **WHEN** the worker passes, then the network comes back
- **THEN** the item waited `queued`, then has the short title of its long address

#### Scenario: A kept news item of Reddit follows its own rules
- **GIVEN** an article of the edition kept, at the long address of a post, on a site whose `robots.txt` refuses the AI
- **WHEN** it is extracted
- **THEN** the item is link only and keeps the title of the edition

#### Scenario: A kept news item that leads to a post follows the rules of Reddit
- **GIVEN** articles of the edition kept, by the link of another site and by a short address, that redirect to the long address of a post, and a `robots.txt` of Reddit that refuses that address to the AI, then one that allows it
- **WHEN** each is extracted
- **THEN** the post was never asked, the item is link only when Reddit refuses, and in `fallback` with the title of the edition when it allows

#### Scenario: A post whose address does not say its community
- **GIVEN** a captured `https://redd.it/abc123` whose redirect gives the long address of a post, and a captured `https://www.reddit.com/gallery/abc123` answered with a page
- **WHEN** each is extracted
- **THEN** one request was made for each, for `https://www.reddit.com/comments/abc123`, no body was read, the first has the short title and the site of the long address, and the second is titled `Publication Reddit`, with the site `Reddit · publication`

#### Scenario: A link that leads to a post stops before it
- **GIVEN** links of another site that redirect to a post, by its long address, by a long address without short title and by a short address
- **WHEN** each is extracted
- **THEN** the post was never asked, each item is in `fallback` without content with the site `Reddit · r/example`, and its title is the short title of the target, else its provisional title

#### Scenario: The other pages of Reddit are read as any page
- **GIVEN** a captured `https://www.reddit.com/r/example/`
- **WHEN** it is extracted
- **THEN** its page was asked
