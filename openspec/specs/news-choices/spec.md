# news-choices Specification

## Purpose
What the user chooses of the watch, on the server (RG-126, RG-127): the topics followed and their words, the sources that serve each of them, those cut, added, corrected or retried; what the catalogue proposes; the state and the pace of each source; and the search of a feed from the address of a site, which reaches public addresses only and sends nothing about the user (RG-27, RG-92).

Terms used below: the **catalogue** is the list of topics and sources in the code; a source is **tied** to a topic it serves; **link-only** is RG-112. Every scenario runs through the API on a real SQLite database; the sites are local test servers, and the clock and the catalogue are set by the test. The app's side is `news-choices-screen`.

## Requirements

### Requirement: The choices are read in one answer
`GET /api/news` SHALL answer the topics of the user with their names, words and sources, every source of the user with its facts and its state, the catalogue, and what the editions cost this month with their cap. The answer SHALL forbid caches to store it (RG-90, RG-121, RG-126, RG-127).

#### Scenario: A user who has just started sees the starting choices
- **GIVEN** a user given the starting list and nothing else
- **WHEN** the user reads the choices
- **THEN** the answer is `200` with `Cache-Control: no-store`, five topics with their words, 44 sources with their links, sixteen topics in the catalogue of which five are followed, « Le Revenu » alone not ticked, and the cost and cap of the editions

#### Scenario: The cost is the one of the month in Paris
- **GIVEN** calls of editions of 0.40 $ in December and 0.30 $ in January, in Paris time, and captures of 1 $
- **WHEN** the user reads the choices on 1 January at 00:30 in Paris, then on 31 January
- **THEN** the cost of the editions counts January only, without the captures, and the cap is 1.50 $

#### Scenario: A user without anything gets the catalogue alone
- **GIVEN** a user never given the starting list, the reading of the sources turned off
- **WHEN** the user reads the choices
- **THEN** the answer is `200` with no topic, no source and the whole catalogue

### Requirement: Each source tells its state and what it brings
A source SHALL be `cut` when the user cut it; else `unused` when it is not general and no topic uses it; else `failing` when it has not answered for more than 24 hours; else `silent` when its latest known article is more than 30 days old; else `read`. It SHALL tell the number of its articles of the last 7 days, or its usual pace in the catalogue when that is higher, the articles kept cover less than a week and the source is neither failing nor silent, and how many of those of the last 30 days entered an edition (RG-111, RG-127).

#### Scenario: A source that no longer answers is failing after a day
- **GIVEN** a source whose site answers `503` since 07:00
- **WHEN** the user reads the choices at 09:30, then at 09:30 the next day
- **THEN** it is `read` then `failing`, each time with the time it fails since, its last answer, its last attempt and the class `status`

#### Scenario: A source that publishes nothing is silent, not failing
- **GIVEN** a source that answers, whose feed holds one article, published 99 days ago
- **WHEN** it is read and the user reads the choices
- **THEN** it is `silent`, with the date of that article, and no failure

#### Scenario: A source whose last article is not known is not silent
- **GIVEN** a source read before this version, and never since
- **WHEN** the user reads the choices
- **THEN** it is `read`, without a date of last article

#### Scenario: A cut source is neither failing nor silent
- **GIVEN** a source failing for three days and one silent
- **WHEN** the user cuts both
- **THEN** both are `cut`

#### Scenario: A source just followed keeps its usual pace for a week
- **GIVEN** a source of the catalogue that usually gives 12 articles a week, followed today, whose feed holds one
- **WHEN** the choices are read on that day, then after a week of readings
- **THEN** it gives 12 articles a week, then the number of its articles of the last 7 days

#### Scenario: The articles that entered an edition are counted
- **GIVEN** a source with ten articles, two of which entered an edition and a third whose page entered one from another source, and a source with none in any edition
- **WHEN** the user reads the choices
- **THEN** the first has 3 articles retained and the second 0

### Requirement: A topic is followed with its words and its sources
`POST /api/news/topics` SHALL follow a topic, proposed or created, with a name of 1 to 40 characters, words of 1 to 500, white space collapsed, and the sources named, those of the catalogue being given to the user when they have them not. A source of the catalogue whose address another source of the user has SHALL be that one, not a second one. A source cut that is named SHALL be read again. It SHALL be refused, nothing written, with `409 already-followed` for a proposal already followed, `409 name-taken` when another topic has this name, case and accents aside, `400 unknown-feed` for a source unknown to the user or to the catalogue, `409 ai-refused` for a link-only source that the catalogue does not propose for this topic, and `409 news-limit` beyond 20 topics or 120 sources read (RG-112, RG-126, RG-127).

#### Scenario: A proposed topic is followed without one of its sources
- **GIVEN** a topic of the catalogue with five sources, one of which the user already has for another topic
- **WHEN** the user follows it with four of them, that one included
- **THEN** the answer is `201`, the user has three sources more, the one already there serves both topics, and the fifth is still proposed

#### Scenario: A topic is created without any source
- **WHEN** the user creates « Vélo à Lille » with words on two lines and no source
- **THEN** the answer is `201` with no key, the words on one line, and no source

#### Scenario: A proposal cannot be followed twice
- **GIVEN** a proposed topic followed, then renamed
- **WHEN** the user follows the same proposal again
- **THEN** the answer is `409 already-followed`, and the topic is unchanged

#### Scenario: Two topics cannot have the same name
- **GIVEN** a topic « Énergie et climat »
- **WHEN** the user creates « energie et CLIMAT », or gives that name to another topic
- **THEN** each answer is `409 name-taken` and nothing is written

#### Scenario: A topic outside its forms is refused
- **WHEN** the user creates a topic with a blank name, a name of 41 characters, no words, words of 501 characters, or an undeclared member
- **THEN** each answer is `400` and nothing is written

#### Scenario: A topic takes a link-only source only when it is proposed for it
- **GIVEN** a link-only source of the catalogue, proposed for one topic
- **WHEN** the user follows another proposed topic with it, creates a topic with it, then follows the one it is proposed for with it
- **THEN** the answers are `409 ai-refused` twice, nothing written, then `201`, and the source serves that topic alone

#### Scenario: A source already at the address of a proposed one serves the topic
- **GIVEN** a source the user added, at an address that the catalogue later gives to a source of a topic
- **WHEN** the user follows that topic with that source
- **THEN** the answer is `201`, the user has no source more, and the one they added serves the topic

#### Scenario: A refused topic leaves no source behind
- **GIVEN** a user who follows 20 topics
- **WHEN** the user follows a proposed topic with its sources
- **THEN** the answer is `409 news-limit`, and the user has no source more

### Requirement: The words of a topic are changed, or the topic is forgotten
`PATCH /api/news/topics/{topic_id}` SHALL change the name, the words or both. `DELETE` SHALL forget the topic, its words and its links, and nothing else: its sources stay, and an edition already made keeps its name. An unknown topic SHALL answer `404`, and so SHALL a topic already forgotten, whatever was followed since (RG-126).

#### Scenario: New words are kept as given
- **WHEN** the user changes the words of a topic, then its name
- **THEN** each answer is `200`, and the choices hold both, with the same sources

#### Scenario: A topic forgotten twice takes no other one with it
- **GIVEN** a topic the user stopped following, then another one they created
- **WHEN** the first request is sent again
- **THEN** the answer is `404`, and the other topic is still there with its words

#### Scenario: A topic no longer followed is proposed again in the words of Hippo
- **GIVEN** a topic of the catalogue whose words the user changed, with a source it shares and one it alone uses
- **WHEN** the user stops following it
- **THEN** the answer is `204`, the catalogue proposes it with its first words, the shared source is `read`, the other is `unused` with its articles still there

### Requirement: A link is made and undone, whoever asks
`PUT` and `DELETE /api/news/topics/{topic_id}/feeds/{feed_id}` SHALL tie a source to a topic and untie it, the same answer coming to the same request sent again. Tying a source that was cut SHALL make it read again. A general source SHALL be refused with `400`, an unknown topic or source with `404`. A link-only source SHALL be tied only to a topic of the catalogue it is proposed for, and refused for any other with `409 ai-refused`, nothing written (RG-112, RG-126, RG-127).

#### Scenario: A source serves two topics, then one
- **GIVEN** a source tied to one topic
- **WHEN** the user ties it to a second one, twice, then unties it from the first, twice
- **THEN** the four answers are `204`, and the source serves the second only, still `read`

#### Scenario: The last topic lets a source go
- **GIVEN** a source tied to one topic
- **WHEN** the user unties it
- **THEN** it is `unused`, and the user still has it

#### Scenario: A cut source tied to a topic is read again
- **GIVEN** a source cut
- **WHEN** the user ties it to a topic
- **THEN** it is `read`

#### Scenario: A general source serves no topic
- **WHEN** the user ties a source of the Actualités to a topic
- **THEN** the answer is `400` and nothing is written

#### Scenario: A link-only source goes back to its own topic only
- **GIVEN** a link-only source that the catalogue proposes for one topic, followed, and that the user untied from it
- **WHEN** the user ties it to another topic of the catalogue, to a topic they created, then to the one it is proposed for
- **THEN** the answers are `409 ai-refused` twice, nothing written, then `204`, and the source serves that topic alone

### Requirement: A source is cut everywhere and turned on again
`PATCH /api/news/feeds/{feed_id}` with `active` SHALL cut any source, general or not, or turn it on again, its links and its articles kept. A source cut SHALL receive no request from then on, a round of readings under way included. A source that becomes to read, turned on or used by a topic again, SHALL be read without waiting for the next reading time (RG-111, RG-127).

#### Scenario: A source that is read again does not wait for the next reading time
- **GIVEN** a source cut and one that no topic uses any more, both read at 07:00
- **WHEN** the user turns the first on and ties the second to its topic at 07:40, and 15 minutes pass
- **THEN** the site of each received one request, and no other site any

#### Scenario: A source cut during a round is not asked
- **GIVEN** a round of readings under way
- **WHEN** the user cuts a source that is still to be asked
- **THEN** its site receives no request

#### Scenario: A cut source stops for all its topics
- **GIVEN** a source tied to three topics, and a general one
- **WHEN** the user cuts both, a reading time comes, then the user turns the first on again
- **THEN** neither site received a request, then the first is `read` and serves the three topics

### Requirement: The address of a site is enough to find its feed
`POST /api/news/feeds/lookup` SHALL take the address of a site or of a feed, with or without `https://`, and answer the first feed found: its address, its name, its site, its language when it says it, how many articles it gives a week, the titles of its three latest articles as plain text, whether its site refuses the AI, and the source of the user that already has this address. A feed SHALL be looked for at the address given, then at the first five feeds the page declares, then, when it declares none, at four usual addresses. It SHALL write nothing (RG-27, RG-92, RG-127).

#### Scenario: A site given by its name is found
- **GIVEN** a site whose home page declares its feed, of seven articles a day in French
- **WHEN** the user looks for its name without `https://`
- **THEN** the answer is `200` with the name of the feed, its site, `fr`, 49 articles a week and its three latest titles, and the user has no source more

#### Scenario: The address of a feed is taken as it is
- **WHEN** the user looks for the address of an Atom feed
- **THEN** the answer is that feed, and its site received no request for another page but `robots.txt`

#### Scenario: A page that declares nothing is asked at the usual addresses
- **GIVEN** a site whose page declares no feed, and which has one at `/rss.xml`
- **WHEN** the user looks for that site
- **THEN** the answer is that feed

#### Scenario: A site without a feed says so
- **GIVEN** a site that answers web pages at every address
- **WHEN** the user looks for it
- **THEN** the answer is `409 no-feed`

#### Scenario: A source already there is told
- **GIVEN** a source the user has, cut
- **WHEN** the user looks for its site
- **THEN** the answer is `200` with the identifier of that source

#### Scenario: An address that is not one is refused
- **WHEN** the user looks for a blank text, `mailto:a@b.fr`, `ftp://site.example.com`, an address with a password, or one of 2,001 characters
- **THEN** each answer is `400 invalid-url`, and no site receives a request

### Requirement: Looking for a feed reaches the public internet only, for a bounded time
Looking for a feed, adding, correcting and retrying a source SHALL contact a public address only, redirections and declared feeds included, and answer `400 address-not-public` otherwise. They SHALL read 2 MB at most of each answer once decompressed, ask for six feeds at most, and end within 30 seconds with `409 site-unreachable` when the site gives nothing usable, however the page is written. The end of the caller or of the service SHALL end them. They SHALL send nothing about the user (RG-27, RG-92).

#### Scenario: A local address is never contacted
- **GIVEN** a server on the home network
- **WHEN** the user looks for its address, for a name that resolves to it, for a site that redirects to it and for a page whose declared feed is on it
- **THEN** each answer is `400 address-not-public`, and that server receives no connection

#### Scenario: A page that declares a thousand feeds costs six requests
- **GIVEN** a page that declares a thousand feeds, none of which is one
- **WHEN** the user looks for it
- **THEN** the answer is `409 no-feed`, and its site received one request for the page and five for feeds

#### Scenario: A hostile feed is bounded and shown as text
- **GIVEN** a compressed feed of 200 MB once decompressed, whose first titles hold tags, a script and 10,000 characters
- **WHEN** the user looks for it
- **THEN** the answer holds three titles of 300 characters at most, without any tag

#### Scenario: A site that never ends its answer is given up
- **GIVEN** a site that sends one byte a second
- **WHEN** the user looks for it
- **THEN** the answer is `409 site-unreachable` within the time allowed, and the API answers other requests meanwhile

### Requirement: The user is told whether the AI may read a source
The rules of `robots.txt` for `Claude-User` SHALL be read for the pages of the latest articles of a feed. When they refuse them all, the source SHALL be link-only: accepted in the Actualités, refused for a topic with `409 ai-refused`. A file that cannot be read SHALL not make a source link-only, nor take that mark from one whose address does not change (RG-112, RG-121, RG-127).

#### Scenario: A site that refuses the AI enters the general news only
- **GIVEN** a site whose `robots.txt` refuses `Claude-User`
- **WHEN** the user looks for it, adds it to a topic, then to the Actualités, and it is read
- **THEN** the answers are `200` with the refusal, `409 ai-refused`, then `201`, and its articles have no summary

#### Scenario: An address given again on a day its rules cannot be read keeps the refusal seen before
- **GIVEN** a general source link-only because its site refused the AI
- **WHEN** the user gives it the same address while its `robots.txt` answers `503`, then once its site accepts the AI
- **THEN** it is link-only, then no longer

#### Scenario: An unreadable robots.txt is not a refusal for good
- **GIVEN** a site whose `robots.txt` answers `503` on that day
- **WHEN** the user adds it to a topic
- **THEN** the answer is `201` with a source that is not link-only

### Requirement: A source is added once, as its own site gives it
`POST /api/news/feeds` SHALL read the address again and add the source as it was just read, to the Actualités or to at least one topic, or add a source of the catalogue by its key. It SHALL be refused, nothing written, with `409 already-followed` when the user has this address, its form aside (RG-05, and the case, the alphabet and the usual port of its host), `400 unknown-topic`, and `409 news-limit` beyond 120 sources read. An added source whose site shares its domain with another source SHALL be of the same media (RG-05, RG-115, RG-127).

#### Scenario: A source is added to two topics
- **GIVEN** the feed of a site
- **WHEN** the user adds it to two topics, and a round of readings ends
- **THEN** the answer is `201` with its name and language, both topics have it, and its articles are there

#### Scenario: The same feed cannot be added twice
- **GIVEN** a source the user has
- **WHEN** the user adds its address with a tracking parameter
- **THEN** the answer is `409 already-followed`, and the user has one source

#### Scenario: A source added by hand is the one the catalogue proposes
- **GIVEN** a source of the catalogue that the user does not have
- **WHEN** the user adds its address, then follows the topic it is proposed for
- **THEN** it has the name of the catalogue, and the user has it once, for both topics

#### Scenario: Two feeds of one site are one media
- **GIVEN** a general source, and another feed of the same domain added to the Actualités
- **WHEN** both tell the same event and the edition is made without the AI
- **THEN** the general news do not hold it

#### Scenario: The limit of sources is told
- **GIVEN** a user with 120 sources read and one cut
- **WHEN** the user adds another, then turns on the one that is cut
- **THEN** each answer is `409 news-limit`, and nothing is written

### Requirement: A failing source is retried or given another address
`POST /api/news/feeds/{feed_id}/retry` SHALL ask the feed at once: when it answers, the failure SHALL be cleared and the source read within 15 minutes; otherwise nothing SHALL be written, and the answer SHALL be `409 site-unreachable` or `409 no-feed`. `PATCH` with `address` SHALL look for a feed there, as for an addition, and give it to the source, its articles, links and name kept. The address of a site that refuses the AI SHALL be refused with `409 ai-refused`, nothing written, for a source that is not general, unless it is the one the catalogue gives to that source; a general source SHALL then become link-only and lose its summaries (RG-111, RG-112, RG-127).

#### Scenario: A source that answers again is read without waiting for its day
- **GIVEN** a source failing for three days, asked this morning, whose site answers again
- **WHEN** the user retries it at 10:00
- **THEN** the answer is `200` with a source that is `read`, and its articles are there before 10:20

#### Scenario: A retry without success changes nothing
- **GIVEN** a source failing for three days
- **WHEN** the user retries it, its site still failing
- **THEN** the answer is `409 site-unreachable`, and the source fails since the same time, with the same last attempt

#### Scenario: A retry during a round is not undone by it
- **GIVEN** a source failing for three days, asked by a round of readings
- **WHEN** its site answers a retry of the user, then fails to answer the request of the round
- **THEN** the source is no longer failing, and its articles are there at the next round

#### Scenario: A retry while the edition is made loses no article
- **GIVEN** a source failing, whose site answers again with an article, and an edition being made
- **WHEN** the user retries it
- **THEN** the article is collected after that edition, and is new for the next one

#### Scenario: A new address replaces a dead one
- **GIVEN** a failing source with two articles, tied to a topic
- **WHEN** the user gives it the address of a site that declares a feed
- **THEN** the answer is `200` with the address of that feed, the source is no longer failing, its two articles and its topic are still there, and the next reading asks the new address without the old validators

#### Scenario: A new address that refuses the AI is for a general source only
- **GIVEN** a source of a topic and a general one, each with an article and its summary, and a site that refuses the AI
- **WHEN** the user gives its address to the first, then to the second
- **THEN** the answers are `409 ai-refused`, nothing written, then `200` with a link-only source whose article is kept without its summary

#### Scenario: An address changed while the old one is read keeps nothing of that reading
- **GIVEN** a source being read, whose site gives a validator
- **WHEN** the user gives it another address before its site answers
- **THEN** nothing of that reading is kept, and the next one asks the new address at once, without validator

#### Scenario: An address another source has is refused
- **WHEN** the user gives a source the address of another one of theirs
- **THEN** the answer is `409 already-followed`, and both are unchanged

### Requirement: The choices of a user are the user's own
Topics, links, sources and counts SHALL be read and written for the authenticated user only; a topic or a source of another user SHALL be unknown. None of these operations SHALL send anything to the AI (RG-12, RG-90).

#### Scenario: Another user's topics and sources are unknown
- **GIVEN** two users, each with a topic and a source of their own
- **WHEN** the first reads the choices, then uses the identifiers of the second in every operation that takes one
- **THEN** nothing of the second is answered, each use answers `404` or the `400` of an unknown reference, and the choices of the second are unchanged

#### Scenario: The choices need the token
- **WHEN** each operation is called without a token, then with a wrong one
- **THEN** each answer is `401`, and no site receives a request

#### Scenario: Changing the choices sends nothing to the AI
- **GIVEN** a user with items, private and public
- **WHEN** the user follows, changes, adds, cuts, retries and forgets
- **THEN** the AI service receives nothing

### Requirement: The logs of the choices hold no content
No log line SHALL hold an address, a host, the name or the words of a topic, the name of a source, nor a title (RG-92).

#### Scenario: Changing the choices logs no content
- **GIVEN** a topic, a site and a title, each with a word of its own
- **WHEN** the user creates the topic, looks for the site, adds it, fails to add a local address and retries a failing source
- **THEN** no log line holds any of those words nor an address

### Requirement: A followed topic has a weight
`GET /api/news` and the answers of `POST /api/news/topics` and `PATCH /api/news/topics/{topic_id}` SHALL give the `weight` of each topic: `more`, `normal` or `less`. A topic SHALL start at `normal`, followed again included, and its weight SHALL be forgotten with it (RG-126, RG-141).

#### Scenario: A topic starts at Normal
- **WHEN** the user follows a topic of the catalogue, then creates « Vélo à Lille »
- **THEN** both answers are `201` with `weight` `normal`, and so are both topics in the choices

#### Scenario: A topic followed again starts at Normal
- **GIVEN** a topic of the catalogue at `less`
- **WHEN** the user stops following it, then follows it again
- **THEN** the choices give it `weight` `normal`

### Requirement: The weight of a topic is changed by the user only
`PATCH /api/news/topics/{topic_id}` SHALL take `weight`, alone or with the name and the words, and answer the topic with it. An unknown value SHALL be refused `400` with type `about:blank`, and nothing changed. Nothing else SHALL change a weight: neither a dismissal, nor a proposal, nor an update of the service (RG-133, RG-141).

#### Scenario: The weight is changed
- **GIVEN** a topic at `normal`
- **WHEN** the user sends `{"weight":"more"}`
- **THEN** the answer is `200` with `weight` `more`, the same name and words, and the choices give it `more`

#### Scenario: An unknown weight is refused
- **WHEN** the user sends `{"weight":"double"}`
- **THEN** the answer is `400` with type `about:blank`, and the topic is unchanged

#### Scenario: Dismissals change no weight
- **GIVEN** a topic at `normal` with five of its events dismissed this week
- **WHEN** the next edition is made
- **THEN** the topic is still at `normal`, with the same words

### Requirement: A proposal of less room is declined for thirty days
`PATCH /api/news/topics/{topic_id}` SHALL take `decline_less` true, which records that the proposal of less room for that topic is declined, and changes neither its weight nor its words; another value SHALL be refused `400`. A topic forgotten SHALL forget its refusal (RG-141).

#### Scenario: A proposal is declined
- **GIVEN** a topic proposed for less room
- **WHEN** the user sends `{"decline_less":true}`
- **THEN** the answer is `200` with the same weight, and the list of the editions no longer proposes it

#### Scenario: A false refusal is refused
- **WHEN** the user sends `{"decline_less":false}`
- **THEN** the answer is `400` with type `about:blank`

#### Scenario: A topic followed again forgets its refusal
- **GIVEN** a topic of the catalogue whose proposal was declined, with three events dismissed this week
- **WHEN** the user stops following it, then follows it again, and three of its new events are dismissed
- **THEN** the list of the editions proposes it

### Requirement: The weight and the refusal of another user are out of reach
Changing the weight or declining a proposal SHALL apply to a topic of the authenticated user only; a topic of another user SHALL answer `404`, and without a token or with a wrong one the answer SHALL be `401`; nothing SHALL be sent to the AI (RG-12, RG-90).

#### Scenario: Another user's topic is unknown
- **GIVEN** two users, each with a topic
- **WHEN** the first sends `{"weight":"less"}`, then `{"decline_less":true}`, for the topic of the second
- **THEN** both answers are `404`, and the topic of the second is unchanged

#### Scenario: The weight needs the token
- **WHEN** `{"weight":"less"}` is sent without a token, then with a wrong one
- **THEN** both answers are `401`, and the AI service receives nothing
