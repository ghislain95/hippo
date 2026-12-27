# story-screen Delta

## MODIFIED Requirements

### Requirement: The screen of a next step shows what the media disagree on and what came before
The screen of a next step SHALL show its facts with their tags, then, when it has some, « Les médias ne disent pas la même chose » and its disagreements with their tags, then the day of its previous step, « Hier » for the day before, and its title, as the edition gives them, then « Voir le fil », which opens its thread. The disagreements SHALL be on a card edged in the warning colour, seen on the page in both themes, here as in a thread. Without a previous step, that part SHALL be absent (RG-119, RG-122, RG-128, RG-129).

#### Scenario: A next step tells its disagreement and its previous step
- **GIVEN** a next step with two facts, of « La Dune » and « Octet », a disagreement of « La Dune » and « Le Marais », and a previous step of the day before titled « À Lorme, les dockers bloquent neuf terminaux »
- **WHEN** its screen is opened, then « Voir le fil » touched, without network
- **THEN** the facts came first with their tags, then « Les médias ne disent pas la même chose » and the disagreement with « La Dune +1 », then « Hier » and that title, and the thread of its follow is open

#### Scenario: A next step without disagreement shows none
- **GIVEN** a next step whose sentences are all facts
- **WHEN** its screen is opened
- **THEN** « Les médias ne disent pas la même chose » is absent

#### Scenario: The card of a disagreement is seen on the page
- **GIVEN** a next step with a disagreement
- **WHEN** it is shown in the light theme, then in the dark one
- **THEN** its card has an edge at 1.5:1 at least of the surface it is on, and its texts read at 4.5:1 at least on its ground
