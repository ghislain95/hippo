## ADDED Requirements

### Requirement: The next steps of the followed events are answered apart
`GET /api/editions/{date}` SHALL answer the next steps of that morning in `followed`, apart from `general` and `tech`, those of the general news first, each in its order, with the same fields as any event. Each event SHALL carry `follow`: null, or on a next step the identifier of its follow, the day of its first step and the day and title shown of the step before it in the thread, null when there is none. `general` and `tech` SHALL hold no next step, and the reading time SHALL count them (RG-122, RG-128, RG-129).

#### Scenario: A next step is answered apart, with what came before
- **GIVEN** a follow started on 15 December 2026 whose last step, of 16 December, is « À Lorme, les dockers bloquent neuf terminaux », and the edition of 17 December with two general events and its next step
- **WHEN** the user reads the edition of 17 December
- **THEN** `general` holds the two events with a null `follow`, and `followed` holds the next step with the identifier of the follow, `since` 15 December and `previous` 16 December and « À Lorme, les dockers bloquent neuf terminaux »

#### Scenario: A next step stays what it was
- **GIVEN** the edition of 17 December with the next step of a follow
- **WHEN** the edition of 18 December adds another step to that follow, and the user reads the edition of 17 December
- **THEN** its next step still has `previous` 16 December

#### Scenario: An edition without follows has no next step
- **GIVEN** an edition made before the update, and one of a user who follows nothing
- **WHEN** the user reads each
- **THEN** both have an empty `followed`, and every event a null `follow`

### Requirement: A sentence tells whether it is a disagreement
Each sentence of an edition SHALL carry `kind`: `fact`, or `disagreement` for what the media do not say alike in a next step. The sentences of the editions made before SHALL be facts (RG-119, RG-129).

#### Scenario: A disagreement is answered as such
- **GIVEN** a next step with two facts and one disagreement
- **WHEN** the user reads the edition
- **THEN** its sentences have the kinds `fact`, `fact` and `disagreement`, in this order

### Requirement: An edition tells how many followed events had nothing new
`GET /api/editions/{date}` SHALL answer `followed_quiet`: the number of follows active when the edition was made that had no next step that morning; 0 when none was followed, and for an edition made before the update; null when the AI could not look for all of them: without the AI, a sorting that did not answer, a follow with nothing to send, or no article to sort (RG-116, RG-129).

#### Scenario: A morning with the AI counts the quiet follows
- **GIVEN** three follows, one continued that morning
- **WHEN** the edition is made with the AI, and the user reads it
- **THEN** `followed_quiet` is 2

#### Scenario: A morning without the AI says it could not look
- **GIVEN** three follows, and an edition made without the AI
- **WHEN** the user reads it
- **THEN** `followed_quiet` is null, and `followed` is empty

#### Scenario: An edition of a user without follows has nothing quiet
- **GIVEN** a user without follows, and an edition made without the AI
- **WHEN** the user reads it
- **THEN** `followed_quiet` is 0
