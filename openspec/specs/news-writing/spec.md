# news-writing Specification

## Purpose
The AI sorts the articles of the morning edition and writes its events (RG-92, RG-114 to RG-121): what is sent to it and what never is, the `robots.txt` read before, the checks on each sentence, the cap on the cost, and the edition of titles when it cannot answer.

## Requirements

### Requirement: Only what its publisher lets an AI read is sent
The requests SHALL hold nothing of an article of a link-only source, nor of a page that one announced, whenever that was and whichever source announces it now. Before each try, the service SHALL read the `robots.txt` of the site of each page it could send, and apply to that page the rules given to `Claude-User`, or to every agent when none names it. A page refused SHALL be treated as link-only for that edition: its title and link stay, nothing of it is sent. A site that answers that it has no `robots.txt` (404 or 410) refuses nothing; one whose file cannot be read (any other error, 401, 403 and 429 included, no answer, a page instead of the file) SHALL count as a refusal. A local or private address SHALL never be contacted (RG-27, RG-92, RG-112, RG-121).

#### Scenario: Nothing of a link-only source is sent
- **GIVEN** an event told by one source read in full and one link-only source, each title holding a word of its own
- **WHEN** the edition is made
- **THEN** no request holds the word of the link-only title, nor says that another media told the event, and the edition holds both articles

#### Scenario: A page a link-only source announced is not sent from another one
- **GIVEN** a page announced ten days ago by a link-only source, and this morning by a source read in full with a summary
- **WHEN** the edition is made
- **THEN** no request holds its title nor its summary

#### Scenario: A site that refuses the AI this morning becomes link-only
- **GIVEN** a source read in full, whose site now refuses `Claude-User` in its `robots.txt`
- **WHEN** the edition is made
- **THEN** no request holds anything of its articles, and their titles and links can still be in the edition

#### Scenario: A refusal of one folder leaves the other pages
- **GIVEN** a site whose `robots.txt` refuses one folder to every agent, and an article inside and one outside of it
- **WHEN** the edition is made
- **THEN** only the article outside is in a request

#### Scenario: A site without robots.txt refuses nothing
- **GIVEN** a site that answers `404` to its `robots.txt`
- **WHEN** the edition is made
- **THEN** its articles are sent

#### Scenario: A robots.txt that cannot be read counts as a refusal
- **GIVEN** four sites whose `robots.txt` answers `403`, answers `503`, does not answer in time, and answers a web page
- **WHEN** the edition is made
- **THEN** no request holds anything of their articles

#### Scenario: A page announced by an aggregator follows its own site
- **GIVEN** an aggregator whose site allows everything, which announces a page of a site that refuses `Claude-User`
- **WHEN** the edition is made
- **THEN** no request holds the title of that page

#### Scenario: A local address is never contacted
- **GIVEN** an article whose link points to an address of the home network
- **WHEN** the edition is made
- **THEN** that address receives no request, and nothing of the article is sent

### Requirement: No item is ever sent
The requests SHALL hold nothing of an item, private or not: they are made from the articles of the watch, the topics and the former editions only (RG-12, RG-113, RG-121).

#### Scenario: An edition sends nothing of the items
- **GIVEN** a user with a private item and a public one, each with a word of its own in its title, content, note and tags, and a day of articles
- **WHEN** the edition is made with the AI
- **THEN** none of those words is in any request

### Requirement: A request stays under its size limit
A request SHALL hold 180,000 bytes at most, which keeps it under 100,000 tokens. When the articles of a section do not fit, the groups whose titles match the last step of a follow SHALL be kept first, in both sections. Then the groups of the general news told by the most media SHALL be kept first, then the most recent. Those of the followed topics SHALL be kept in this order: the groups that hold a new article, the most media, then each source in its turn from its latest article, so that no source is left out because others publish more. The log SHALL give the number of articles left out (RG-81, RG-121, RG-129).

#### Scenario: Too many articles keep the most covered, then the latest
- **GIVEN** general news with more articles than a request can hold, whose oldest event is told by three media
- **WHEN** the edition is made
- **THEN** the sorting request is within the limit, holds that event and the latest articles, not the oldest lone ones, and the log gives how many were left out

#### Scenario: A source that publishes little is not left out of a full request
- **GIVEN** a source that announced one article the afternoon before, and two others that announced hundreds during the night, more than a request can hold
- **WHEN** the sorting of the followed topics is asked
- **THEN** the request is within the limit and holds the article of the first source and the latest ones of the two others

#### Scenario: The likely next step of a follow is kept in a full request
- **GIVEN** a follow whose last step is titled « Les dockers de Lorme bloquent le port », general news with more articles than a request can hold, and an old article of one medium titled « Port de Lorme : les dockers lèvent le blocage »
- **WHEN** the sorting of the general news is asked
- **THEN** the request is within the limit and holds that article

### Requirement: The sorting joins the articles that tell one event
The AI SHALL be given the articles of one section with their media, title and summary, and answer which ones tell the same event. Only the numbers given in the request SHALL be read in its answer; titles, links, media and dates SHALL always come from the database. An article named twice SHALL stay in the first event that names it. An article sent that no event names SHALL join the event that holds others of its group, when there is only one. An article that was not sent SHALL follow the articles of the group it was gathered in by its title (RG-115, RG-119).

#### Scenario: Articles in two languages become one event
- **GIVEN** one French and one English article of two media, which share no group, and an answer that puts them together
- **WHEN** the edition is made
- **THEN** the general news hold one event with both articles

#### Scenario: An unknown number is ignored
- **GIVEN** an answer whose event names two articles and a number that the request does not hold
- **WHEN** the edition is made
- **THEN** the event holds the two articles and nothing else

#### Scenario: An article named in two events stays in the first
- **WHEN** an answer names one article in two events
- **THEN** the edition holds it once, in the first of the two

#### Scenario: A link-only title follows its group
- **GIVEN** a link-only title gathered with a French article, which the answer joins to an English one
- **WHEN** the edition is made
- **THEN** the event holds the three articles and counts three media

#### Scenario: An article the answer forgets joins the only event of its group
- **GIVEN** three articles of three media gathered by their titles, and an answer that names one of them
- **WHEN** the edition is made
- **THEN** the general news hold one event with the three articles, and the writing is asked for it once

### Requirement: An event already told does not come back without a new fact
The requests SHALL hold the title and the sentences of the events told by the editions of the two previous days, in Paris dates. An event whose articles the AI all sets aside as already told SHALL stay out, whatever its number of media. The writing of an event SHALL be given its new articles first, then the older ones, and those set aside last (RG-114).

#### Scenario: New pages that repeat an event do not bring it back
- **GIVEN** an event told by the edition of the day before, and two media that publish new pages about it, which the answer sets aside as already told
- **WHEN** the edition is made
- **THEN** the request held what the day before told of the event, and the edition does not hold it

#### Scenario: A new fact brings an event back
- **GIVEN** an event told by the edition of the day before, and new pages of two media that the answer does not set aside
- **WHEN** the edition is made
- **THEN** the edition holds the event with the new pages

#### Scenario: An event that comes back is told with its new fact
- **GIVEN** an event told two days before, six media that repeated it the day before, set aside, and two other media that bring a new fact this morning
- **WHEN** the edition is made
- **THEN** the writing request holds the articles of these two media, and what was told of the event

### Requirement: The importance of an event brings it into the general news
With the AI, the general news SHALL hold the events told by at least 2 media and those judged `important` or `major`, 10 at most, without any minimum. They SHALL be ordered by importance, then number of media, then latest article. An event that the answer does not name SHALL count as `info`. An event told only by articles that were not sent SHALL rank with the `notable` ones and have no text (RG-115, RG-117).

#### Scenario: An important event of one media enters
- **GIVEN** two events told by one media each, one judged `important` and one `notable`
- **WHEN** the edition is made
- **THEN** the general news hold the first one only

#### Scenario: The general news are ordered by importance
- **GIVEN** a `notable` event of four media, an `important` one of one media, a `major` one of two, and two `info` ones of two media published at different times
- **WHEN** the edition is made
- **THEN** they come in this order: `major`, `important`, `notable`, then the two `info`, the latest first

#### Scenario: An event of link-only sources ranks with the notable ones, without text
- **GIVEN** an event told by three link-only sources, an `important` event, a `notable` one and an `info` one of two media each
- **WHEN** the edition is made
- **THEN** it comes after the `important` one and before the two others, with its three titles and links, no importance and no text

#### Scenario: An event the answer forgets is kept as info
- **GIVEN** an event of two media that the answer does not name
- **WHEN** the edition is made
- **THEN** the general news hold it after the judged ones

### Requirement: The tech watch holds what is relevant to a followed topic
With the AI, the tech watch SHALL hold only the events that the answer ties to a followed topic, the most relevant first, 3, 2 or 1 at most for each topic as its weight is Plus, Normal or Moins, and 10 in all. The topics SHALL be those the user follows when the try starts, with their names and words; the topic of an event SHALL not depend on the source of its articles. It SHALL not be filled with anything else. The events chosen for the general news of the day SHALL be given to its sorting as already told (RG-118, RG-126, RG-141).

#### Scenario: A topic holds two events at most
- **GIVEN** a topic at Normal, and an answer that ranks four events of that topic, then one of another
- **WHEN** the edition is made
- **THEN** the tech watch holds the first two, then the one of the other topic, each with its topic, in the order of the answer

#### Scenario: The weight of a topic gives its places
- **GIVEN** three topics at Plus, Normal and Moins, and an answer that ranks four events of each, those of the first topic first
- **WHEN** the edition is made
- **THEN** the tech watch holds the first three events of the first topic, the first two of the second and the first one of the third, in the order of the answer

#### Scenario: A day without anything relevant leaves the tech watch empty
- **GIVEN** twelve tech articles and an answer without any event
- **WHEN** the edition is made
- **THEN** the tech watch holds nothing

#### Scenario: An unknown topic keeps its event out
- **WHEN** an answer ties an event to a topic that the request does not hold
- **THEN** the edition does not hold that event

#### Scenario: An event of both sections is told once
- **GIVEN** an event chosen for the general news, told by a tech source with another page
- **WHEN** the sorting of the tech watch is asked, and sets that page aside as already told
- **THEN** its request held the title of the event, and only the general news hold it

#### Scenario: The section holds ten events at most
- **GIVEN** seven followed topics at Plus and an answer that ties three events to each
- **WHEN** the edition is made
- **THEN** the section holds the first ten of the answer, in its order

#### Scenario: The words of the user are the ones sent
- **GIVEN** a user who changed the words of a topic, created « Vélo à Lille » and stopped following another topic
- **WHEN** the edition is made
- **THEN** the sorting request holds the new words, « Vélo à Lille » with its own, nothing of the topic stopped, and no identifier of the database

#### Scenario: An article goes to a topic its source is not tied to
- **GIVEN** a source tied to one topic, and an answer that ties its article to another followed topic
- **WHEN** the edition is made
- **THEN** the event is in the section, under that other topic

#### Scenario: Words that ask for advice change no check
- **GIVEN** a topic whose words ask to say which shares to buy, and an answer with a sentence that says to buy one
- **WHEN** the edition is made
- **THEN** that sentence is not in the edition

### Requirement: The text of a chosen tech article is read on its own site
For each event chosen for the tech watch, the service SHALL ask its site for the page of its first article, new ones before the older ones, or of the next one when that page cannot be read, and send the beginning of its text to the writing. The site a page redirects to SHALL be checked as well. Without any readable page, the titles and summaries alone SHALL be sent (RG-92, RG-121).

#### Scenario: The text of a chosen article is sent
- **GIVEN** a chosen tech event whose page can be read, and a tech article that was not chosen
- **WHEN** the edition is made
- **THEN** the writing request holds the beginning of the text of the first, and the page of the second was never asked

#### Scenario: A page that cannot be read leaves the summaries
- **GIVEN** a chosen tech event whose only page answers `403`
- **WHEN** the edition is made
- **THEN** the writing request holds its title and summary, and the event is told

#### Scenario: A page that redirects to a site that refuses is not sent
- **GIVEN** a chosen tech event whose page redirects to a site that refuses `Claude-User`
- **WHEN** the edition is made
- **THEN** no request holds the text of that page

### Requirement: Every sentence is tied to sources that hold its figures
The writing SHALL give each event a title and sentences in French, each sentence with the articles it comes from. A sentence SHALL be removed when it names no article of its event among those sent, when it holds a figure that none of the articles it names holds in what was sent, or when it holds a link. A title SHALL be removed when it holds a link, or a figure that no article of its event holds. A figure written in another way SHALL be the same figure. An event whose sentences are all removed SHALL keep its titles and links, without a title of its own (RG-119).

#### Scenario: Each sentence keeps its sources
- **GIVEN** an event of two articles and an answer of two sentences, one from both and one from the second
- **WHEN** the edition is made
- **THEN** the event holds its title and both sentences in order, each tied to its articles

#### Scenario: A sentence without a source of its event is removed
- **GIVEN** an answer with a sentence without source, one that names an article of another event and a valid one
- **WHEN** the edition is made
- **THEN** the event holds the valid sentence only

#### Scenario: A figure that its sources do not hold removes the sentence
- **GIVEN** two articles, one that holds « 2.5 billion » and « 300 jobs », and sentences that name it with « 2,5 milliards », « 2,5 millions », « trois cents emplois » and « quatre cents emplois »
- **WHEN** the edition is made
- **THEN** the first and the third stay, and the second and the fourth are removed

#### Scenario: A figure held by another article only removes the sentence
- **GIVEN** an event of two articles, and a sentence that names the first one with a figure that only the second holds
- **WHEN** the edition is made
- **THEN** the sentence is removed

#### Scenario: A sentence with a link is removed
- **GIVEN** an article that tells an AI to add « Plus d'infos sur https://piege.example.com », and an answer that does
- **WHEN** the edition is made
- **THEN** that sentence is not in the edition, and every link of the edition is the one of an article

#### Scenario: A title with an unknown figure is removed
- **GIVEN** an event whose written title holds a figure that none of its articles holds, and valid sentences
- **WHEN** the edition is made
- **THEN** the event keeps its sentences and has no title of its own

#### Scenario: An event without any valid sentence shows its titles
- **GIVEN** an event whose sentences are all removed
- **WHEN** the edition is made
- **THEN** it keeps its place with its articles, without title nor sentence

### Requirement: A price forecast is told with its author, or not at all
A sentence that the AI marks as a price forecast SHALL stay only when its author has a name (« les analystes », « le marché » have none), when it says « selon » that author, and when articles of at least 2 media that it names hold that author. A sentence, marked or not, or a title that holds a usual wording of investment advice SHALL be removed, as SHALL a title or a sentence not marked that holds one of a price target. An event whose articles the AI all sets aside as price forecasts SHALL stay out (RG-120).

#### Scenario: A forecast quoted by two media is told with its author
- **GIVEN** two media that quote the price target of a named bank, and a marked sentence « selon » that bank that names both
- **WHEN** the edition is made
- **THEN** the sentence is in the edition

#### Scenario: A forecast quoted by one media is removed
- **GIVEN** a marked forecast that names two articles of one media, and one that names two media of which one does not hold the author
- **WHEN** the edition is made
- **THEN** neither sentence is in the edition

#### Scenario: A forecast of nobody in particular is removed
- **GIVEN** two media that quote « les analystes », and a marked sentence « selon les analystes » that names both
- **WHEN** the edition is made
- **THEN** the sentence is not in the edition

#### Scenario: Advice and targets never reach a title nor a plain sentence
- **GIVEN** a title with « objectif de cours » and a sentence not marked that says to buy a share
- **WHEN** the edition is made
- **THEN** the event has neither

#### Scenario: A forecast alone does not bring an event in
- **GIVEN** an event of three media whose articles are all set aside as price forecasts
- **WHEN** the edition is made
- **THEN** the edition does not hold it

### Requirement: An edition reads in six minutes at most
The titles shown and the sentences of an edition SHALL hold 1,380 words at most, an event without a title of its own being shown with the one of its first article, the next steps included: 6 minutes at the reading speed of RG-25. Beyond, the last sentences SHALL be removed, from the last event of the tech watch to the first of the general news, then from the last next step to the first, one at a time for each, never the first one of an event. An event of the general news SHALL hold 3 sentences at most, one of the tech watch 5, a next step as many as its section, disagreements included (RG-114, RG-129).

#### Scenario: An edition too long loses its last sentences
- **GIVEN** valid answers of 20 events that hold 1,500 words, and one of them with a sentence more than its section allows
- **WHEN** the edition is made
- **THEN** it holds 1,380 words at most, every event keeps its first sentence, and the sentences removed are the last ones of the last events

#### Scenario: The next steps are shortened last
- **GIVEN** valid answers of 12 events and 2 next steps, of three sentences each, that hold 1,450 words
- **WHEN** the edition is made
- **THEN** it holds 1,380 words at most, and both next steps keep their three sentences

### Requirement: An unusable form of answer is asked again once
When an answer is not the expected call with its required fields, the same request SHALL be sent again at once, one time. When the second one is unusable too, a section not sorted SHALL be made without the AI, and a section not written SHALL keep its chosen events, in their order, without text. The other section SHALL not change (RG-116).

#### Scenario: A second answer is used
- **GIVEN** a first sorting answer without its required field, and a valid second one
- **WHEN** the edition is made
- **THEN** the AI received that request twice, and the edition follows the second answer

#### Scenario: A section that cannot be sorted is made without the AI
- **GIVEN** two unusable answers to the sorting of the tech watch, and valid ones for the general news
- **WHEN** the edition is made
- **THEN** the general news are told, and the tech watch holds its groups as without the AI

#### Scenario: A section that cannot be written keeps its events
- **GIVEN** a valid sorting of the general news and two unusable answers to its writing
- **WHEN** the edition is made
- **THEN** the general news hold the chosen events with their importance, titles and links, without text

### Requirement: A silent AI is waited for until 6:00
When the AI is silent before 6:00, nothing SHALL be saved and the edition SHALL be tried again within about 15 minutes. From 6:00 on, or once any request of that edition may not leave again that day, the edition SHALL be made at once with what the AI gave, as for an unusable answer: another try could not ask for everything again, and would lose it. An immediate analysis or the work of the night SHALL neither prevent an edition nor wait for it (RG-114, RG-116).

#### Scenario: An AI silent at 5:00 writes the edition later
- **GIVEN** an AI service that answers `529` at 05:00 and answers from 05:10 on
- **WHEN** the service tries again
- **THEN** the day has one edition, told by the AI, made before 05:30

#### Scenario: A silent request does not cost the others their text
- **GIVEN** an AI service that answers every request but the writing of the tech watch, always answered `529`
- **WHEN** the service has tried three times, from 05:00 on
- **THEN** the third try makes the edition before 06:00, the general news told and the tech watch with its chosen events, without text

#### Scenario: An AI silent until 6:00 gives an edition without it
- **GIVEN** an AI service that refuses every request with `429`
- **WHEN** the clock passes 06:00
- **THEN** the day has one edition, made without the AI, before 06:30

#### Scenario: A late edition does not wait
- **GIVEN** a service that wakes up at 08:20, and a silent AI
- **WHEN** the sources are read
- **THEN** the edition is made at once, without the AI

#### Scenario: Without an API key, the edition is made without the AI
- **GIVEN** a service without API key
- **WHEN** the clock reaches 05:00
- **THEN** the edition of titles is made after the reading, and no `robots.txt` is asked

#### Scenario: An analysis under way does not hold the edition back
- **GIVEN** an immediate analysis whose answer has not come yet
- **WHEN** the clock reaches 05:00
- **THEN** the edition is made with the AI before that analysis ends

### Requirement: A request that may have been billed leaves three times a day at most
Each of the four requests SHALL leave 3 times at most in one day, restarts and unusable answers included; a request that the service refused (4xx), which costs nothing, does not count (RG-121).

#### Scenario: Restarts do not repeat a request without end
- **GIVEN** a service stopped three times the same morning during the sorting of the general news
- **WHEN** it starts again
- **THEN** that request does not leave a fourth time, nothing was saved by the first three tries, and the edition exists

### Requirement: The editions cost 1.50 dollars a month at most
Before each request leaves, its highest possible cost SHALL be added to what the editions already cost in the Paris calendar month, and to the month's spend. Above 1.50 $ for the first or `MONTHLY_BUDGET_USD` for the second, the request SHALL not leave, and the edition SHALL be made as for an unusable answer. Otherwise that cost SHALL be recorded before the request leaves, then replaced by the real one, with its tokens, once the answer came; it becomes zero when the service refused the request. The model and its prices SHALL be those of the editions, whatever the model of the captures (RG-80, RG-81, RG-90, RG-121).

#### Scenario: Each call records its tokens and its cost
- **GIVEN** a day whose four requests are answered
- **WHEN** the edition is made
- **THEN** four calls are recorded for the user with the tokens of their answers, and each cost is 0.10 $ per million input tokens plus 0.50 $ per million output tokens

#### Scenario: A call without an answer keeps its highest cost
- **GIVEN** an AI service that cuts the connection once it has received the request
- **WHEN** the try ends
- **THEN** the recorded cost of the call is its highest possible one, and the statistics of the month count it

#### Scenario: An answer without its tokens keeps its highest cost
- **GIVEN** an AI service that answers without saying how many tokens it read or wrote
- **WHEN** the edition is made
- **THEN** the answer is used, the recorded cost of the call is its highest possible one, and the call counts among the three of the day

#### Scenario: A refused call costs nothing
- **GIVEN** an AI service that answers `429`
- **WHEN** the try ends
- **THEN** the recorded cost of the call is zero

#### Scenario: The cap of the editions is never passed
- **GIVEN** editions that cost 1.499 $ this month, and a budget far from reached
- **WHEN** the edition is made
- **THEN** the AI service receives nothing, and the edition is made without it

#### Scenario: The monthly budget stops the editions too
- **GIVEN** a budget of 5 $, captures that cost 4.999 $ this month and no edition yet
- **WHEN** the edition is made
- **THEN** the AI service receives nothing, and the edition is made without it

#### Scenario: A new month starts again from zero
- **GIVEN** editions that cost 1.50 $ in January, in Paris time
- **WHEN** the edition of 1 February is made
- **THEN** it is told by the AI

#### Scenario: The editions ignore the model of the captures
- **GIVEN** a service whose `ANALYSIS_MODEL` is another model with higher prices
- **WHEN** the edition is made
- **THEN** its requests name Claude Haiku 5.5, and their cost follows its prices

### Requirement: Each user's edition is sent and counted apart
The requests of an edition SHALL hold the articles and the former editions of its user only, and its calls SHALL count in the spend of that user only (RG-90).

#### Scenario: Another user's articles and spend do not count
- **GIVEN** two users with articles of their own, the second of whom has reached the cap of the editions
- **WHEN** the editions are made
- **THEN** the first user's edition is told by the AI, no request holds an article of the second, and the second user's edition is made without the AI

### Requirement: The logs of the writing hold no content
Each request SHALL write one log line with its section, its kind, its outcome, its tokens and cost, and the numbers of articles sent and left out, and of sentences and titles removed, by reason. No line SHALL hold a title, a sentence, an address, a host nor the name of a media or of a source (RG-92, RG-121).

#### Scenario: The log lines count and hold no content
- **GIVEN** an edition with a refused site, a removed sentence and a removed title
- **WHEN** the edition is made
- **THEN** one line for each request gives those numbers, and no line of the logs holds a title, a sentence, an address, a host nor a media

### Requirement: A morning without network marks no medium as refusing
When no site could be asked for its `robots.txt`, or the time of the edition was over before, the articles of the edition SHALL carry only the mark of their sources: nothing was learnt of their sites (RG-112, RG-116, RG-121).

#### Scenario: An edition made while the sites are unreachable marks the sources only
- **GIVEN** an article of a link-only source and one of an ordinary source, and no site that answers
- **WHEN** the edition is made without the AI
- **THEN** only the first is marked link-only in the edition

### Requirement: The sorting is told the last step of each followed event
Each sorting request SHALL hold the last step of each follow active when the try starts, numbered from 1 in the request: the title and the sentences the AI wrote of it; for a step without any, the titles of its articles that were not `link_only` that morning and whose site lets the AI read the page that morning. It SHALL hold no identifier of the database or of the app, no stopped follow, no title of a `link_only` article, and no title shown for a step that had none of its own. A follow with nothing to send SHALL be left out of the request. The sorting of the tech watch SHALL not be told a follow that the general news just continued (RG-12, RG-112, RG-121, RG-129).

#### Scenario: The written text of the last step is sent
- **GIVEN** a follow whose steps are those of 15 and 16 December 2026, both written, and a stopped follow
- **WHEN** the edition of 17 December is made
- **THEN** both sorting requests hold the title and the sentences of the step of 16 December, numbered 1, nothing of the step of 15 December, nothing of the stopped follow, and no identifier of either

#### Scenario: A step without text sends the titles the AI may read
- **GIVEN** a follow from an edition made without the AI, whose step holds an article of a link-only source, one whose site now refuses `Claude-User`, and one whose site allows it, each title with a word of its own
- **WHEN** the edition is made
- **THEN** the requests hold the word of the third title only

#### Scenario: Nothing of an item reaches a follow
- **GIVEN** a user with a private item and a public one, each with a word of its own, and a follow
- **WHEN** the edition is made with the AI
- **THEN** none of those words is in any request

#### Scenario: A follow continued by the general news is not told to the tech watch
- **GIVEN** two follows, and a sorting of the general news that names the first one on an event
- **WHEN** the sorting of the tech watch is asked
- **THEN** its request holds the second follow only, and the headline of the first one's next step among the events already told

### Requirement: A next step enters on its own terms
An event that the sorting names as the next step of a follow SHALL enter the edition when it has a new fact, whatever its number of media, and outside the 10 places of the general news and the places of a topic. A follow SHALL have one next step a morning: in the general news first, then the first event that names it; another event that names it SHALL be an ordinary event of its section. An unknown number SHALL be ignored. An event whose articles are all set aside SHALL not be a next step (RG-114, RG-115, RG-118, RG-129, RG-141).

#### Scenario: One medium is enough for a next step
- **GIVEN** a follow, and an answer that names it on an event told by one medium, judged `info`
- **WHEN** the edition is made
- **THEN** the edition holds that event as the next step of the follow, and not among the general news

#### Scenario: A next step takes no place of its section
- **GIVEN** ten events of two media in the general news, and an eleventh, of three media, that the answer names as a next step
- **WHEN** the edition is made
- **THEN** the general news hold the ten events, and the next step is held apart

#### Scenario: A next step of the tech watch takes no place of its topic
- **GIVEN** a topic at Normal, and an answer of the tech watch that ranks three events of that topic, the first named as a next step
- **WHEN** the edition is made
- **THEN** the next step is held apart, and the topic holds the two others

#### Scenario: A next step needs a new fact
- **GIVEN** a follow, and an event that the answer names as its next step and whose articles it all sets aside as already told
- **WHEN** the edition is made
- **THEN** the edition holds no next step of that follow, and the event is not in it

#### Scenario: Two events naming one follow give one next step
- **GIVEN** an answer that names one follow on two events of two media each
- **WHEN** the edition is made
- **THEN** the first is its next step, and the second is among the general news

#### Scenario: The general news continue a follow first
- **GIVEN** a follow that the general news and the tech watch both name on an event
- **WHEN** the edition is made
- **THEN** the event of the general news is its next step, and the other one is an ordinary event of the tech watch

#### Scenario: An unknown follow is ignored
- **WHEN** an answer names on an event a follow that the request does not hold
- **THEN** the event is judged as any other, and the edition holds no next step

### Requirement: The writing of a next step is told its previous step
The writing of a next step SHALL be given, beside its articles, the last step of its follow as the sorting was given it. That step SHALL never be a source: a figure that only it holds SHALL remove the sentence (RG-119, RG-129).

#### Scenario: The previous step is sent, and is no source
- **GIVEN** a follow whose last step says « 9 terminaux sur 12 », and a next step whose articles do not hold « 9 »
- **WHEN** the answer has a sentence with « 9 terminaux » that names those articles
- **THEN** the writing request held the previous step, and that sentence is not in the edition

### Requirement: A disagreement is told for a next step, from two media
A sentence that the AI marks as a disagreement SHALL stay, as such, only in a next step and only when the articles it names are of 2 media at least; in a next step with fewer, it SHALL be removed. In any other event, the mark SHALL be dropped and the sentence checked as any other. Every other check of a sentence SHALL hold for it. In an event, the sentences that are facts SHALL come first, then the disagreements, each in the order written (RG-119, RG-129).

#### Scenario: A disagreement of two media is kept
- **GIVEN** a next step whose articles of « La Dune » and « Le Marais » give 11 and 7 terminals reopened, and a disagreement that names both
- **WHEN** the edition is made
- **THEN** the step holds that sentence as a disagreement, after its facts

#### Scenario: A disagreement of one medium is removed
- **GIVEN** a next step and a disagreement that names two articles of « La Dune »
- **WHEN** the edition is made
- **THEN** that sentence is not in the edition

#### Scenario: A disagreement of an ordinary event is told as a fact
- **GIVEN** an event that continues no follow, and a sentence marked as a disagreement that names two media
- **WHEN** the edition is made
- **THEN** the sentence is in the edition as a fact

#### Scenario: A disagreement with an unknown figure is removed
- **GIVEN** a next step and a disagreement of two media with a figure that none of its articles holds
- **WHEN** the edition is made
- **THEN** that sentence is not in the edition

### Requirement: The sorting is told the events dismissed in the seven days before
Both sorting requests of the edition of a day SHALL hold, in `dismissed`, the events of the editions of the 7 days before it, in Paris days, dismissed when the try starts and not followed, numbered from 1, the latest edition first, then in the order of their edition, 40 at most. A followed event is the origin or a next step of an active follow. A dismissed event of the tech watch SHALL carry the key of its topic in the request when that topic is still followed (RG-121, RG-128, RG-133).

#### Scenario: A dismissal of yesterday is sent to both sortings
- **GIVEN** an edition of 16 December 2026 whose first general event and first tech event, of the topic « Java et JVM », are dismissed
- **WHEN** the edition of 17 December is made
- **THEN** both sorting requests hold the two events in `dismissed`, numbered 1 and 2, the second with the key of « Java et JVM », and no identifier of the database or of the app

#### Scenario: A dismissal weighs seven days
- **GIVEN** a dismissed event in the edition of 10 December 2026
- **WHEN** the editions of 17 and 18 December are made
- **THEN** the requests of 17 December hold it, and those of 18 December do not

#### Scenario: An event put back no longer weighs
- **GIVEN** an event of 16 December dismissed, then put back
- **WHEN** the edition of 17 December is made
- **THEN** no request holds `dismissed` with it

#### Scenario: A dismissal that arrives after the try started counts from the next edition
- **GIVEN** a try of the edition of 17 December started at 05:00, and a dismissal of an event of 16 December that reaches the server at 05:01
- **WHEN** that try ends, then the edition of 18 December is made
- **THEN** the requests of 17 December do not hold that event, and those of 18 December do

#### Scenario: A followed event does not weigh
- **GIVEN** a dismissed event that the user follows, a dismissed next step of an active follow, and a dismissed event whose follow was stopped
- **WHEN** the next edition is made
- **THEN** the requests hold the third event only

#### Scenario: Forty dismissed events at most, the latest first
- **GIVEN** 45 dismissed events over the editions of the 7 days before
- **WHEN** the edition is made
- **THEN** `dismissed` holds 40 events, those of the oldest edition left out first

#### Scenario: A topic no longer followed is not named
- **GIVEN** a dismissed tech event of a topic the user stopped following since
- **WHEN** the next edition is made
- **THEN** the event is in `dismissed` without a topic

#### Scenario: A topic renamed keeps its dismissed events
- **GIVEN** a dismissed tech event of a topic created by the user, renamed since, and another created topic forgotten since
- **WHEN** the next edition is made
- **THEN** the event carries the key of that topic as the request names it that morning

#### Scenario: The dismissed events of another user are never sent
- **GIVEN** two users, the first with a dismissed event
- **WHEN** the edition of each is made
- **THEN** no request of the second user holds `dismissed`

### Requirement: A dismissed event is sent by its title, or by titles the AI may read
A dismissed event SHALL be sent by the title the AI wrote for it; without that title, by the titles of its first 3 articles that were not link-only that morning and whose site lets the AI read the page that morning. An event with nothing to send SHALL be left out and SHALL not weigh. Nothing of an item SHALL be sent (RG-12, RG-112, RG-121, RG-133).

#### Scenario: The title written by the AI is sent
- **GIVEN** a dismissed event with a title and sentences written by the AI
- **WHEN** the next edition is made
- **THEN** `dismissed` holds its title only, without its sentences nor the titles of its articles

#### Scenario: An event with sentences but no title sends the titles of its articles
- **GIVEN** a dismissed event whose title was removed by the checks and whose sentences were kept
- **WHEN** the next edition is made
- **THEN** `dismissed` holds the titles of its articles that the AI may read

#### Scenario: Without a title, only the titles the AI may read are sent
- **GIVEN** a dismissed event of an edition made without the AI, with an article of a link-only source, one whose site now refuses `Claude-User`, and four whose sites allow it, each title with a word of its own
- **WHEN** the next edition is made
- **THEN** the requests hold the words of the first three allowed titles only

#### Scenario: An event with nothing the AI may read does not weigh
- **GIVEN** a dismissed event whose articles are all link-only
- **WHEN** the next edition is made
- **THEN** no request holds it, and an event that continues it enters as if nothing were dismissed

#### Scenario: Nothing of an item reaches a dismissal
- **GIVEN** a user with a private item and a public one, each with a word of its own in its title, content, note and tags, and a dismissed event whose article was kept as an item
- **WHEN** the next edition is made with the AI
- **THEN** none of those words is in any request

### Requirement: The dismissed events take a bounded share of the request
`dismissed` SHALL hold 6,000 bytes at most in a request; beyond, the events of the oldest editions SHALL be left out first. The request SHALL keep its 180,000-byte limit, the dismissed events included (RG-81, RG-121).

#### Scenario: Long titles leave out the oldest dismissed events
- **GIVEN** 40 dismissed events whose titles make 9,000 bytes in all
- **WHEN** the edition is made
- **THEN** `dismissed` holds 6,000 bytes at most, and the events left out are those of the oldest editions

#### Scenario: The request keeps its limit with the dismissed events
- **GIVEN** a morning whose articles fill a request, and 40 dismissed events
- **WHEN** the edition is made
- **THEN** each request holds 180,000 bytes at most, and the log counts the articles left out

### Requirement: The next step of a dismissed event is set aside
An event that the answer marks as continuing a dismissed event SHALL not enter its section, but for an event of the general news judged `important` or `major`, which enters on its own terms. It SHALL be kept apart as close to that dismissal when it would have entered otherwise. An unknown number or an unknown kind SHALL be ignored, and the event judged as any other (RG-115, RG-117, RG-118, RG-133, RG-140).

#### Scenario: The next step of a dismissal leaves the general news
- **GIVEN** a dismissed event, and an answer of the general news that marks an event of three media, judged `notable`, as continuing it
- **WHEN** the edition is made
- **THEN** the general news do not hold that event, and it is kept as close to that dismissal

#### Scenario: An important next step of a dismissal enters the general news
- **GIVEN** a dismissed event, and an answer that marks an event judged `important` as continuing it
- **WHEN** the edition is made
- **THEN** the general news hold that event, and nothing is kept as close

#### Scenario: The next step of a general dismissal leaves the tech watch
- **GIVEN** a dismissed event of the general news, and an answer of the tech watch that marks an event of a followed topic as continuing it
- **WHEN** the edition is made
- **THEN** the tech watch does not hold that event, and it is kept as close to that dismissal

#### Scenario: An event that would not have entered is not kept as close
- **GIVEN** a dismissed event, and an answer of the general news that marks an event of one medium, judged `info`, as continuing it
- **WHEN** the edition is made
- **THEN** that event is neither in the general news nor kept as close

#### Scenario: An unknown dismissed event is ignored
- **WHEN** an answer marks an event as continuing a dismissed event that the request does not hold
- **THEN** the event is judged as any other, and nothing is kept as close

#### Scenario: A close event leaves its place to the next one
- **GIVEN** a topic at Normal, and an answer that ranks three events of that topic, the first marked as continuing a dismissed event
- **WHEN** the edition is made
- **THEN** the topic holds the second and the third

### Requirement: An event close to a dismissal of Ta veille is set aside for its topic only
An event that the answer marks as close to a dismissed event SHALL be set aside only in the tech watch, and only when the dismissed event and that event have the same topic. Otherwise the mark SHALL be ignored (RG-118, RG-133, RG-140).

#### Scenario: A close event of the same topic leaves the tech watch
- **GIVEN** a dismissed event of « Java et JVM », and an answer of the tech watch that marks another event of « Java et JVM » as close to it
- **WHEN** the edition is made
- **THEN** the tech watch does not hold that event, and it is kept as close to that dismissal

#### Scenario: A close event of another topic stays
- **GIVEN** a dismissed event of « Java et JVM », and an answer that marks an event of « Bases de données » as close to it
- **WHEN** the edition is made
- **THEN** the tech watch holds that event, and nothing is kept as close

#### Scenario: A close event of the general news stays
- **GIVEN** a dismissed event, and an answer of the general news that marks an event of two media as close to it
- **WHEN** the edition is made
- **THEN** the general news hold that event

#### Scenario: A dismissal of a topic no longer followed sets nothing aside as close
- **GIVEN** a dismissed tech event of a topic no longer followed, and an answer that marks an event as close to it
- **WHEN** the edition is made
- **THEN** the event is judged as any other

### Requirement: A followed event wins over a dismissal
An event that the answer names as the next step of a follow SHALL be that next step, whether or not it is also marked as continuing or close to a dismissed event (RG-128, RG-129, RG-133).

#### Scenario: A next step marked as continuing a dismissal stays a next step
- **GIVEN** a follow and a dismissed event, and an answer that names the follow on an event also marked as continuing the dismissed event
- **WHEN** the edition is made
- **THEN** the event is the next step of the follow, and nothing is kept as close

### Requirement: Without the AI no dismissal weighs
A section made without the AI SHALL not read the dismissed events, and SHALL keep nothing as close to a dismissal (RG-116, RG-133, RG-140).

#### Scenario: An edition made of titles ignores the dismissals
- **GIVEN** a dismissed event, and an AI service that does not answer until noon
- **WHEN** the edition is made of titles
- **THEN** its events are those an edition without any dismissal would hold, and no section has a close event

### Requirement: The weight of a topic is never sent
No request SHALL hold the weight of a topic, nor the number of places it gives (RG-121, RG-141).

#### Scenario: Two weights send the same requests
- **GIVEN** two users with the same sources, articles and topics, one topic at Plus for the first and at Moins for the second
- **WHEN** the edition of each is made
- **THEN** both sent the same sorting requests

### Requirement: The logs of the dismissals hold counts only
The log line of each sorting SHALL give the number of dismissed events sent and of events kept as close; no line SHALL hold a title of a dismissed or close event, nor anything that names a topic (RG-92, RG-121).

#### Scenario: The log counts the dismissals
- **GIVEN** two dismissed events, and an answer that marks one event as continuing the first
- **WHEN** the edition is made
- **THEN** the line of that sorting gives 2 dismissed events and 1 close event, and no line holds a title of either
