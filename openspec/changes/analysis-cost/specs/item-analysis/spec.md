# Delta for item-analysis

## ADDED Requirements

### Requirement: Each billed answer raises the cost of its item
Each answer of the AI service billed for an item SHALL raise the cost of that item by its own cost, converted to the nearest millionth of a US dollar: a line of a batch at the batch price of its own tokens, the answer of a direct call at the standard price, whatever becomes of the answer. A request that is not billed SHALL add nothing (RG-33, RG-35, RG-36, RG-39, RG-63, RG-80, RG-105).

#### Scenario: Each line of a night adds its own cost
- **GIVEN** prices of 1 and 5 US dollars per million input and output tokens, and an ended batch of two items with valid answers, one of 10 000 input and 2 000 output tokens, the other of 4 000 five-minute cache-write and 36 000 cache-read tokens
- **WHEN** the batch is applied
- **THEN** the first item has a cost of 10 000 millionths, the second one of 4 300, and the batch a cost of 0.0143

#### Scenario: An immediate analysis adds its cost
- **GIVEN** the same prices, an item without cost, and a valid answer of 10 000 input, 2 000 output, 4 000 five-minute cache-write and 36 000 cache-read tokens
- **WHEN** the user analyses the item now
- **THEN** the answer is `200` with a cost of 28 600 millionths

#### Scenario: Everything spent on an item adds up
- **GIVEN** the same prices, and an item whose line of the night is rejected (1 000 input and 200 output tokens), then asked again with a valid answer that lacks a figure (1 000 and 200), then completed by a second pass (1 000 and 400)
- **WHEN** the batch is followed, then the user analyses the item now, with a complete answer of 1 000 input and 200 output tokens
- **THEN** its cost is 6 000 millionths after the night, and 8 000 after the analysis

#### Scenario: A cut answer adds its cost
- **GIVEN** the same prices, and an answer stopped at `max_tokens` of 1 000 input and 4 000 output tokens
- **WHEN** the user analyses an item without cost now
- **THEN** the item is `extracted` with a cost of 21 000 millionths

#### Scenario: A request that is not billed adds nothing
- **GIVEN** an ended batch of two items without cost, whose requests are `errored` and `expired`
- **WHEN** the batch is applied
- **THEN** both items still have no cost

### Requirement: A cost counts once, for its item only
An answer SHALL raise the cost of its item once, however many times it is read; it MUST NOT raise that of another item nor of another user's, and a deleted item SHALL keep no cost. What was spent on an answer that cannot be read SHALL NOT be guessed (RG-35, RG-79, RG-80, RG-90, RG-105).

#### Scenario: A line applied before a cut read counts once
- **GIVEN** a batch of two items whose results are cut after the first line
- **WHEN** the batch is followed again and its results are read whole
- **THEN** each item has the cost of its own line, once

#### Scenario: An answer the store refuses counts once
- **GIVEN** a batch whose valid answer the store refuses to write as an analysis
- **WHEN** the batch is applied
- **THEN** the item has `last_error` `storage_failed` and the cost of its line, once

#### Scenario: Lost results add nothing
- **GIVEN** a batch of two items whose results were cut after the first line, then are no longer served
- **WHEN** the batch is followed again
- **THEN** the first item keeps the cost of its line, and the second one, back to `extracted`, has none

#### Scenario: An item made private after its batch left counts its line
- **GIVEN** an item of a batch in progress that is then made private
- **WHEN** its batch is applied with a valid answer
- **THEN** the item is private and `analyzed`, with the cost of its line

#### Scenario: An item deleted during the call gets no cost
- **GIVEN** an item deleted while the AI service answers its immediate analysis
- **WHEN** the answer comes
- **THEN** the answer is `404`, the tombstone holds no cost and keeps its `change_seq`, and the cost of the call counts in the month's spend

#### Scenario: An analysis refused because another runs adds nothing
- **GIVEN** an immediate analysis of an item that waits for the AI service
- **WHEN** the user asks for the same analysis again, then the first one is answered
- **THEN** the second request is answered `409` with the problem type `urn:hippo:problem:analysis-busy`, and the item has the cost of one answer

#### Scenario: Another user's item gets no cost
- **GIVEN** two users, each with an item in a batch of their own
- **WHEN** the batch of the first user is applied, then the first user analyses their item now
- **THEN** the item of the second user still has no cost

### Requirement: The cost of an item starts with the update that brings it
Only what is recorded after the update SHALL count: an item analysed before SHALL have no cost until an answer is billed for it again, then the cost of what was billed since, and the costs already recorded MUST NOT be added (RG-105).

#### Scenario: Past analyses give no figure
- **GIVEN** a database of before the update, with an analysed item, the cost of its batch and the cost of an immediate analysis of that item
- **WHEN** the backend starts with the update
- **THEN** the item has no cost, and its `updated_at` and `change_seq` are unchanged

#### Scenario: An older item counts from its next analysis
- **GIVEN** prices of 1 and 5 US dollars per million input and output tokens, and that same item after the update
- **WHEN** the user analyses it now, with a complete answer of 1 000 input and 200 output tokens
- **THEN** its cost is 2 000 millionths

#### Scenario: A batch sent before the update counts when it is read
- **GIVEN** a database of before the update, with an item in a batch in progress
- **WHEN** the backend starts with the update and the batch is applied
- **THEN** the item has the cost of its line

### Requirement: The cost of an item never changes the month's spend
The month's spend SHALL stay the sum of the costs recorded for the batches, the direct calls and the editions, never of the costs of the items; a direct call whose item refuses the cost MUST still count in it (RG-80, RG-81, RG-82, RG-105, ADR-0021).

#### Scenario: The month counts each cost once
- **GIVEN** prices of 1 and 5 US dollars per million input and output tokens, and an item analysed this month by a batch that cost 0.001, then by an immediate analysis that cost 0.002
- **WHEN** the user reads the statistics
- **THEN** `month_cost_usd` is `0.003`, while the item has a cost of 3 000 millionths

#### Scenario: A cost the item refuses still counts in the month
- **GIVEN** an item whose writes the store refuses while its second pass waits for the AI service
- **WHEN** the second answer comes
- **THEN** the cost of the second call counts in the month's spend, the item keeps the cost of the first one, and a log line gives the class `item_cost_not_added`

## MODIFIED Requirements

### Requirement: A second fiche replaces the first only when it loses nothing
A second answer SHALL be dropped, the first fiche kept, unless it is valid, keeps the template, holds at least one missing fact, keeps every fact of the source the first fiche held, holds no number, code-like word nor link absent from both the source and the first fiche (the URL of the item excepted), shortens no top-level list, empties no filled top-level member, keeps each code block whole, and has a search text at least as long. A dropped answer SHALL count no attempt, leave `last_error` empty, and change nothing of the item but its cost, `updated_at` and `change_seq` (RG-35, RG-37, RG-39, RG-41, RG-105).

#### Scenario: An invalid second answer keeps the first fiche
- **GIVEN** a first response that lacks a figure, and a second response that breaks the schema
- **WHEN** the user analyses the item now
- **THEN** the answer is `200` with the item `analyzed`, the first fiche, `attempts` 0 and `last_error` null

#### Scenario: A cut second answer keeps the first fiche
- **GIVEN** a first response that lacks a figure, and a second response stopped at `max_tokens`
- **WHEN** the user analyses the item now
- **THEN** the item is `analyzed` with the first fiche, and it is not queued again

#### Scenario: A second answer with another template is dropped
- **GIVEN** a `tip` fiche that lacks a figure, and a valid second response with a `tutorial` fiche that holds it
- **WHEN** the user analyses the item now
- **THEN** the item keeps the `tip` fiche

#### Scenario: A second answer that adds no missing fact is dropped
- **GIVEN** a first response that lacks a figure, and a valid second response that still lacks it
- **WHEN** the user analyses the item now
- **THEN** the item keeps the first fiche and its `analyzed_at`, its cost is the sum of both answers, and its `change_seq` is greater than the one of the first write

#### Scenario: A second answer that loses a fact is dropped
- **GIVEN** a first fiche that holds 9100 and lacks 7900, both in the content, and a valid second response that holds 7900 and lacks 9100
- **WHEN** the user analyses the item now
- **THEN** the item keeps the first fiche

#### Scenario: A second answer that invents a figure is dropped
- **GIVEN** a first fiche that lacks 7900, and a valid second response that holds 7900 and also 8200, which is neither in the content nor in the first fiche
- **WHEN** the user analyses the item now
- **THEN** the item keeps the first fiche

#### Scenario: A second answer that invents a link is dropped
- **GIVEN** a link item whose first fiche lacks 7900, and a valid second response that holds 7900 and a link that is neither in the content, nor in the first fiche, nor the URL of the item
- **WHEN** the user analyses the item now
- **THEN** the item keeps the first fiche

#### Scenario: A second answer that drops an entry without figure is dropped
- **GIVEN** a first fiche with three pitfalls that lacks a figure, and a valid second response that holds the figure and two of the pitfalls
- **WHEN** the user analyses the item now
- **THEN** the item keeps the first fiche

#### Scenario: A second answer that alters a code block is dropped
- **GIVEN** a first fiche with a code block of three lines that lacks a figure, and a valid second response that holds the figure and only two lines of the block
- **WHEN** the user analyses the item now
- **THEN** the item keeps the first fiche

#### Scenario: A shortened second answer is dropped
- **GIVEN** a first fiche that lacks a figure, and a valid second response that holds it, with as many entries and a shorter text
- **WHEN** the user analyses the item now
- **THEN** the item keeps the first fiche
