# news-keeping Specification

## Purpose
What the API does with an article of the morning edition that the user keeps (RG-125): it becomes an item through the ordinary pipeline, and when its medium refuses the AI it is a link without a fiche that never reaches the AI (RG-112).

## Requirements

### Requirement: A kept article becomes an ordinary item
A link captured with the source `rss` SHALL become an item like any other link, extracted at once and analysed in the next nightly batch. Until its extraction its title SHALL be the one of the article in the user's editions, or the provisional title of any link when none holds that page. The edition SHALL NOT change (RG-26, RG-30, RG-113, RG-125).

#### Scenario: An article kept from the edition gets its fiche the next night
- **GIVEN** an edition of the user with the article « Le marais gagne du terrain », whose site has no `robots.txt` and serves its page
- **WHEN** the user captures its link with the source `rss`, and the nightly pass runs after the extraction
- **THEN** the answer was `201` with the source `rss` and that title, the content was extracted, the batch holds one request for the item, and the edition is answered unchanged

#### Scenario: A kept page that no edition holds is titled by its host
- **GIVEN** a user without an edition, and another user whose edition holds the page
- **WHEN** the user captures the page with the source `rss`
- **THEN** the title of the item is the host name

#### Scenario: A kept item outlives its edition
- **GIVEN** an item kept from an edition made 31 days ago
- **WHEN** the old editions and articles are deleted
- **THEN** the item is answered unchanged, with its link

### Requirement: A page already in the library is not kept twice
Keeping a page whose normalised URL is the one of a live item of the user SHALL answer `200` with that item and change nothing of it (RG-04, RG-05).

#### Scenario: A page already captured is answered as it is
- **GIVEN** an analysed item of `https://octet.example.com/a?utm_source=x`, captured with the source `share`
- **WHEN** the user captures `https://octet.example.com/a#top` with the source `rss`
- **THEN** the answer is `200` with that item, its source `share` and its fiche unchanged

### Requirement: The refusal of a medium is checked before its page is read
Before it loads the page of a kept article, the backend SHALL find out whether the AI may read it. It may not when an edition of the user, or an article of the watch kept for the user, marks that page as link-only, when the `robots.txt` of its site refuses it as RG-121 reads it, or when the page redirects to a site that refuses it, whatever that site answers and even when it does not answer. An extraction that a crash cut SHALL end as a link, without any request: where its page led is unknown. A page marked so SHALL cause no request at all (RG-92, RG-112, RG-121, RG-125).

#### Scenario: A page of a link-only source is never loaded
- **GIVEN** an article of a link-only source in an edition of the user
- **WHEN** the user keeps it
- **THEN** its site receives no request, and the item becomes `extracted` with `link_only` true, without content

#### Scenario: A link-only article of the watch is enough
- **GIVEN** a page that the edition gives without the mark, and that a link-only source of the user announced too
- **WHEN** the user keeps it
- **THEN** its site receives no request, and the item is link-only

#### Scenario: A site that refuses the AI is only asked for its robots.txt
- **GIVEN** an article without the mark, whose site refuses `Claude-User` in its `robots.txt`
- **WHEN** the user keeps it
- **THEN** the site received one request, for `/robots.txt`, and the item is link-only

#### Scenario: A redirect to a site that refuses the AI keeps nothing of the page
- **GIVEN** three articles whose pages redirect to another site, whose `robots.txt` refuses `Claude-User`, and which answers the first with its article, the second with `403`, and cuts the connection of the third
- **WHEN** the user keeps them
- **THEN** the three items are link-only, and no content is stored

#### Scenario: An unreadable robots.txt is a refusal
- **GIVEN** three articles whose sites answer their `robots.txt` with `403`, with `500` and with an HTML page
- **WHEN** the user keeps them
- **THEN** the three items are link-only

#### Scenario: A network outage of the NAS decides nothing
- **GIVEN** a NAS that cannot resolve any host name
- **WHEN** the user keeps an article, then the network comes back and its site allows everything
- **THEN** the item stayed `queued`, then is `extracted` with its content, and `link_only` is false

#### Scenario: A site that alone stays out of reach ends as a link
- **GIVEN** an article whose host name fails to resolve on the NAS side at every pass, while another link succeeds between passes
- **WHEN** three passes have taken place
- **THEN** the item is `extracted` and link-only

#### Scenario: A short link to a video is judged on the site of the video
- **GIVEN** an article whose link is `https://youtu.be/<id>`, and a `robots.txt` of `www.youtube.com` that refuses `Claude-User`
- **WHEN** the user keeps it
- **THEN** the page of the video is not asked, and the item is link-only

#### Scenario: A link to a reel is judged on Instagram
- **GIVEN** an article whose link is `https://instagram.com/<user>/reel/<id>`, and a `robots.txt` of `www.instagram.com` that refuses `Claude-User`
- **WHEN** the user keeps it
- **THEN** neither the embed page nor the page of the reel is asked, and the item is link-only

#### Scenario: An extraction cut by a crash does not skip the check
- **GIVEN** two kept articles whose extraction had started when the backend stopped abruptly, one whose site refuses `Claude-User` and one whose site allows it
- **WHEN** the backend starts again
- **THEN** both items are link-only, and no site received a request

#### Scenario: The mark of another user decides nothing
- **GIVEN** a page marked as link-only in the edition of another user only, whose site allows everything
- **WHEN** the user keeps it
- **THEN** the item is `extracted` with its content, and `link_only` is false

#### Scenario: A page shared by hand is read as before
- **GIVEN** an article of a link-only source in an edition of the user, whose site refuses `Claude-User`
- **WHEN** the user captures its link with the source `share`
- **THEN** the item is extracted with its content, `link_only` is false, and no `robots.txt` was asked

### Requirement: A link-only item is its title, its medium and its link
A link-only item SHALL keep the title of the article in the edition and carry its medium as `site_name`, its host when no edition holds the page, with `extraction_mode` `fallback`, no reading time and no content. It SHALL be listed, searched, filed, annotated, synchronised, exported and deleted like the others (RG-13, RG-112, RG-125).

#### Scenario: A link-only item is kept with what the edition said
- **GIVEN** the article « Un accord à Lorme » of the medium « Le Cap », link-only
- **WHEN** the user keeps it, then files it, annotates it, searches « Lorme » and exports the library
- **THEN** the item has that title and the site name « Le Cap », is found, and is in the export with its annotations and without a fiche

### Requirement: A link-only item never reaches the AI
No content, title, link nor note of a link-only item SHALL ever be sent to the AI: neither in a batch nor by an immediate analysis, whatever the user changes on it. It SHALL stay link-only for its whole life, also when the same page is captured again by hand (RG-04, RG-112, RG-125).

#### Scenario: A link-only item stays out of the batch
- **GIVEN** a link-only item and an ordinary waiting one
- **WHEN** the nightly pass runs
- **THEN** the batch holds the ordinary one only, and no request holds the title nor the link of the other

#### Scenario: Nothing the user does sends a link-only item
- **GIVEN** a link-only item made private then public again, filed, tagged, annotated, then captured again with the source `share` and a note
- **WHEN** « Relancer » and the immediate analysis are asked, then the nightly pass runs
- **THEN** the item was answered by the capture and is still link-only, both requests are refused, and the AI service receives nothing

#### Scenario: The waiting items are counted without it
- **GIVEN** a user whose only `extracted` item is link-only
- **WHEN** the statistics are read
- **THEN** the number of items waiting for the night is 0

#### Scenario: A text of a link-only item is refused by the database
- **WHEN** a content, a fiche or the status `submitted` is written on a link-only item
- **THEN** the database refuses it

### Requirement: Keeping an article logs none of its content
The logs of the capture and of the extraction of a kept article SHALL hold its identifier, the outcome and a reason, never its link, its host, its title nor its medium (ADR-0027).

#### Scenario: A kept article leaves no content in the logs
- **GIVEN** an article kept with its page, one refused by its `robots.txt` and one marked link-only, each with its own marker in its title, medium and link
- **WHEN** they are kept and extracted
- **THEN** no log line holds a marker, and those of the two last ones have the reason `link_only`
