# news-edition Delta

## ADDED Requirements

### Requirement: Only the sources the user keeps feed an edition
An edition SHALL be made from the articles of the sources to read when it is made (`news-collection`): nothing of a source cut, or that no followed topic uses, SHALL enter, whenever its articles were collected. A source read again SHALL bring back those it still has. For a user without any source to read, no edition SHALL be made, and none SHALL say that its sources could not be read (RG-114, RG-127).

#### Scenario: A source cut in the evening is out of the next edition
- **GIVEN** an event told by two general sources, collected at 21:00
- **WHEN** the user cuts one of them at 23:00, and the edition is made at 05:00 without the AI
- **THEN** the edition holds nothing of that source, and the event, told by one media, is not in it

#### Scenario: A source turned on again counts again
- **GIVEN** a source cut at 21:00 with an article of the day
- **WHEN** the user turns it on at 23:00, and the edition is made at 05:00
- **THEN** the article is among those considered

#### Scenario: A cut link-only source still keeps its pages from the AI
- **GIVEN** a page announced by a link-only source, then cut, and by an aggregator read in full
- **WHEN** the edition is made with the AI
- **THEN** no request holds the title of that page

#### Scenario: Without any source there is no edition
- **GIVEN** a user who cut every general source and follows no topic
- **WHEN** the clock goes from 05:00 to 12:00
- **THEN** the day has no edition, and no site nor the AI receives a request
