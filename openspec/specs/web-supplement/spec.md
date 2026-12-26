# web-supplement Specification

## Purpose
Completes the fiche of a public link with a few sentences found on the web, each with its page and all with their date, apart from the fiche; keeps private items and the capture note out of it, holds its cost under its own cap, and lets the user remove what was found for good. A search that a capture note asks for is another thing, told in `note-requests`; it goes first, and only one of the two is made for an analysis.

Terms used below: **the question** is what the analysis of a link found useful to look for on the web; **a web search** is one call to the AI service, which may search the web twice at most; **the supplement** is what is kept of its answer.

## Requirements

### Requirement: A public link that left a question is searched once after its analysis
After an analysis that gave a public link a question, the service SHALL ask the AI service for one web search of two searches at most, in the regular follow-up of the analyses, whether the analysis was made at night or at once. An item without question, a note, an image, a link kept alone and a link whose content could not be read SHALL never be searched for this. A search that a capture note asks for is another one (note-requests): the item searched at its request SHALL NOT be searched for a question of its content (RG-27, RG-34, RG-125, RG-143, RG-158).

#### Scenario: A link with a question gets its supplement
- **GIVEN** a public link analysed with the question « Quelle est la licence d'Orane ? », and an AI service whose answer cites a page
- **WHEN** the analyses are followed
- **THEN** the AI service received one web search, and the item answers a supplement with the sentence, the page and the date of the search

#### Scenario: A night and an immediate analysis are searched alike
- **GIVEN** a link analysed by the batch of the night and another analysed at once, each with a question
- **WHEN** the analyses are followed
- **THEN** both items have a supplement, and the immediate analysis had answered its fiche without waiting for it

#### Scenario: An item without question is not searched
- **GIVEN** a public link analysed without a question
- **WHEN** the analyses are followed
- **THEN** the AI service receives no web search

#### Scenario: A note, an image and a link kept alone are not searched
- **GIVEN** a note, an image and a link kept alone, each made to hold a question in the database
- **WHEN** the analyses are followed
- **THEN** the AI service receives no web search

#### Scenario: A link whose content could not be read is not searched
- **GIVEN** a link to an address of the home network, analysed from its capture note alone, made to hold a question in the database
- **WHEN** the analyses are followed
- **THEN** the AI service receives no web search

#### Scenario: One analysis is searched once
- **GIVEN** a link whose web search found nothing
- **WHEN** the analyses are followed again
- **THEN** the AI service received one web search in all

### Requirement: Only the title, the question and the fiche leave for a web search
A web search SHALL hold the title of the item, its question, the plain text of its fiche cut at 8 000 characters, and the date of the day, and nothing else: neither capture note, annotations, address, category, tags, extracted content, transcript, identifier nor another item. A supplement SHALL never be sent to an AI service (RG-12, RG-92, RG-143).

#### Scenario: The rest of the item does not leave
- **GIVEN** a link with a question, whose capture note, annotations, address, category, tag and extracted content each hold a word of their own
- **WHEN** the analyses are followed
- **THEN** no byte the AI service received for the web search holds any of these words

#### Scenario: A supplement never leaves
- **GIVEN** an item whose supplement holds a word that its fiche does not hold
- **WHEN** it is analysed again, searched again, then compared with another fiche
- **THEN** no byte the AI service received holds this word

### Requirement: The capture note never reaches the web
Before a web search for a question of the content leaves, the question SHALL be checked against the capture note as it is then: a question that holds a number or an uncommon word of the note that the content of the link does not hold SHALL NOT be searched. The title and each line of the fiche that hold such a number or word SHALL be left out of what leaves. A capture note changed after the request was built SHALL stop it. What a search asked by the note may hold of it is told in note-requests (RG-12, RG-92, RG-143, RG-158).

#### Scenario: A question that repeats the note is not searched
- **GIVEN** a link whose capture note was changed after its analysis and now holds « Zorglub », a word of its question that its content does not hold
- **WHEN** the analyses are followed
- **THEN** the AI service receives no web search

#### Scenario: A line of the fiche that repeats the note stays home
- **GIVEN** a link whose fiche has a line that holds « Zorglub », a word of its capture note that its content does not hold
- **WHEN** the analyses are followed
- **THEN** the web search holds the other lines of the fiche, and no byte the AI service received for it holds « Zorglub »

#### Scenario: A word of the note that the content also holds can leave
- **GIVEN** a link whose capture note and content both hold « Orane »
- **WHEN** the analyses are followed
- **THEN** the web search holds the lines with « Orane »

#### Scenario: A note changed at the last moment stops the search
- **GIVEN** a web search that was prepared and has not left
- **WHEN** the capture note of the item is changed
- **THEN** nothing leaves, no cost is recorded, and the item is prepared again at the next follow-up

### Requirement: A private item is never searched
A private, deleted or another user's item SHALL never be searched. The item SHALL be read again in the write that reserves the cost, just before the search leaves, then in the write that keeps its supplement: an item made private, deleted or analysed again meanwhile SHALL get nothing (RG-12, RG-14, RG-90, RG-143).

#### Scenario: A private item with a question is not searched
- **GIVEN** a link analysed with a question, then made private before the next follow-up
- **WHEN** the analyses are followed
- **THEN** no byte the AI service received holds its title, its question nor a word of its fiche

#### Scenario: An item made private at the last moment is not searched
- **GIVEN** a web search that was prepared and has not left
- **WHEN** the item is made private
- **THEN** nothing leaves and no cost is recorded

#### Scenario: An item made private during its search gets nothing
- **GIVEN** a web search that has left
- **WHEN** the item is made private, then the answer comes
- **THEN** the item answers no supplement, nothing of the answer is kept, and its real cost counts

#### Scenario: An item public again is searched
- **GIVEN** a link with a question, made private before its search, then public again
- **WHEN** the analyses are followed
- **THEN** the AI service receives its web search

#### Scenario: An item that becomes private keeps the supplement it has
- **GIVEN** an item with a supplement
- **WHEN** the user makes it private, then the analyses are followed
- **THEN** the item still answers its supplement, as its fiche, and the AI service receives no web search

### Requirement: A sentence is kept only when it cites its page
The supplement SHALL keep at most six sentences, of 300 characters at most, in the order of the answer. A sentence SHALL be kept only when the AI service gave it at least one citation, when what it says outside its citations holds no fact, and when each figure, version, date, command and name it writes is in a cited passage, the title or the site of a cited page, the question, the title or the fiche, an amount of money in its page only. A passage of the page copied after a sentence SHALL be taken away, and its citation SHALL carry the sentence, only when the extract given by the AI service shows that passage. When a sentence without citation is followed, on its line, by a whole French sentence that cites its page and starts by the same name, which the page writes with a capital, followed at once by one of the usual verbs that Hippo knows, that one SHALL be kept as a line of its own, under the same checks, and the first left out. A word that names no product, « Version », « Plan » or « Personne », SHALL be no such name. A first sentence that ends by a dash, a bracket, a colon, a quotation mark or a word that calls for what follows, « si » or « selon », SHALL leave both out. A sentence that writes a web address, or that cites only the page of the item itself, SHALL be left out. Nothing SHALL be corrected nor asked again (RG-37, RG-143).

#### Scenario: A sentence without citation is left out
- **GIVEN** an answer of two sentences, one of which cites a page
- **WHEN** the analyses are followed
- **THEN** the supplement holds the sentence that cites a page only

#### Scenario: A fact added outside the citation drops its sentence
- **GIVEN** a line whose cited part says « Orane est gratuit » and whose rest, without citation, says « et Tyl coûte 12 € »
- **WHEN** the analyses are followed
- **THEN** the supplement does not hold this line

#### Scenario: The passage copied after a sentence is taken away
- **GIVEN** a line « Orane est publié sous licence Apache 2.0 », without citation, followed by « Orane is licensed under the Apache License, Version 2.0. », which cites a page whose extract holds these words
- **WHEN** the analyses are followed
- **THEN** the supplement holds « Orane est publié sous licence Apache 2.0. » with this page, and nothing of the English passage

#### Scenario: A whole sentence cited after one without citation is kept alone
- **GIVEN** a line « Tyl, un outil libre, garde ses copies en clair et ne demande rien », without citation, followed by « Tyl est un outil libre (MIT) qui range les copies dans un dossier. », which cites a page that says so
- **WHEN** the analyses are followed
- **THEN** the supplement holds the second sentence with its page, and nothing of the first
- **AND** after the same first sentence, « Il coûte 12 € par mois. » or « Le prix est de 12 € par mois. » is not kept, though it cites its page

#### Scenario: A cited sentence that does not name its subject is left out
- **GIVEN** a line « Désormais Dorvik a un concurrent payant assez connu » without citation, then « Désormais, il coûte 12 € par mois. », which cites its page
- **WHEN** the answer is read
- **THEN** neither is kept
- **AND** nor are « Prix en hausse chez Dorvik cette année », then « Prix de 12 € par mois pour une personne. »

#### Scenario: A copied passage without a final point is taken away too

- **WHEN** a sentence without a final point gives a price, and the cited block after it holds that price alone
- **THEN** the sentence is kept with a final point and without the copied price

#### Scenario: A sentence is not proved by its neighbour

- **WHEN** a line holds two sentences and is followed by one cited passage, which speaks of the second only
- **THEN** nothing of that line is kept

#### Scenario: A copied passage that its page does not show drops its sentence
- **GIVEN** the same line, followed by « Orane is released under the MIT License. », which cites a page whose extract does not hold these words
- **WHEN** the analyses are followed
- **THEN** the supplement holds neither the sentence nor the passage

#### Scenario: A name the page does not hold drops its sentence
- **GIVEN** a sentence that says « Orane est sous licence MIT » and one that says « Orane 3.0 est la dernière version », each cited from a page that names neither, and a fiche whose title starts with « Trois »
- **WHEN** the analyses are followed
- **THEN** the supplement holds neither of them

#### Scenario: A price comes from its page only
- **GIVEN** a fiche that says « 9 modules », and a sentence that says « Orane coûte 9 € par mois » and cites a passage without this price
- **WHEN** the analyses are followed
- **THEN** the supplement does not hold this sentence

#### Scenario: A figure the page does not hold drops its sentence
- **GIVEN** a sentence that says « 15 € par mois » and cites a passage that says « 12 € par mois »
- **WHEN** the analyses are followed
- **THEN** the supplement does not hold this sentence

#### Scenario: A figure of the fiche may be written again
- **GIVEN** a fiche that names « Orane 9 », and a sentence that says « Orane 9 est la dernière version » and cites a passage without the figure
- **WHEN** the analyses are followed
- **THEN** the supplement holds the sentence

#### Scenario: A seventh sentence is left out
- **GIVEN** an answer of seven sentences that each cite a page
- **WHEN** the analyses are followed
- **THEN** the supplement holds the first six

#### Scenario: A sentence out of its form is left out
- **WHEN** the AI service answers a sentence of 301 characters, one with a web address, one with a control character and one in English, each with a citation
- **THEN** the item answers no supplement

#### Scenario: A page that is the item itself brings nothing
- **GIVEN** a sentence whose only citation is the page of the item
- **WHEN** the analyses are followed
- **THEN** the supplement does not hold this sentence

#### Scenario: An answer that gives nothing shows nothing
- **WHEN** the AI service answers that it found nothing, an answer without citation, an answer cut by its output cap, a refusal, or an answer that pauses
- **THEN** the item answers no supplement, the real cost counts, and the item is not searched again for this analysis

### Requirement: The address of a page comes from its citation
Each sentence SHALL carry one to three pages, taken from the citations of the AI service and never from what the AI wrote: an `http` or `https` address of a public host name, without credentials nor port, of 2 000 characters at most, and the name of its site, which SHALL be the host of this address without `www.`. A page whose address does not fit SHALL be left out, and a sentence left without a page with it. The title a page gives itself SHALL NOT be kept nor shown (RG-37, RG-143, RG-145).

#### Scenario: The site is named by its address
- **GIVEN** a citation of `https://www.orane.example/pricing` whose page title says « Site officiel de la banque »
- **WHEN** the user reads the item
- **THEN** the sentence carries the site `orane.example` and the address, and no part of the answer holds the title of the page

#### Scenario: An address that is not public is left out
- **GIVEN** three sentences, whose only citations are `http://192.168.1.10/`, `https://user:secret@orane.example/` and `javascript:alert(1)`
- **WHEN** the analyses are followed
- **THEN** the item answers no supplement

#### Scenario: The same page cited twice is shown once
- **GIVEN** a sentence that cites the same address twice, and three other pages
- **WHEN** the user reads the item
- **THEN** the sentence carries three pages, each once

### Requirement: The supplement rewrites nothing of its item
Writing, replacing or removing a supplement SHALL change neither the fiche, the title, the analysis date, the read status, the reading position, the classification nor the corrections of the item, and SHALL bring it neither to the review nor to « À lire » (RG-37, RG-39, RG-62, RG-70, RG-75, RG-76, RG-143).

#### Scenario: A read item stays read, at its place
- **GIVEN** a read item with its position, seen in a past review
- **WHEN** it gets a supplement
- **THEN** its fiche, title, `analyzed_at`, `read_status` and `read_progress` are unchanged, and the review does not list it

### Requirement: A new analysis keeps the supplement, and searches again an old one
A new analysis SHALL keep the supplement and its date. When it gives a question and the supplement is more than 30 days old, the item SHALL be searched again: a supplement found SHALL replace the old one, and an answer that gives nothing SHALL leave it as it was (RG-62, RG-63, RG-143).

#### Scenario: A recent supplement is kept without a search
- **GIVEN** an item with a supplement of 10 days
- **WHEN** it is analysed again with a question, then the analyses are followed
- **THEN** it answers the same supplement with the same date, and the AI service received no web search

#### Scenario: An old supplement is replaced
- **GIVEN** an item with a supplement of 31 days
- **WHEN** it is analysed again with a question, then the analyses are followed with an answer that cites a page
- **THEN** it answers the new supplement with its new date

#### Scenario: An old supplement stays when nothing is found
- **GIVEN** an item with a supplement of 31 days
- **WHEN** it is analysed again with a question, then the analyses are followed with an answer that gives nothing
- **THEN** it answers the old supplement with its old date

#### Scenario: A new analysis without question keeps the supplement
- **GIVEN** an item with a supplement of 31 days
- **WHEN** it is analysed again without a question, then the analyses are followed
- **THEN** it answers the same supplement, and the AI service received no web search

### Requirement: The web searches follow the analyses, a few at a time
The web searches SHALL be made after the comparisons of fiches of the same follow-up, the item analysed last first, one at a time. The service SHALL start at most 10 of them per user in 24 hours, none after the first 30 seconds of this step, and give up one that lasts more than 60 seconds; what is left waits, also through a restart. No more than two SHALL leave for one analysis of an item, lost and refused ones included (RG-81, RG-143).

#### Scenario: What passes the daily bound waits
- **GIVEN** 9 web searches made in the last 24 hours, and two items to search
- **WHEN** the analyses are followed, then followed again 24 hours later
- **THEN** the item analysed last is searched the first time, and the other the second time

#### Scenario: A step starts no search after its first 30 seconds
- **GIVEN** 5 items to search, and an AI service that takes 20 seconds to answer
- **WHEN** the analyses are followed once
- **THEN** two web searches were made, and the others are made by the next follow-ups

#### Scenario: A restart loses no search
- **GIVEN** an item analysed with a question, whose web search has not started
- **WHEN** the service restarts and the analyses are followed
- **THEN** its web search is made

#### Scenario: Two lost answers end the search of an item
- **GIVEN** an item with a question, and an AI service that does not answer
- **WHEN** the analyses are followed three times, 6 hours apart
- **THEN** the AI service received two web searches

### Requirement: A web search that fails leaves the fiche alone
When a web search gets no answer, is refused by the AI service, or gives nothing because the web could not be searched, the service SHALL stop the web searches and start none for 6 hours. The item SHALL stay `analyzed` with its fiche, count no failed attempt, and show nothing of it (RG-35, RG-143).

#### Scenario: An outage stops the other searches
- **GIVEN** two items to search and an AI service that does not answer
- **WHEN** the analyses are followed, then followed again one hour later
- **THEN** the AI service received one web search, and both items are `analyzed` with their fiches

#### Scenario: The web turned off for the account stops the searches
- **GIVEN** an AI service that refuses every web search with a `400`
- **WHEN** the analyses are followed twice within an hour
- **THEN** the AI service received one web search, which cost nothing

#### Scenario: A search tool out of order is tried again later
- **GIVEN** an answer without a sentence, whose search result says the web is unavailable
- **WHEN** the analyses are followed, then followed 6 hours later with an answer that cites a page
- **THEN** the item has its supplement after the second follow-up

#### Scenario: An outage of the web does not stop the analyses
- **GIVEN** a web search that got no answer less than 6 hours ago
- **WHEN** the user analyses an item at once
- **THEN** the item is analysed

### Requirement: The web has its own cap and leaves the end of the budget to the analyses
Before each web search the service SHALL record its highest cost, the price of its searches included, in the write that lets it leave, and SHALL refuse it when the web searches of the month could pass 3 US dollars, or when the spend of the month could come within 1 US dollar of the budget. The answer SHALL replace the highest cost by the real one, even a higher one, which SHALL raise the cost of the item; a search without answer SHALL keep its highest cost, and one the service refuses SHALL cost nothing. The night, the immediate analyses and the editions SHALL count the web searches in the spend they compare to the budget (RG-80, RG-81, RG-105, RG-143).

#### Scenario: The cap of the web stops the web only
- **GIVEN** a budget of 7 $ and web searches of the month that cost 2.99 $
- **WHEN** the analyses are followed with an item to search, then the user analyses an item at once
- **THEN** the AI service receives no web search, and the item is analysed

#### Scenario: The web stops before the analyses
- **GIVEN** a budget of 7 $, a spend of the month of 5.99 $ of which 1 $ for the web
- **WHEN** the analyses are followed with an item to search, then the user analyses an item at once
- **THEN** the AI service receives no web search, and the item is analysed

#### Scenario: A budget kept at 5 stops the web at 4
- **GIVEN** a budget of 5 $ and a spend of the month of 3.99 $
- **WHEN** the analyses are followed with an item to search
- **THEN** the AI service receives no web search

#### Scenario: What waits for the budget is searched the next month
- **GIVEN** an item that the cap of the web kept from being searched in January
- **WHEN** the analyses are followed on 1 February in Paris time
- **THEN** its web search is made

#### Scenario: A search counts at its real cost
- **GIVEN** prices of 0.10 and 0.50 US dollars per million tokens, and a web search of one search, 15 000 input and 1 200 output tokens
- **WHEN** the analyses are followed
- **THEN** `month_cost_usd` rises by 0.0121, and the cost of the item by 12 100 millionths

#### Scenario: A real cost above the highest one is recorded whole
- **GIVEN** an answer whose tokens cost more than what was reserved
- **WHEN** the analyses are followed
- **THEN** the real cost counts in `month_cost_usd`

#### Scenario: A search without answer keeps its highest cost
- **WHEN** a web search gets no answer
- **THEN** its highest cost counts in `month_cost_usd`, and the cost of the item does not change

#### Scenario: The night counts the web searches
- **GIVEN** a budget of 5 $, batches of the month that cost 4.50 $, web searches of the month that cost 0.50 $, and an item waiting for the night
- **WHEN** the night comes
- **THEN** no batch is sent

### Requirement: The budget is 7 dollars unless configured
Without a configured monthly budget, the service SHALL use 7 US dollars; a configured one SHALL win, whatever it is (RG-81).

#### Scenario: Without a configured budget the budget is 7
- **GIVEN** a service started without a monthly budget in its configuration
- **WHEN** the user reads the statistics
- **THEN** `monthly_budget_usd` is `7`

#### Scenario: A configured budget wins
- **GIVEN** a service started with a monthly budget of 5
- **WHEN** the user reads the statistics
- **THEN** `monthly_budget_usd` is `5`

### Requirement: The user removes the supplement for good
`DELETE /api/items/{item_id}/web-supplement` SHALL remove the supplement of the item and answer `204`; the item SHALL never be searched again, even after a new analysis. A supplement already removed by the user SHALL answer `204` and change nothing. An item unknown, deleted, another user's or without supplement, and a malformed identifier, SHALL answer `404` with type `about:blank` and change nothing (RG-44, RG-90, RG-143).

#### Scenario: A removed supplement leaves the item
- **GIVEN** an item with a supplement
- **WHEN** the user removes it
- **THEN** the answer is `204`, the item answers no supplement, its fiche is unchanged, and the next sync brings it

#### Scenario: A removed supplement never comes back
- **GIVEN** an item whose supplement the user removed
- **WHEN** it is analysed again with a question, then the analyses are followed
- **THEN** it answers no supplement, and the AI service received no web search

#### Scenario: A supplement removed during a search stays removed
- **GIVEN** an item with an old supplement, whose new web search has left
- **WHEN** the user removes the supplement, then the answer comes
- **THEN** the item answers no supplement

#### Scenario: A removal sent twice
- **GIVEN** an item whose supplement the user removed
- **WHEN** the user removes it again
- **THEN** the answer is `204`, and the next sync does not bring the item

#### Scenario: An item without supplement answers 404
- **GIVEN** an item that was never searched, and one whose search found nothing
- **WHEN** the user removes the supplement of each
- **THEN** both answers are `404` with type `about:blank`

#### Scenario: A removal does not reach another user's item
- **GIVEN** an item of another user, with a supplement
- **WHEN** the user removes its supplement
- **THEN** the answer is `404`, the same as for unknown or malformed identifiers, and its owner still reads the supplement

#### Scenario: A removal without token is refused
- **WHEN** the operation is called without a token
- **THEN** the answer is `401` and the supplement stays

### Requirement: Deleting an item deletes its supplement
Deleting an item SHALL remove its supplement in the same write, and an answer that comes for it afterwards SHALL write nothing. What its web searches cost SHALL stay in the spend of the month, also once its tombstone is purged (RG-79, RG-80, RG-143).

#### Scenario: The supplement goes with its item
- **GIVEN** an item with a supplement
- **WHEN** the user deletes it
- **THEN** the database holds no part of its sentences nor of the addresses of its pages, and `month_cost_usd` does not change

#### Scenario: An item deleted during its search gets nothing
- **GIVEN** a web search that has left
- **WHEN** the item is deleted, then the answer comes
- **THEN** nothing of the answer is kept, and its cost counts in `month_cost_usd`

#### Scenario: The purge of an item that was searched succeeds
- **GIVEN** an item that was searched, deleted 31 days ago
- **WHEN** the deleted items are purged
- **THEN** its tombstone is gone, and `month_cost_usd` still counts its web searches of the month

### Requirement: Each user has their own searches
The bounds, the cap and the budget of the web searches SHALL count per user, and what a user's search finds SHALL be written on that user's item only (RG-90, RG-143).

#### Scenario: Another user's searches do not count
- **GIVEN** another user who made 10 web searches in the last 24 hours, for 3 $ this month
- **WHEN** the analyses are followed with an item of the user to search
- **THEN** its web search is made

### Requirement: The web searches keep content out of the logs
A follow-up that searched, or that a guard stopped, SHALL write one log line per user with its counts, its cost, its duration and the classes of what ended it. No log line SHALL hold a title, a question, the words of a search, a sentence, an address nor the name of a site (ADR-0027, RG-143).

#### Scenario: A follow-up logs figures only
- **GIVEN** three web searches: one that gives a supplement, one that gives nothing, one whose sentences are all left out
- **WHEN** the analyses are followed
- **THEN** one line holds 3 web searches, 1 supplement, 1 empty, 1 left out and the cost, and no line holds a word of the titles, the questions, the searches, the sentences nor the sites

### Requirement: What the note left out or adds never leaves for a web search
A web search SHALL hold neither the `note_left_out` nor the `note_added` of its item (RG-12, RG-92, RG-143, RG-155).

#### Scenario: The two texts of the note do not leave for the web
- **GIVEN** a link with a question, whose `note_left_out` and `note_added` each hold a word that nothing else of the item holds
- **WHEN** the analyses are followed
- **THEN** the AI service received its web search, and no byte of it holds either word
