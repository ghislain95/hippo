## MODIFIED Requirements

### Requirement: An edition is saved whole or not at all
When an edition cannot be saved, or the service stops while making it, nothing of it SHALL be kept, neither the steps it adds to the threads nor the quiet mornings it counts (`news-following`), and it SHALL be made again within 15 minutes or at the next start, until noon (RG-114, RG-128).

#### Scenario: An edition that cannot be saved is made again
- **GIVEN** a database that refuses to write the articles of an edition at 05:00, then accepts them
- **WHEN** the service tries again
- **THEN** nothing of the first try is in the database, and the edition of the day exists, whole, before 05:30

#### Scenario: An edition that cannot be saved leaves the follows as they were
- **GIVEN** a follow with 2 quiet mornings, another one continued by an event of the edition, and a database that refuses to write the sentences of that edition
- **WHEN** the first try ends
- **THEN** the first follow has 2 quiet mornings, the thread of the second holds no new step, and its title is unchanged

### Requirement: The logs of the edition hold no content
Each edition SHALL write one log line with its day, whether its sources could be read, the number of articles considered, of groups in each section and of articles kept, the number of events told by the AI, the numbers of follows sent to a sorting (0 without the AI), of next steps, of quiet follows and of follows stopped by themselves, and its duration. No line SHALL hold a title, a sentence, an address, the name of a media nor the identifier of a follow (RG-114, RG-128).

#### Scenario: The log line counts and holds no content
- **GIVEN** an event of two media in general news and three tech articles
- **WHEN** the edition is made
- **THEN** one line gives 5 articles considered, 1 and 3 groups, 5 articles kept and no event told by the AI, and no line of the logs holds a title, an address nor a host

#### Scenario: The log line counts the follows
- **GIVEN** three follows, one continued that morning and one at its thirteenth quiet morning
- **WHEN** the edition is made with the AI
- **THEN** its line gives 3 follows sent, 1 next step, 2 quiet and 1 stopped, and no line holds the title nor the identifier of a follow
