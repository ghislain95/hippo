## MODIFIED Requirements

### Requirement: The edition is scanned by its titles and has an end
Aujourd'hui SHALL show the edition of the edition day: « L'édition du matin », the number of its events, next steps included, and its reading time, then « Tu suis » when it has one (below), « Actualités », « Ta veille », each with its events in the order of the edition, all folded, then « C'est tout pour ce matin » and « Prochaine édition vers 6 h 15. ». A folded event SHALL show its title and, under it, how many media tell it, or the name of the only one (RG-97, RG-114, RG-122, RG-129).

#### Scenario: An edition is shown by its titles
- **GIVEN** an edition of 6 minutes with two general events, of three media and of one media named « Octet », and a tech event
- **WHEN** Aujourd'hui is shown, the server not answering
- **THEN** « 3 événements · 6 min de lecture », both sections, the three titles in order, « 3 médias », « Octet » and the end are visible, and no sentence is

#### Scenario: Two articles of one media count for one
- **GIVEN** an event of two articles of « Octet » and one of « La Dune »
- **WHEN** Aujourd'hui is shown
- **THEN** the event shows « 2 médias »

#### Scenario: The next steps come first and are counted
- **GIVEN** an edition with two general events, one tech event and one next step
- **WHEN** Aujourd'hui is shown
- **THEN** « 4 événements » is visible, and « Tu suis » with the next step comes before « Actualités »

## ADDED Requirements

### Requirement: « Tu suis » holds the next steps and says what stayed quiet
« Tu suis » SHALL be shown when the edition has a next step, or when `followed_quiet` is not 0: its next steps folded, each with « Du nouveau depuis hier », or since the day of its previous step, then one line: « Rien de nouveau sur les N autres nouvelles que tu suis. », « sur l'autre nouvelle », or, without a next step, « sur les N nouvelles » or « sur la nouvelle »; and when `followed_quiet` is null, « L'IA n'a pas pu chercher la suite des nouvelles que tu suis. », « des autres nouvelles » beside a next step. An edition without `followed_quiet` SHALL show no such line. The next steps SHALL take no place of « Actualités » nor of « Ta veille », nor count in their « Voir les N autres » (RG-115, RG-116, RG-118, RG-129).

#### Scenario: A next step and two quiet follows
- **GIVEN** an edition with one next step whose previous step is of the day before, and `followed_quiet` 2
- **WHEN** Aujourd'hui is shown
- **THEN** « Tu suis » shows the next step with « Du nouveau depuis hier », then « Rien de nouveau sur les 2 autres nouvelles que tu suis. »

#### Scenario: A quiet morning is one line
- **GIVEN** an edition without a next step, and `followed_quiet` 1
- **WHEN** Aujourd'hui is shown
- **THEN** « Tu suis » shows « Rien de nouveau sur la nouvelle que tu suis. » only

#### Scenario: A morning without the AI says it could not look
- **GIVEN** an edition made without the AI, with `followed_quiet` null
- **WHEN** Aujourd'hui is shown
- **THEN** « Tu suis » shows « L'IA n'a pas pu chercher la suite des nouvelles que tu suis. »

#### Scenario: Without follows there is no « Tu suis »
- **GIVEN** an edition with `followed_quiet` 0 and no next step, then one received from a server that does not tell it
- **WHEN** Aujourd'hui is shown on each
- **THEN** « Tu suis » is absent from both

#### Scenario: A next step does not fold the general news
- **GIVEN** an edition of 6 general events and 2 next steps sorted in the general news
- **WHEN** Aujourd'hui is shown
- **THEN** the 6 general events are visible, without « Voir »

### Requirement: An unfolded next step shows what the media disagree on and what came before
An unfolded next step SHALL show its facts with their media, then, when it has some, « Les médias ne disent pas la même chose » and its disagreements with their media, then the day of its previous step, « Hier » for the day before, and its title, as the edition gives them, then « Voir le fil », which opens its thread; then who wrote it, « Garder » and « Suivre » as any event. Without a previous step, that part SHALL be absent (RG-119, RG-122, RG-128, RG-129).

#### Scenario: A next step tells its disagreement and its previous step
- **GIVEN** a next step with two facts, of « La Dune » and « Octet », a disagreement of « La Dune » and « Le Marais », and a previous step of the day before titled « À Lorme, les dockers bloquent neuf terminaux »
- **WHEN** it is unfolded, then « Voir le fil » pressed, without network
- **THEN** the facts came first with their media, then « Les médias ne disent pas la même chose » and the disagreement with « La Dune » and « Le Marais », then « Hier » and that title, and the thread of its follow is open

#### Scenario: A next step without disagreement shows none
- **GIVEN** a next step whose sentences are all facts
- **WHEN** it is unfolded
- **THEN** « Les médias ne disent pas la même chose » is absent

### Requirement: The line under the edition opens the followed events
The edition block SHALL show « Nouvelles suivies · N », N the number of active follows, before « Matins précédents », in every state in which it shows something, when the copy holds a follow, active or stopped. It SHALL open the list of the followed events in the same tab (RG-122, RG-128).

#### Scenario: The line counts the active follows
- **GIVEN** a copy with three active follows and one stopped, and an edition read
- **WHEN** « Nouvelles suivies · 3 » is pressed
- **THEN** the list of the followed events is open, and going back shows Aujourd'hui

#### Scenario: Without any follow there is no line
- **GIVEN** a copy without follows
- **WHEN** Aujourd'hui is shown
- **THEN** « Nouvelles suivies » is absent
