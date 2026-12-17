# Spec Delta

## ADDED Requirements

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

## MODIFIED Requirements

### Requirement: A failed extraction falls back
When the page cannot be read — no answer within 15 s in total, an HTTP error status, an HTML body over 2 MB, a body that is neither HTML nor PDF, an empty or too short main content, a page whose reading needs more memory or time than allowed — the item SHALL still become `extracted` with `extraction_mode` `fallback`: its title is `og:title`, else the page `<title>`, else the provisional title, `og:description`, its line breaks kept, is its content; both are read only on a success status; `reading_minutes` SHALL stay null, and a description longer than 120 000 characters is cut and marked `content_truncated` as content is (RG-24). A link never gets `extraction_mode` `none`, which is kept for notes and images (RG-23, RG-26). A PDF that cannot be read falls back as its own requirement says (RG-28). An Instagram reel or post comes here only when its caption cannot be read (RG-104). A YouTube video is always written with `extraction_mode` `fallback` and follows its own requirements instead: its title comes from its player data, else from oEmbed, else the provisional title, and its duration is its `reading_minutes` (RG-22).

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
