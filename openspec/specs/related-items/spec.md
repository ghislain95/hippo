# related-items Specification

## Purpose
Links a fiche to those that already speak of the same subject, by one sentence that says what the newer one brings, without rewriting either of them; keeps private items out of it, and lets the user remove a link for good. A comparison that a capture note asks for is told in `note-requests`.

## Requirements

### Requirement: An analysed item is compared with the fiches that share its subject
After each analysis that gave an item at least one subject, the service SHALL look among the user's other public items that have a fiche for those that share a subject with it: the same subject by its normalised name, or that subject word for word in their title or their tags. It SHALL ask the AI service about these pairs only; an item without subject is never compared by itself, a pair whose newer item has an insufficient content is not compared, and without a candidate nothing is sent (RG-37, RG-54, RG-90, RG-144).

#### Scenario: Two items with the same subject are linked
- **GIVEN** an analysed item « Orane 9 arrive » with the subject « Orane », and an AI service that finds the same subject and something new
- **WHEN** a second item with the subject « orane » is analysed, then the analyses are followed
- **THEN** the AI service received one comparison, of these two fiches, and each of the two items answers a link to the other

#### Scenario: An item of before the subjects is found by its tags
- **GIVEN** an analysed item without any subject, with the tag `orane-build`
- **WHEN** an item with the subject « Orane Build » is analysed, then the analyses are followed
- **THEN** the two items are compared

#### Scenario: An item of before the subjects is found by its title
- **GIVEN** an analysed item without any subject, titled « Installer Orane Build sur un NAS »
- **WHEN** an item with the subject « Orane Build » is analysed, then the analyses are followed
- **THEN** the two items are compared

#### Scenario: A subject found only in the text of a fiche links nothing
- **GIVEN** an analysed item whose fiche mentions « Orane Build » in a paragraph, but neither its title, its tags nor its subjects
- **WHEN** an item with the subject « Orane Build » is analysed, then the analyses are followed
- **THEN** the AI service receives no comparison

#### Scenario: An item without a candidate costs nothing
- **GIVEN** an item whose subject no other item carries
- **WHEN** it is analysed, then the analyses are followed
- **THEN** the AI service receives no comparison and the cost of the item is the one of its analysis

#### Scenario: An item without subject is not compared
- **GIVEN** an analysed item titled « Orane 9 arrive »
- **WHEN** another item with the same title is analysed without any subject, then the analyses are followed
- **THEN** the AI service receives no comparison

#### Scenario: A newer item with a poor content is not compared
- **GIVEN** two items with the same subject, the AI having said that the content of the newer one was insufficient
- **WHEN** the analyses are followed
- **THEN** the AI service receives no comparison

#### Scenario: An older item with a poor content can be completed
- **GIVEN** two items with the same subject, the AI having said that the content of the older one was insufficient
- **WHEN** the newer one is analysed, then the analyses are followed
- **THEN** the two items are compared

### Requirement: A subject too broad does not link by itself
A subject whose normalised name is the one of a live category of the user SHALL be ignored. A subject carried by more than 10 other public items of the user that have a fiche SHALL lead to a comparison only between two items that share a second subject. A subject of fewer than 4 letters and digits, other signs left out, SHALL be matched with the subjects of other items only, never by its title nor its tags (RG-54, RG-144).

#### Scenario: The name of a category links nothing
- **GIVEN** a category « Jardin » and two items with the subject « jardin »
- **WHEN** the second one is analysed, then the analyses are followed
- **THEN** the AI service receives no comparison

#### Scenario: A subject carried by many items is not enough
- **GIVEN** 11 analysed items with the subject « Orane »
- **WHEN** another item whose only subject is « Orane » is analysed, then the analyses are followed
- **THEN** the AI service receives no comparison

#### Scenario: A second shared subject makes a common one count
- **GIVEN** 11 analysed items with the subject « Orane », one of which also has the subject « Migration de Tyl »
- **WHEN** an item with these two subjects is analysed, then the analyses are followed
- **THEN** the AI service receives one comparison, with the item that has both

#### Scenario: A short subject is not looked for in the titles
- **GIVEN** an analysed item titled « Go, on y va », without subject
- **WHEN** an item with the subject « Go » is analysed, then the analyses are followed
- **THEN** the AI service receives no comparison

### Requirement: Three pairs at most are compared for an analysis, the closest first
The service SHALL compare an analysed item with three others at most, in this order: those that share the most subjects, then those whose shared subject is carried by the fewest items, then the most recently captured. A pair already linked, or whose link the user removed, SHALL NOT take a place (RG-144).

#### Scenario: Four candidates give three comparisons
- **GIVEN** four analysed items with the subject « Orane », captured on four days
- **WHEN** a fifth one with the same subject is analysed, then the analyses are followed twice
- **THEN** the AI service received three comparisons, with the three most recently captured

#### Scenario: The closest item comes first
- **GIVEN** an old item that shares two subjects with the item analysed, and three recent ones that share one
- **WHEN** the analyses are followed
- **THEN** the first comparison is with the old item

### Requirement: A link is one sentence that says what the newer item brings
A link SHALL hold one sentence that says what the item captured last contains and the other does not, whichever of the two was analysed last. When the AI service answers that the two fiches do not speak of the same thing, or that the newer one brings nothing more, there SHALL be no link, and the pair SHALL NOT be asked again before one of its items is analysed again (RG-70, RG-144).

#### Scenario: The sentence says what the newer item brings
- **GIVEN** an item captured in March and an item captured in December, with the same subject
- **WHEN** the item of December is analysed, then the analyses are followed
- **THEN** the comparison gives the item of March as the older one and that of December as the newer one, and both items answer the sentence that was written, the older as completed by the newer, the newer as completing the older

#### Scenario: Analysing the older item again keeps the direction
- **GIVEN** the same two items, not linked yet
- **WHEN** the item of March is analysed again, then the analyses are followed
- **THEN** the comparison still gives the item of March as the older one

#### Scenario: Two fiches on different things are not linked
- **GIVEN** two items with the same subject, and an AI service that answers that they do not speak of the same thing
- **WHEN** the analyses are followed twice
- **THEN** neither item has a link, and the AI service received one comparison

#### Scenario: A newer fiche that brings nothing more is not linked
- **GIVEN** two items with the same subject, and an AI service that answers the same thing with an empty sentence
- **WHEN** the analyses are followed twice
- **THEN** neither item has a link, and the AI service received one comparison

### Requirement: The sentence of a link is checked before it is kept
Before its sentence, the AI service SHALL give the facts of the newer fiche that it compared, each with whether the older one says the same, something different or nothing. Without a fact that is different or absent there SHALL be no link, whatever the sentence says; a fact said different SHALL count as said the same when it holds a figure and all its figures are, beside others, in what the answer copied from the older fiche. These facts SHALL be neither kept nor logged. A sentence SHALL be kept only when it is one line of 200 characters at most, without tabulation, separator of lines, formatting nor any address, and when each number, version and option of a command it cites is in the title or the text of the newer fiche. A command in plain words, another month beside the same day and another currency beside the same amount are not seen by this check: the prompt forbids them, and its trial reads for them. Otherwise, as for an answer that cannot be read, there SHALL be no link: the sentence is never corrected nor asked again (RG-37, RG-144).

#### Scenario: A sentence without a new fact behind it drops the link
- **GIVEN** an AI service that answers the same thing with a sentence, and that the older fiche already says every fact it compared
- **WHEN** the analyses are followed
- **THEN** neither item has a link

#### Scenario: A value the older fiche gives too is no new fact
- **GIVEN** an AI service whose only fact is « Android 10 au minimum », said different from « Il faut Android 12. La version 3.1 se contentait d'Android 10. »
- **WHEN** the analyses are followed
- **THEN** neither item has a link

#### Scenario: A figure the newer fiche does not hold drops the link
- **GIVEN** a newer fiche that says « 12 € par mois », and a sentence that says « 15 € par mois »
- **WHEN** the analyses are followed
- **THEN** neither item has a link

#### Scenario: A figure of the older fiche alone drops the link
- **GIVEN** a sentence that cites a version written in the older fiche only
- **WHEN** the analyses are followed
- **THEN** neither item has a link

#### Scenario: A sentence out of its form drops the link
- **WHEN** the AI service answers a sentence of 201 characters, a sentence with a line break, a tabulation, U+2028 or U+2029, or a sentence with an address, with or without its scheme
- **THEN** neither item has a link

#### Scenario: A sentence with formatting drops the link
- **WHEN** the AI service answers a sentence that holds `**`, a backquote, a Markdown link or a tag
- **THEN** neither item has a link

#### Scenario: An answer that cannot be read drops the link
- **WHEN** the AI service answers without the expected members, with a fact that does not say how the older fiche compares, or with an answer cut by its output cap
- **THEN** neither item has a link, the real cost counts, and the pair is not asked again

### Requirement: The comparisons follow the analyses, a few at a time
The comparisons SHALL be made by the regular follow-up of the analyses, never during an immediate analysis nor in the batch of the night, the item analysed last first. An item that waits for a new analysis SHALL wait for it; one whose new analysis failed SHALL be compared with the fiche it kept. The service SHALL start at most 40 comparisons per user in 24 hours and none after the first minute of a follow-up; what is left waits, also through a restart (RG-81, RG-144).

#### Scenario: A night is compared at the follow-up that applies it
- **GIVEN** a batch of the night with an item that shares its subject with an analysed one
- **WHEN** the batch ends and the analyses are followed
- **THEN** the two items are linked at the end of this follow-up

#### Scenario: An immediate analysis does not wait for its links
- **GIVEN** an item that shares its subject with an analysed one
- **WHEN** the user analyses it now
- **THEN** the answer comes with its fiche and no link, the AI service having received no comparison, and the link is there after the next follow-up

#### Scenario: What passes the daily bound waits for the next day
- **GIVEN** 39 comparisons made in the last 24 hours, and an item with three candidates
- **WHEN** the analyses are followed, then followed again 24 hours later
- **THEN** one comparison is made the first time, and the two others the second time

#### Scenario: A follow-up starts no comparison after its first minute
- **GIVEN** 10 items to compare, and an AI service that takes 15 seconds to answer
- **WHEN** the analyses are followed once
- **THEN** 4 comparisons were made, and the others are made by the next follow-ups

#### Scenario: A restart loses no comparison
- **GIVEN** an item analysed, whose comparison has not started
- **WHEN** the service restarts and the analyses are followed
- **THEN** its comparison is made

### Requirement: A service that does not answer is left alone
When a comparison gets no answer, or an answer that says the service is overloaded, limited or refuses the key, the credit or the model, the service SHALL stop the comparisons and start none for 6 hours; the item compared SHALL keep its fiche and wait. A request refused for a reason that may be its own SHALL be judged by the ones that follow, also in the next follow-ups: once the service accepts another one, the pair refused SHALL stay without link; after three refusals in a row, the service SHALL stop the comparisons for 6 hours, log a warning, and leave every pair refused to be compared. No more than three comparisons that may have been billed SHALL be made for one analysis of an item, lost ones included (RG-81, RG-144).

#### Scenario: The first comparison without answer stops the others
- **GIVEN** two items to compare and an AI service that does not answer
- **WHEN** the analyses are followed, then followed again one hour later
- **THEN** the AI service received one comparison, and both items are `analyzed` with their fiches

#### Scenario: The comparisons start again after the pause
- **GIVEN** a comparison that got no answer
- **WHEN** the analyses are followed 6 hours later, the AI service answering
- **THEN** the two items are linked

#### Scenario: Three refusals in a row pause the comparisons and leave their pairs to compare
- **GIVEN** four pairs to compare, and an AI service that refuses every request with the status 400
- **WHEN** the analyses are followed, then followed again 6 hours later, the AI service answering
- **THEN** the AI service received three comparisons the first time, a warning says it with the status, and all four pairs are compared the second time

#### Scenario: A request that the service refuses alone leaves its pair without link
- **GIVEN** an AI service that refuses the requests of two pairs, then answers for a third
- **WHEN** the analyses are followed twice
- **THEN** the two pairs have no link and are not asked again

#### Scenario: Three lost answers end the comparison of an item
- **GIVEN** an item with one candidate, and an AI service that does not answer
- **WHEN** the analyses are followed four times, 6 hours apart
- **THEN** the AI service received three comparisons

### Requirement: The budget is checked and the highest cost reserved before each comparison
Before each comparison the service SHALL record its highest cost, in the write that lets it leave, and SHALL refuse it when it could bring the spend of the month to the budget. The answer SHALL replace the highest cost by the real one, which SHALL raise the cost of the item compared; a comparison without answer SHALL keep its highest cost, and one the service refuses or is too overloaded to do SHALL cost nothing. The highest cost rests on an assumption, a token for 1.5 bytes of the request: an answer that costs more SHALL be logged as a warning, in figures (RG-80, RG-81, RG-105, RG-144).

#### Scenario: A comparison that could reach the budget does not leave
- **GIVEN** a month whose spend plus the highest cost of a comparison reaches the budget
- **WHEN** the analyses are followed
- **THEN** the AI service receives no comparison, and the items wait for the next month

#### Scenario: A comparison that costs more than its reserve is said, in figures
- **GIVEN** an answer whose tokens cost more than what was reserved for it
- **WHEN** the analyses are followed
- **THEN** a warning gives its tokens, the size of the request, its cost and the reserve, and nothing of the fiches

#### Scenario: A comparison counts at its real cost
- **GIVEN** prices of 0.10 and 0.50 US dollars per million tokens, and a comparison of 3 000 input and 100 output tokens
- **WHEN** the analyses are followed
- **THEN** `month_cost_usd` rises by 0.00035, the cost of the item analysed last by 350 millionths, and the cost of the other item does not change

#### Scenario: A comparison without answer keeps its highest cost
- **WHEN** a comparison gets no answer
- **THEN** its highest cost counts in `month_cost_usd`, and the cost of the item does not change

#### Scenario: A comparison the service refuses costs nothing
- **WHEN** the AI service refuses a comparison because it is overloaded
- **THEN** `month_cost_usd` does not change

### Requirement: A private item is never compared
Neither item of a comparison SHALL be private, deleted, kept as a link alone or another user's. Both SHALL be read again in the write that reserves its cost, just before it leaves, with the fiches it holds: a change of either since then means nothing leaves (RG-12, RG-14, RG-90, RG-125, RG-144).

#### Scenario: A private older item is not compared
- **GIVEN** a private item that has a fiche, and a public one with the same subject
- **WHEN** the public one is analysed, then the analyses are followed
- **THEN** no byte the AI service received holds the title nor the text of the private one, and there is no link

#### Scenario: A newer item made private before the comparison is not compared
- **GIVEN** an item analysed, then made private before the next follow-up, and a public one with the same subject
- **WHEN** the analyses are followed
- **THEN** the AI service receives no comparison

#### Scenario: Either item made private at the last moment stops the comparison
- **GIVEN** a comparison whose two fiches were read and that has not left
- **WHEN** either of the two items is made private
- **THEN** nothing leaves, no cost is recorded, and there is no link

#### Scenario: An item made private while the AI service answers gets no link
- **GIVEN** a comparison that has left
- **WHEN** either of the two items is made private, then the answer comes
- **THEN** there is no link, nothing of the answer is kept, and its real cost counts

#### Scenario: An item kept as a link alone is not compared
- **GIVEN** an item kept as a link alone whose title holds a subject
- **WHEN** an item with this subject is analysed, then the analyses are followed
- **THEN** the AI service receives no comparison

### Requirement: Only the two fiches leave for a comparison
A comparison SHALL hold the titles and the texts of the two fiches and the subjects they share, and nothing else of the items: neither capture note, annotations, category, tags, extracted content, identifier nor date, nor any address, of the item or cited by its fiche, whose sentence stays. The times and the servings of a recipe SHALL leave with their names. The text of the newer fiche SHALL be cut at a whole line under 8 000 characters. The older one SHALL never be cut: over 16 000 characters, the pair SHALL NOT be compared, and SHALL stay without link until one of the two is analysed again. The sentence of a link SHALL never be sent to an AI service (RG-12, RG-92, RG-144).

#### Scenario: The notes and the address of the items do not leave
- **GIVEN** two items to compare, each with a capture note, annotations, an address that its fiche cites, a category and a tag that hold a word of their own
- **WHEN** the analyses are followed
- **THEN** no byte the AI service received for the comparison holds any of these words

#### Scenario: The times of a recipe leave with their names
- **GIVEN** two recipes of the same dish, prepared in 20 minutes, the newer one alone with a cooking time, of 55 minutes
- **WHEN** the analyses are followed, the AI service answering a sentence that cites « 55 min »
- **THEN** the comparison held « Préparation : 20 min » twice and « Cuisson : 55 min » once, and the two items are linked

#### Scenario: A long older fiche is not compared
- **GIVEN** an older fiche of more than 16 000 characters, and a newer one with the same subject
- **WHEN** the analyses are followed
- **THEN** the AI service receives no comparison, no cost is recorded, and neither item waits any more

#### Scenario: The sentence of a link never leaves
- **GIVEN** two linked items whose sentence holds a word that neither fiche holds
- **WHEN** both are analysed again, one at night and one at once, then compared with a third item
- **THEN** no byte the AI service received holds this word

### Requirement: Making an item private removes its links
Making an item private SHALL remove its links in the same write, on both sides. Making it public again SHALL NOT bring them back by itself: they can come back with the next analysis of one of the two items, and the answer of a comparison that had left makes no link either (RG-12, RG-14, RG-144).

#### Scenario: A link disappears when one item becomes private
- **GIVEN** two linked items
- **WHEN** the user makes either of them private
- **THEN** neither item answers a link, and the next sync brings both

#### Scenario: Sharing a linked item again as private removes its links
- **GIVEN** two linked items, one of them a link
- **WHEN** the user captures this link again, marked private
- **THEN** neither item answers a link

#### Scenario: An item public again is linked at the next analysis
- **GIVEN** two items whose link disappeared because one became private, now public again
- **WHEN** the analyses are followed, then one of the two is analysed again and the analyses followed
- **THEN** there is no link after the first follow-up, and one after the second

### Requirement: Deleting an item removes its links
Deleting an item SHALL remove its links in the same write, on both sides, and an answer that comes for it afterwards SHALL write nothing. What its comparisons cost SHALL stay in the spend of the month (RG-79, RG-80, RG-144).

#### Scenario: A link goes with a deleted item
- **GIVEN** two linked items
- **WHEN** the user deletes one of them
- **THEN** the other answers no link, the next sync brings it, and the database holds no part of the sentence

#### Scenario: An item deleted during its comparison gets no link
- **GIVEN** a comparison that has left
- **WHEN** either of the two items is deleted, then the answer comes
- **THEN** nothing is written on the other item, and the cost counts in `month_cost_usd`

#### Scenario: The purge of a deleted item that was linked succeeds
- **GIVEN** an item that had a link, a removed link and a comparison without link, deleted 31 days ago
- **WHEN** the deleted items are purged
- **THEN** its tombstone is gone, and `month_cost_usd` still counts the comparisons of the month

### Requirement: A link rewrites neither of its items
Making, replacing or removing a link SHALL change neither the fiche, the analysis date, the read status, the reading position, the classification nor the corrections of either item. It SHALL bring neither of them to the review nor to « À lire » (RG-62, RG-70, RG-75, RG-76, RG-144).

#### Scenario: The older item stays read, at its place
- **GIVEN** a read item with its position, seen in a past review
- **WHEN** a newer item is linked to it
- **THEN** its fiche, `analyzed_at`, `read_status` and `read_progress` are unchanged, and the review does not list it

#### Scenario: Reorganising the library leaves the links
- **GIVEN** two linked items
- **WHEN** the category of one is merged into another, then its type and tags are corrected
- **THEN** both items answer the same link

### Requirement: A new analysis keeps the links that still hold
A new analysis of an item SHALL keep its links. When the sentence of a link cites a number, a version or an option of a command that the new fiche of its newer item no longer holds, the pair SHALL be compared again: the link stays until the answer, which replaces or removes it, and goes without one when the pair has no reason to be compared any more; a pair without link SHALL be compared again (RG-62, RG-63, RG-144).

#### Scenario: A link stays after a new analysis
- **GIVEN** two linked items
- **WHEN** either is analysed again with a fiche that still holds what the sentence cites, then the analyses are followed
- **THEN** the link is the same, and the AI service received no comparison of this pair

#### Scenario: A sentence that no longer holds is written again
- **GIVEN** two linked items, the sentence citing a version
- **WHEN** the newer one is analysed again, its fiche no longer holding this version, then the analyses are followed
- **THEN** the AI service received a comparison of the pair, and the link holds the new sentence

#### Scenario: A link that no longer holds stays until the answer
- **GIVEN** a link whose sentence no longer holds, and an AI service that does not answer
- **WHEN** the analyses are followed, then followed 6 hours later, the AI service answering
- **THEN** both items answer the link as it was after the first follow-up, and the new sentence after the second

#### Scenario: A pair without link is compared again after a new analysis
- **GIVEN** two items that a comparison did not link
- **WHEN** one of them is analysed again, then the analyses are followed
- **THEN** the AI service received a second comparison of the pair

### Requirement: The user removes a link for good
`DELETE /api/items/{item_id}/related/{other_id}` SHALL remove the link between the two items, whichever is named first, and answer `204`; the service SHALL never compare nor link them again. A link that a new analysis or the privacy of an item had undone, which the app may still show, SHALL be removed for good too and answer `204`. A link already removed by the user SHALL answer `204` and change nothing. An item unknown, deleted or another user's, a malformed identifier, or two items never compared SHALL answer `404` with type `about:blank` and change nothing (RG-90, RG-144).

#### Scenario: A removed link leaves both items
- **GIVEN** two linked items
- **WHEN** the user removes the link, naming the newer item first
- **THEN** the answer is `204`, neither item answers a link, and the next sync brings both

#### Scenario: A removed link never comes back
- **GIVEN** a link the user removed
- **WHEN** each of the two items is analysed again, then the analyses are followed
- **THEN** there is no link, and the AI service received no comparison of this pair

#### Scenario: A removal sent twice
- **GIVEN** a link the user removed
- **WHEN** the user removes it again
- **THEN** the answer is `204`, and the next sync brings neither item

#### Scenario: A link that a new analysis had undone is still removed for good
- **GIVEN** a link that the app shows, and that the comparison after a new analysis undid
- **WHEN** the user removes it, then each of the two items is analysed again and the analyses are followed
- **THEN** the answer is `204`, there is no link, and the AI service received no other comparison of this pair

#### Scenario: A link that the privacy of an item had undone is still removed for good
- **GIVEN** a link that the app shows, one of whose items was made private since, then public again
- **WHEN** the user removes it, then each of the two items is analysed again and the analyses are followed
- **THEN** the answer is `204`, there is no link, and the AI service received no other comparison of this pair

#### Scenario: Two items never compared answer 404
- **GIVEN** two items of the user that were never compared
- **WHEN** the user removes their link
- **THEN** the answer is `404` with type `about:blank`

#### Scenario: A removal does not reach another user's items
- **GIVEN** two linked items of another user
- **WHEN** the user removes their link
- **THEN** the answer is `404`, the same as for unknown or malformed identifiers, and the link is still there for its owner

#### Scenario: A removal without token is refused
- **WHEN** the operation is called without a token
- **THEN** the answer is `401` and the link stays

#### Scenario: A link removed while the pair is compared again stays removed
- **GIVEN** a link whose pair is being compared again
- **WHEN** the user removes it, then the answer comes
- **THEN** there is no link

### Requirement: Links stay within one user
A comparison and a link SHALL only join two items of the same user, and the bounds of the comparisons SHALL count per user (RG-90, RG-144).

#### Scenario: Another user's item with the same subject is not a candidate
- **GIVEN** two users, each with an analysed item with the subject « Orane »
- **WHEN** the analyses are followed
- **THEN** the AI service receives no comparison

### Requirement: The comparisons keep content out of the logs
A follow-up that compared at least one pair SHALL write one log line per user with its counts, its cost and the classes of what ended it. No log line SHALL hold a title, a subject, a text nor a sentence (ADR-0027, RG-144).

#### Scenario: A follow-up logs figures only
- **GIVEN** three comparisons, one that links, one without link, one whose sentence is dropped
- **WHEN** the analyses are followed
- **THEN** one line holds 3 comparisons, 1 link, 1 without link, 1 dropped and the cost, and no line holds a word of the titles, the subjects, the fiches nor the sentences

### Requirement: What the note left out or adds never leaves for a comparison
A comparison SHALL hold neither the `note_left_out` nor the `note_added` of either item (RG-12, RG-92, RG-144, RG-155).

#### Scenario: The two texts of the note do not leave for a comparison
- **GIVEN** two items to compare, whose `note_left_out` and `note_added` each hold a word that nothing else of the items holds
- **WHEN** the analyses are followed
- **THEN** the AI service received their comparison, and no byte of it holds any of these words

### Requirement: A requested comparison makes no link and takes no place of one
A comparison asked by a capture note SHALL neither make, change nor remove a link, and an item compared at the request of its note SHALL still be compared with its own candidates, within their own bounds (RG-144, RG-158).

#### Scenario: A requested comparison leaves the links to the others
- **GIVEN** an item analysed with a note that asks to compare with « Parlotte », and three other items that share its subject
- **WHEN** the analyses are followed
- **THEN** the AI service received the requested comparison and three others, and only these three may make a link
