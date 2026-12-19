## ADDED Requirements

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
