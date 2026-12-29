# note-requests Specification

## Purpose
What the capture note of an item asks beyond its fiche, a search on the web or a comparison with the user's other fiches (RG-158), for a link that was read, an image, or a post of Reddit with its shared preview (RG-154): when a request is kept, what may leave the NAS for it and what never does, the order, the month's cap and the budget it is served under, the answer kept apart from the fiche with its date and its pages, « Retirer », and what becomes of a request when the note changes or the item becomes private. What the note leaves out and adds is `item-analysis`; how the app shows it all is `item-fiche`.

Terms used below: **a request** is what the note asks to search or to compare, one of each kind at most for an item; it is **waiting** until its answer is written; **the passage** is the only part of the note that asks. Every name, text and address is invented, and the AI service is a fake at its client.

## Requirements

### Requirement: A request is kept only when the note itself asks
After an analysis, the backend SHALL keep a request only when the AI gave one and when, without AI, it finds an asking passage in the capture note of the item. A known form asks, and everything else SHALL ask nothing. A word asks at the head of its clause or after a polite lead (« peux-tu », « merci de »), and never under a negation:
- « cherche » SHALL ask whatever follows, but for « avec », « pour » or « chez », right after it or after words that say nothing of what to find (« ça », « ce soir »);
- another verb (« trouve », « vérifie », « regarde », « ajoute », « complète », « recherche », « renseigne-toi ») SHALL ask only when the next word opens a complement: « le prix », « s'il existe », « mieux », « ça moins cher »; « combien » SHALL ask too, unless its clause holds an unknown name, and « y a mieux »;
- when nothing in the note asks to search, a sentence that ends with a question mark SHALL ask by its last clause that has the form of a question about a thing (« ça sert à quoi ? »), from the start of this clause, unless it holds an unknown name or starts with « pourquoi pas »;
- a comparison (« compare », « différence », « par rapport ») SHALL always count, for the kind `compare` alone, unless it names the web and no unknown name.

An unknown name is a word with a capital, not the first of its sentence, that neither the content nor the title of the item holds. A passage SHALL end with its sentence, at a semicolon, a parenthesis or a dash, or at the next request. A passage for the web SHALL also end before any clause but its first that holds an unknown name, before « car » and « parce », before a comma followed by « c'est », « pour », « avec », « chez » or the user himself (« je », « on », « ma »), before a « c'est » that an unknown name follows, and before « pour », « avec » or « chez » when an unknown name follows, or a word that means the user (« ma », « nous »).

A sentence that the content or the title of the item also holds SHALL NOT ask. A request to compare SHALL take the passages that name a comparison, or the others when there is none; a request to search SHALL take those for the web only. A capture note changed since the request to the AI SHALL give no request. At most one request of each kind SHALL be kept (RG-01, RG-155, RG-158).

#### Scenario: A note that asks gives its requests
- **GIVEN** a link on Fictor with the capture note « Cherche s'il y a mieux en 2026. Compare avec Parlotte. »
- **WHEN** a valid response asks to search « Quelles alternatives à Fictor existent en 2026 ? » and to compare with « Parlotte »
- **THEN** the item answers two waiting requests, `web` with this question, then `compare` with « Parlotte »

#### Scenario: A question asks without any other word
- **GIVEN** a link with the capture note « Ça sert à quoi ? »
- **WHEN** a valid response asks to search a question
- **THEN** the item answers this request

#### Scenario: A known form asks
- **GIVEN** links whose capture notes are in turn « Cherche prix », « trouve ça moins cher », « regarde aussi le prix », « Peux-tu me trouver le prix ? », « Pour Nino, combien ça coûte ? » and « Pour Maud, ça existe en rouge ? »
- **WHEN** a valid response asks to search a question
- **THEN** each item answers this request

#### Scenario: A page that asks gets nothing
- **GIVEN** a link whose content says « cherche le prix de zanzibar », in turn without capture note and with the note « pour le projet X »
- **WHEN** a valid response asks to search and to compare
- **THEN** the item is `analyzed` with no request, and the AI service receives neither a search nor a comparison for it

#### Scenario: A sentence of the page copied in the note asks nothing
- **GIVEN** a link whose title is « Trouve le meilleur NAS », shared with this title as its capture note
- **WHEN** a valid response asks to search
- **THEN** the item answers no request

#### Scenario: A note that says not to search asks nothing
- **GIVEN** a link with the capture note « ne cherche pas le prix »
- **WHEN** a valid response asks to search
- **THEN** the item answers no request

#### Scenario: A note that only tells asks nothing
- **GIVEN** links whose capture notes are in turn « Je trouve que Tom est malade », « À regarder avec Jeanne ce week-end », « Il faut trouver un moment avec Jeanne », « Trouve ça trop cher pour Maud », « Recherche d'emploi chez Parlotte », « Idée cadeau pour Maman ? », « Maud va mieux », « pas besoin de chercher le prix », « regarde ça ce soir avec Jeanne », « Pourquoi pas samedi avec Jeanne ? » and « trouve trop bien, idée pour Maud »
- **WHEN** a valid response asks to search
- **THEN** none of the items answers a request

#### Scenario: The text of a note item asks nothing
- **GIVEN** a note item whose text says « chercher un plombier »
- **WHEN** a valid response asks to search
- **THEN** the item answers no request

#### Scenario: A note changed while a batch is away asks nothing
- **GIVEN** a link sent in a batch with the note « cherche le prix pour Nino », then its note replaced by « cherche le prix »
- **WHEN** the batch is applied with a response that asks to search
- **THEN** the item answers no request, and the question is in no table

### Requirement: Only the words of the asking passage may leave for the web
A requested search SHALL hold the question, the title of the item, the plain text of its fiche and the date of the day, as a web search does, and nothing else. A question SHALL NOT leave when it holds an uncommon word or a number that only the rest of the note holds, a number that neither the passage nor the content holds (for an image, or a post of Reddit with its shared preview, what the AI read of it), when it is over 200 characters or on several lines, or when it holds a web or an e-mail address; the request SHALL then say that it was not sent. The title and each line of the fiche that hold a word or a number of the rest of the note only SHALL be left out of what leaves. A capture note changed after the request was built SHALL stop it (RG-12, RG-92, RG-158).

#### Scenario: The rest of the note stays home
- **GIVEN** a link with the capture note « Pour l'anniversaire de Nino, cherche s'il y a mieux en 2026 », whose fiche has one line that holds « Nino »
- **WHEN** its analysis asks « Quelles alternatives à Fictor existent en 2026 ? » and the analyses are followed
- **THEN** the AI service received a requested search that holds this question, and no byte of it holds « Nino » nor « anniversaire »

#### Scenario: A question that repeats the rest of the note is not sent
- **GIVEN** the same link
- **WHEN** its analysis asks « Quel cadeau pour Nino en 2026 ? » and the analyses are followed
- **THEN** the AI service receives no search, and the item answers a request `not_sent`

#### Scenario: The name of the fiche to compare does not leave for the web
- **GIVEN** a link with the capture note « Compare avec Parlotte. Cherche le prix. »
- **WHEN** its analysis asks to search « Quel est le prix de Fictor face à Parlotte ? »
- **THEN** the request to search is `not_sent`, and the AI service receives no search

#### Scenario: A note that only compares sends nothing to the web
- **GIVEN** a link with the capture note « Compare avec Parlotte »
- **WHEN** its analysis asks to search « Quel est le prix de Parlotte ? » and the analyses are followed
- **THEN** the item answers no request to search, and the AI service receives no search

#### Scenario: What follows the request in its sentence stays home
- **GIVEN** links whose capture notes are in turn « Cherche le prix ; Tom est malade », « Cherche le prix, c'est pour l'anniv de Tom », « Cherche le prix pour Tom » and « Cherche le prix et envoie-le à Tom »
- **WHEN** its analysis asks « Quel est le prix de Fictor pour Tom ? » and the analyses are followed
- **THEN** each request is `not_sent`, and the AI service receives no search

#### Scenario: A question out of its form is not sent
- **WHEN** an analysis asks in turn a question of 201 characters, one that holds `https://fictor.example`, and one that gives a year that neither the note nor the content holds
- **THEN** each request is `not_sent`, and the AI service receives no search

#### Scenario: Nothing else of the item leaves for a requested search
- **GIVEN** a link that asks for a search, whose annotations, address, category, tags, content, `note_left_out` and `note_added` each hold a word of their own, and another item it is compared with
- **WHEN** the analyses are followed
- **THEN** no byte of the requested search holds any of these words, nor a word of the other item

#### Scenario: A note changed at the last moment stops the requested search
- **GIVEN** a link that asks for a search, whose note changes after its request was built
- **WHEN** the search is about to leave
- **THEN** the AI service receives nothing

#### Scenario: The search of a post of Reddit holds what its preview says
- **GIVEN** a post of Reddit with its shared preview, whose capture note is « Cherche le prix, c'est pour Nino »
- **WHEN** its analysis, whose fiche names « Fictor 4200 » and has a line that holds « Nino », asks « Quel est le prix du Fictor 4200 ? », and the analyses are followed
- **THEN** the AI service received this question, and no byte of the search holds « Nino »

### Requirement: The requests are answered by the follow-up, before what Hippo looks for by itself
The regular follow-up of the analyses SHALL answer the waiting requests, the comparisons at the start of the step that compares fiches and the searches at the start of the step that searches the web, within the time each step already has. A requested comparison SHALL start within that time or wait, and once started SHALL go on to its last pair, unless the service stops or fails or the money runs out: no answer paid is lost to the clock. The requests SHALL be answered for a link whose content was read, for an image, and for a post of Reddit that holds its shared preview (RG-154). Any other link whose content could not be read SHALL say that its requests were not sent, a post of Reddit without its preview included. A request that got no answer after two calls SHALL say the same. An outage SHALL leave the others waiting (RG-27, RG-125, RG-158).

#### Scenario: The requests of a link and of an image are answered
- **GIVEN** a link and an image, each with a capture note that asks for a search
- **WHEN** both are analysed and the analyses are followed
- **THEN** each answers its request with sentences, their pages and the date

#### Scenario: A link that could not be read is not searched
- **GIVEN** a link without any text of its source, whose capture note asks for a search and a comparison
- **WHEN** it is analysed and the analyses are followed
- **THEN** both requests are `not_sent`, and the AI service received nothing for them

#### Scenario: A request goes before the question of another item
- **GIVEN** an item with a question of its content, then an older one whose note asks for a search, and time for one search only
- **WHEN** the analyses are followed
- **THEN** the AI service received the requested search

#### Scenario: A comparison that has started is finished
- **GIVEN** a link that asks to be compared with three fiches, a second link that asks the same, and a step whose time ends during the first call
- **WHEN** the analyses are followed
- **THEN** the first request is `answered` with its three fiches, and the second is still `waiting`

#### Scenario: Two lost answers end a request
- **GIVEN** a link that asks for a search, and an AI service that does not answer
- **WHEN** the analyses are followed three times, 6 hours apart
- **THEN** the AI service received two requested searches, and the request is `not_sent`

#### Scenario: An outage leaves a request waiting
- **GIVEN** two links that each ask for a search, and an AI service that says the web cannot be searched
- **WHEN** the analyses are followed
- **THEN** both requests are still `waiting`, and are answered by a follow-up 6 hours later

#### Scenario: A post of Reddit is asked about once its shared preview is read
- **GIVEN** two posts of Reddit whose capture notes ask for a search and a comparison, one with its shared preview and one without
- **WHEN** a batch that holds both is applied with responses that ask for them
- **THEN** the requests of the first are `waiting`, and those of the second are `not_sent`

#### Scenario: A post of Reddit made private asks nothing, its preview included
- **GIVEN** a post of Reddit with its shared preview, whose requests of a search and of a comparison are `waiting`
- **WHEN** it is made private, and the analyses are followed
- **THEN** the AI service receives nothing (RG-12)

#### Scenario: A text in a shared preview asks nothing
- **GIVEN** a post of Reddit with its shared preview, whose capture note asks for nothing
- **WHEN** its analysis asks for a search and a comparison
- **THEN** the item answers no request

### Requirement: The limits of the requests are those of the money
The requested searches SHALL NOT count among the 10 web searches of a day, nor the requested comparisons among the 40 comparisons of a day or the three of an analysis. Each SHALL record its highest cost in the write that lets it leave, then its real one, which SHALL raise the cost of the item that asks. A requested search SHALL be refused when the web searches of the month, requested ones included, could pass 3 US dollars, or when the spend of the month could come within 1 US dollar of the budget; a requested comparison when it could bring the spend to the budget. The request SHALL then be `postponed`, and be answered the next month (RG-80, RG-81, RG-105, RG-158).

#### Scenario: Ten searches of the day do not stop a request
- **GIVEN** 10 web searches in the last 24 hours, and a link whose note asks for a search
- **WHEN** the analyses are followed
- **THEN** the request is answered

#### Scenario: A request does not use the searches of the day
- **GIVEN** 9 web searches and one requested search in the last 24 hours, and a link with a question of its content
- **WHEN** the analyses are followed
- **THEN** its web search is made

#### Scenario: The cap of the web postpones a request
- **GIVEN** web searches of the month that cost 2.99 $, and a link whose note asks for a search and a comparison
- **WHEN** the analyses are followed in January, then on 1 February in Paris time
- **THEN** the comparison is answered and the search is `postponed` in January, and the search is answered in February

#### Scenario: The budget postpones a requested comparison
- **GIVEN** a spend of the month that a comparison could bring to the budget
- **WHEN** the analyses are followed with a request to compare
- **THEN** the AI service receives nothing, and the request is `postponed`

#### Scenario: A request raises the cost of its item only
- **GIVEN** a link compared at its request with another item
- **WHEN** the comparison costs 0.001 $
- **THEN** `month_cost_usd` and the cost of the link rise by it, and the cost of the other item does not change

### Requirement: A requested search keeps only what cites its page
The sentences of the answer SHALL be checked as those of a web supplement: at most six, each with one to three pages taken from its citations, no figure, version, price nor name that its page, the question, the title or the fiche does not hold. A sentence on another product than the one of the fiche SHALL be kept when it passes these checks. Without any sentence the request SHALL say that nothing sure was found (RG-37, RG-143, RG-158).

#### Scenario: A sentence on another product is kept
- **GIVEN** a request « Quelles alternatives à Fictor existent en 2026 ? », and an answer that says « Trivio est gratuit depuis mai 2026. » and cites a page that says so
- **WHEN** the analyses are followed
- **THEN** the request is `answered` with this sentence and its page

#### Scenario: A requested sentence that its page does not prove is left out
- **GIVEN** an answer whose only sentence gives a price that its page does not hold
- **WHEN** the analyses are followed
- **THEN** the request is `nothing`, and no price is kept

### Requirement: The fiches to compare are found without AI
A requested comparison SHALL look among the user's other public items that have a fiche for each name of the request, in this order: the same subject by its normalised name, the name word for word in the title or the tags, then all its words in the title, the tags and the fiche; the item captured last first. What the web says of an item SHALL NOT find it, since no comparison reads it. Each name SHALL get one fiche before any gets a second, three in all. Without any, the request SHALL say that no public fiche speaks of it, and nothing SHALL be sent (RG-54, RG-90, RG-158).

#### Scenario: A fiche is found by its subject, its title or its text
- **GIVEN** three public items that speak of « Parlotte », one in its subjects, one in its title, one in the text of its fiche only
- **WHEN** a request to compare with « parlotte » is answered
- **THEN** the answer holds the three, in this order

#### Scenario: What the web says of an item does not find it
- **GIVEN** two public items whose web supplement speaks of « Parlotte », of which one says it in its fiche too
- **WHEN** a request to compare with « Parlotte » is answered
- **THEN** the answer holds that one only

#### Scenario: Each name gets its fiche
- **GIVEN** three public items on « Parlotte » and one on « Trivio »
- **WHEN** a request to compare with « Parlotte, Trivio » is answered
- **THEN** the answer holds « Trivio » and two on « Parlotte »

#### Scenario: Without any fiche nothing is sent
- **GIVEN** a private item on « Parlotte », and another user's public one
- **WHEN** a request to compare with « Parlotte » is followed
- **THEN** the request is `no_fiche`, and the AI service received nothing for it

#### Scenario: A pair whose link was removed is compared on request
- **GIVEN** two items whose link the user removed
- **WHEN** the note of one asks to compare with the other
- **THEN** the request is `answered`, and the items are still not linked

### Requirement: A requested comparison holds two fiches and nothing else
A requested comparison SHALL hold the titles and the plain texts of the two fiches, without any address, and nothing else: no word of the note, no annotation, category, tag, content nor date, and no tool but the one of its answer. Neither text SHALL be cut: a pair of which one fiche is over 16 000 characters, its title included, SHALL NOT be compared (RG-12, RG-92, RG-158).

#### Scenario: The note and the rest of the two items do not leave
- **GIVEN** two items whose notes, annotations, addresses, categories and tags each hold a word of their own
- **WHEN** one asks to be compared with the other
- **THEN** no byte of the requested comparison holds any of these words

#### Scenario: A fiche too long is not compared
- **GIVEN** a request whose only candidate has a fiche of 16 001 characters
- **WHEN** the analyses are followed
- **THEN** the AI service received nothing, and the request is `nothing`

### Requirement: A comparison is a table checked side by side
For each fiche compared the answer SHALL keep one to five rows, in the order of the AI: an aspect, what the fiche of the item says of it, and what the other says, each on one line, the aspect of 40 characters at most, without a figure and once only, the others of 150. A side SHALL be empty when its fiche says nothing of it. A row SHALL be left out when both sides are empty, when a part is out of its form, or when a side is not from its own fiche: it holds a figure or a version that this fiche does not hold, has less than half of its telling words there, holds a telling word that this fiche does not say and the other does, or denies when this fiche denies nothing and the other does. A pair that the AI does not find comparable, or without any row that has both sides, SHALL be left out, and a request without any pair SHALL say that nothing sure was found (RG-37, RG-158).

#### Scenario: The rows of a comparison are kept
- **GIVEN** a fiche on Fictor that gives its price, 12 € a month, and its size, and one on Parlotte that gives its size only
- **WHEN** the AI service answers the row « Taille » with both sides, then « Prix », « 12 € par mois » and an empty side
- **THEN** the answer holds both rows in this order, the second with its `other` empty

#### Scenario: A figure given to the wrong fiche drops its row
- **GIVEN** a fiche that says 12 € and another that says 8 €
- **WHEN** the AI service answers a row that gives 8 € to the first and 12 € to the second, and a right one
- **THEN** the answer holds the right row only

#### Scenario: Words given to the wrong fiche drop their row
- **GIVEN** two fiches, of which the second alone says « licence libre »
- **WHEN** the AI service answers a row that gives « licence libre » to the first, and a right one
- **THEN** the answer holds the right row only

#### Scenario: A value worded alike on both sides drops its row when it is swapped
- **GIVEN** a fiche that says « Hébergement en Suisse » and « licence propriétaire », and another that says « Hébergement en Irlande » and « licence libre »
- **WHEN** the AI service answers a row that gives the value of each to the other, and a right one
- **THEN** the answer holds the right row only

#### Scenario: A denial given to a fiche that denies nothing drops its row
- **GIVEN** a fiche that says « ne chiffre pas les notes », and another that says « chiffre les notes » and denies nothing
- **WHEN** the AI service answers a row that gives « ne chiffre pas les notes » to the second, and a right one
- **THEN** the answer holds the right row only

#### Scenario: Two fiches with nothing to compare
- **WHEN** the AI service answers, for the only fiche found, in turn that it is not comparable, no row, and rows that each have one side
- **THEN** the request is `nothing`

### Requirement: No request of a private item leaves, nor any private fiche
A private or deleted item SHALL have none of its requests sent, and SHALL never be compared with another. Each item SHALL be read again in the write that lets a call leave, then in the write that keeps its answer: one made private, deleted or analysed again meanwhile SHALL get or give nothing. Making an item private SHALL cancel its waiting requests and keep its answers; made public again, it SHALL ask nothing before its next analysis (RG-12, RG-14, RG-90, RG-158).

#### Scenario: A private item asks nothing
- **GIVEN** a private link whose capture note asks for a search and a comparison
- **WHEN** the nightly pass runs, the analyses are followed, then the user asks to analyse it now
- **THEN** the AI service received nothing for it

#### Scenario: An item made private at the last moment asks nothing
- **GIVEN** a link that asks for a search and a comparison, made private once its requests to the AI are built
- **WHEN** they are about to leave
- **THEN** the AI service received nothing

#### Scenario: A private fiche is never compared
- **GIVEN** a link that asks to be compared with « Parlotte », and the only item on « Parlotte » made private, in turn before the follow-up and once the request to the AI is built
- **WHEN** the analyses are followed
- **THEN** no byte the AI service received holds a word of this item

#### Scenario: An item made private while the AI service answers gets nothing
- **GIVEN** a requested search and a requested comparison under way
- **WHEN** the item that asks, in turn the other one, is made private before the answer
- **THEN** no answer drawn from it is kept, and the cost is counted

#### Scenario: Making an item private cancels what waits and keeps what was answered
- **GIVEN** a link with an answered search and a waiting comparison
- **WHEN** the user makes it private, then public again, and the analyses are followed
- **THEN** it keeps its answer, has no request to compare, and the AI service received nothing

### Requirement: What a fiche gave to a comparison leaves with it
Making an item private, or deleting it, SHALL remove in the same write what every comparison holds of it. A request left without any fiche compared SHALL say that no public fiche speaks of it, or disappear when the note no longer asks. Making the item public again SHALL bring nothing back by itself (RG-12, RG-79, RG-158).

#### Scenario: A compared fiche made private leaves the comparison
- **GIVEN** a link compared at its request with « Parlotte » and « Trivio »
- **WHEN** the user makes the item on « Parlotte » private, by hand, then on another such pair by sharing its link again as private
- **THEN** the answer holds « Trivio » only, the database holds no row drawn from the other, and the next sync brings the link

#### Scenario: The only fiche compared is deleted
- **GIVEN** a link compared at its request with one item
- **WHEN** the user deletes this item
- **THEN** the request is `no_fiche`, and the purge of the deleted item succeeds 30 days later

### Requirement: A new analysis asks again only what changed or got nothing
When a new analysis gives a request whose asking passage is the one already answered, a search answered less than 30 days ago SHALL stay without a new call. In any other case the request SHALL wait again, and its former answer SHALL stay until a new one replaces it: an answer that gives nothing SHALL leave it. An analysis that gives no request SHALL leave the answers there are (RG-62, RG-63, RG-158).

#### Scenario: The same search is not paid twice in a month
- **GIVEN** a link whose requested search was answered 3 days ago
- **WHEN** it is analysed again with the same note and the analyses are followed
- **THEN** the AI service received no search, and the answer and its date are unchanged

#### Scenario: A search is asked again after 30 days, a comparison at each analysis
- **GIVEN** a link whose search and comparison were answered 31 days ago
- **WHEN** it is analysed again with the same note and the analyses are followed
- **THEN** both have a new answer and its date

#### Scenario: Another passage replaces the answer
- **GIVEN** a link answered for « cherche le prix », whose note now says « cherche la licence »
- **WHEN** it is analysed again and the analyses are followed
- **THEN** the former answer was there while the new one waited, and the new one replaced it

#### Scenario: An answer stays when nothing new is found
- **GIVEN** the same link, and an AI service that finds nothing
- **WHEN** the analyses are followed
- **THEN** the request is `nothing` for the new question, and the former answer is still there with its own question and date

#### Scenario: An answer stays when the note no longer asks
- **GIVEN** a link with an answered search
- **WHEN** its note is changed to « à lire ce soir », then it is analysed again
- **THEN** the item still has the answer, its question and its date

### Requirement: A request without answer leaves with its passage
Changing the capture note SHALL remove, in the same write, each request without answer whose asking passage is no longer, word for word, a passage of the new note; a call already under way SHALL write nothing. A note that still asks it in the same words, among others or not, SHALL leave it, as SHALL a note that sharing the link again made longer. No change of the note SHALL make a request by itself (RG-04, RG-26, RG-63, RG-158).

#### Scenario: A waiting request erased from the note is cancelled
- **GIVEN** a link analysed with « sans le bootcamp. Cherche le prix. », whose search waits
- **WHEN** the user changes the note to « sans le bootcamp. » and the analyses are followed
- **THEN** the item has no request, and the AI service received no search

#### Scenario: A waiting request whose words change is cancelled
- **GIVEN** the same link
- **WHEN** the user changes the note to « sans le bootcamp. Cherche le prix en dollars. »
- **THEN** the item has no request before its next analysis

#### Scenario: A request erased during its search gets nothing
- **GIVEN** the same link, its search under way
- **WHEN** the note is changed before the answer
- **THEN** the item has no request nor answer, and the cost is counted

#### Scenario: Sharing again leaves what waits
- **GIVEN** the same link
- **WHEN** the user shares it again with the note « et compare avec Parlotte », and the analyses are followed
- **THEN** its search is answered, and it has no request to compare before its next analysis

### Requirement: The user removes an answer
`DELETE /api/items/{item_id}/requests/{kind}` SHALL remove the answer of this kind whose date is the instant given in `answered_at`, and answer `204`. An answer of another date SHALL stay, and answer `404`; a missing or malformed date SHALL answer `400`. While the note asks with the same passage, no analysis SHALL ask it again, and a request that waits for the same passage SHALL be cancelled; a request that waits for another passage SHALL stay. Sent again, a removal SHALL change nothing, and SHALL answer `204` while the note asks with the same passage; when the note no longer asked, or when a request waits for another passage, nothing is left of the answer and it SHALL answer `404`. An item unknown, deleted or another user's, a malformed identifier, an unknown kind, and an item without answer of this kind SHALL answer `404` with type `about:blank` and change nothing (RG-44, RG-90, RG-158).

#### Scenario: A removed answer leaves the item
- **GIVEN** a link with an answered search and an answered comparison
- **WHEN** the user removes the answer of kind `web`, twice
- **THEN** both answers are `204`, the item has its comparison only, and the next sync brings it

#### Scenario: Removing an answer leaves a later one
- **GIVEN** an answered search that the user saw, answered again since
- **WHEN** the user removes the one they saw, by its date
- **THEN** the answer is `404`, the later answer stays, and the next sync brings nothing new

#### Scenario: A second removal finds nothing once the note no longer asks
- **GIVEN** an answered search whose words left the note, and one beside which a request waits for other words
- **WHEN** the user removes each answer twice
- **THEN** the first answer is `204` and the second `404`, the first item has no request, and the other still has the one that waits

#### Scenario: An answer removed while its item is private stays removed
- **GIVEN** an answered search asked again for the same passage, whose item is made private before the new answer
- **WHEN** the user removes the answer, then makes the item public
- **THEN** the item has no request to search, and no analysis asks it again while the note keeps this passage

#### Scenario: A removed answer does not come back with the same words
- **GIVEN** a link whose requested search was removed, its note unchanged
- **WHEN** it is analysed again and the analyses are followed
- **THEN** the AI service received no search, and the item has no request to search

#### Scenario: A removed answer comes back when the note asks otherwise
- **GIVEN** the same link, whose note is changed from « cherche le prix » to « cherche le prix en dollars »
- **WHEN** it is analysed again and the analyses are followed
- **THEN** its request is answered

#### Scenario: An answer removed during its new search stays removed
- **GIVEN** an answered search asked again for the same passage, under way
- **WHEN** the user removes the answer before the new one comes
- **THEN** the item has no request to search once it came

#### Scenario: Removing what is not there answers 404
- **WHEN** the user removes the answer of an item without request, of one whose request waits, of an unknown kind, and of another user's item
- **THEN** each answer is `404`, and nothing changes

### Requirement: The requests rewrite nothing of their item
Keeping, answering or removing a request SHALL change neither the fiche, the title, the analysis date, the read status, the reading position, the classification, the corrections, the web supplement nor the links of any item, and SHALL bring none to the review nor to « À lire » (RG-37, RG-62, RG-70, RG-75, RG-76, RG-158).

#### Scenario: An answer leaves the fiche, its supplement and its links
- **GIVEN** a read item with a supplement and a link to another fiche, and a note that asks for a search and a comparison
- **WHEN** both are answered
- **THEN** the item has both answers, and its fiche, read status, reading position, supplement and links are unchanged

#### Scenario: A removed supplement does not stop a request
- **GIVEN** a link whose web supplement the user removed
- **WHEN** it is analysed again with a note that asks for a search, and the analyses are followed
- **THEN** its request is answered, and it still has no supplement

### Requirement: The requests keep content out of the logs
A follow-up that answered, postponed or stopped at least one request SHALL say it in the log line of its step, in counts, cost and classes. No log line SHALL hold a word of the note, a question, a name to compare, a sentence, a row, a title, an address nor the name of a site (ADR-0027, RG-158).

#### Scenario: The requests are logged in figures only
- **GIVEN** a request to search and one to compare whose words, answers and items hold `zanzibar`
- **WHEN** the analyses are followed, one request being refused by its check
- **THEN** the log lines give the counts and the cost, and none holds `zanzibar`

### Requirement: The words of the user name no fiche to compare
What the user wrote in the passages of a fiche SHALL NOT make it answer a requested comparison, since no comparison reads it; what the user changed or removed SHALL NOT prevent it either (RG-92, RG-158, RG-164).

#### Scenario: An annotation does not name a fiche
- **GIVEN** two public fiches annotated with « Parlotte », of which one says it in the text of Hippo too
- **WHEN** a request to compare with « Parlotte » is answered
- **THEN** the answer holds the second only
