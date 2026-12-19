## ADDED Requirements

### Requirement: An edition answers its events close to a dismissal apart
`GET /api/editions/{date}` SHALL answer `general_close` and `tech_close`: the events of each section kept as close to a dismissal, in their order, each with its articles (media, title, link, whether its site refuses the AI) and `dismissed`, the `date`, `made_at`, `story_id` and `title` of the event it resembles, read from its edition, or null when that event is deleted (RG-124). They SHALL have no title of their own, no sentence, no state, and be in neither `story_states` nor the reading time; empty for an edition without any (RG-122, RG-140).

#### Scenario: A close event is answered apart
- **GIVEN** an edition of 17 December 2026 with two general events and one close event of the general news, which resembles the event 41 of 16 December
- **WHEN** the user reads it
- **THEN** the answer is `200`, `general` holds two events, `general_close` one with its articles and `dismissed` naming 16 December, the `made_at` of that edition, `story_id` 41 and its title, and `story_states` holds two events

#### Scenario: Close events take no reading time
- **GIVEN** two editions with the same events, the second with three close events
- **WHEN** the user reads each
- **THEN** both have the same reading time

#### Scenario: An edition without close events answers empty arrays
- **GIVEN** an edition made before the update
- **WHEN** the user reads it
- **THEN** `general_close` and `tech_close` are empty

#### Scenario: An edition without events still shows its close events
- **GIVEN** an edition of 17 December 2026 whose sections hold no event, and one close event of the general news
- **WHEN** the user reads it
- **THEN** the answer is `200`, `general` and `tech` are empty, `general_close` holds the close event with its articles and `dismissed`, and `story_states` is empty

#### Scenario: A dismissed event is put back from its close event
- **GIVEN** an edition of 17 December whose close event names the event 41 of 16 December, dismissed
- **WHEN** the user sends `{"dismissed":false}` with the `made_at` it names for the event 41 of 16 December
- **THEN** the answer is `200` with `dismissed` false, and the close event of 17 December is unchanged

### Requirement: The list proposes less room for a topic
`GET /api/editions` SHALL answer `less_proposals`: each followed topic not at Moins, whose proposal was not declined in the last 30 days, with 3 or more events of the tech watch tied to it in the editions of today and the six days before, in Paris, still dismissed and not followed; its `topic_id`, `name` and number of such events `dismissed`, the most dismissed first, then by name (RG-133, RG-141).

#### Scenario: Three dismissals of a topic propose less room
- **GIVEN** a topic « Java et JVM » at Normal, and three of its events dismissed in the editions of 15, 16 and 17 December 2026
- **WHEN** the user lists the editions on 17 December
- **THEN** `less_proposals` holds « Java et JVM » with its `topic_id` and `dismissed` 3

#### Scenario: Two dismissals propose nothing
- **GIVEN** a topic with three events dismissed, one of them put back since
- **WHEN** the user lists the editions
- **THEN** `less_proposals` is empty

#### Scenario: A topic at Moins is not proposed
- **GIVEN** a topic at Moins with four events dismissed this week
- **WHEN** the user lists the editions
- **THEN** `less_proposals` is empty

#### Scenario: A declined proposal comes back after thirty days
- **GIVEN** a topic with three dismissed events, whose proposal was declined on 1 December 2026
- **WHEN** the user lists the editions on 30 December, then on 31 December, three events of that topic being dismissed in each week
- **THEN** the first list does not propose it, and the second does

#### Scenario: Dismissals older than the seven days are not counted
- **GIVEN** a topic with two events dismissed on 17 December 2026 and one on 10 December
- **WHEN** the user lists the editions on 17 December
- **THEN** `less_proposals` is empty

#### Scenario: Followed events and general events are not counted
- **GIVEN** a topic with two dismissed events and a third one dismissed then followed, and three dismissed general events
- **WHEN** the user lists the editions
- **THEN** `less_proposals` is empty

#### Scenario: Another user's dismissals propose nothing
- **GIVEN** two users following the same topic of the catalogue, the first with three of its events dismissed
- **WHEN** the second lists the editions
- **THEN** `less_proposals` is empty

## REMOVED Requirements

### Requirement: A dismissal changes nothing of the next editions
**Reason**: RG-133 was rewritten on 19 December 2026 with Ghislain: a dismissed event now weighs on the editions of the 7 days after its own, through the sorting (`news-writing`, « The sorting is told the events dismissed in the seven days before »).
**Migration**: None for the data: the dismissals already recorded weigh from the first edition made after the update, within their 7 days. The test of this requirement is replaced by those of `news-writing`.
