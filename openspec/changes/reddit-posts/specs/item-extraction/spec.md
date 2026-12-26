# item-extraction

## ADDED Requirements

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

## MODIFIED Requirements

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
