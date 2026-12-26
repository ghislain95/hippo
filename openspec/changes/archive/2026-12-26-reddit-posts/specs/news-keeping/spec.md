# news-keeping

## MODIFIED Requirements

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
