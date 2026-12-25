## MODIFIED Requirements

### Requirement: « Précédente » and « Suivante » follow the edition without the dismissed events
The floating bar SHALL show « Précédente », the place of the event among those not dismissed, « 3 sur 9 », and « Suivante », their arrows alone at the accessibility text sizes, where VoiceOver still names them; an event without a neighbour nor a place SHALL have no bar, and one that loses both while it is shown SHALL see its bar go down, its room kept; they SHALL show the neighbouring event not dismissed, in the order of the edition, « Tu suis », then « Actualités », then « Ta veille », those under « Voir les autres » included, in place of the current one; going back SHALL show the edition. The first SHALL have no « Précédente », the last no « Suivante » (RG-122, RG-133).

#### Scenario: Suivante skips a dismissed event
- **GIVEN** an edition of a next step and three general events, the second general dismissed
- **WHEN** the screen of the next step is opened, then « Suivante » touched twice, then « Aujourd'hui »
- **THEN** the screens were the next step « 1 sur 3 », the first general « 2 sur 3 », the third general « 3 sur 3 » without « Suivante », and the edition is shown

#### Scenario: Suivante crosses the folded events
- **GIVEN** an edition of 8 general events and 1 tech event, the seventh and the eighth folded under « Voir les 2 autres »
- **WHEN** the screen of the sixth is opened, then « Suivante » touched three times
- **THEN** the seventh, the eighth, then the tech event were shown, all marked read

#### Scenario: An event without neighbour nor place has no bar
- **GIVEN** the screen of an event dismissed since on the other iPhone, the only one of its edition
- **WHEN** it is shown
- **THEN** no bar floats at its bottom, and no room is kept for one

#### Scenario: The bar of an event that loses its last neighbour goes down, and nothing moves
- **GIVEN** the screen of the only event left of its edition, with « 1 sur 1 »
- **WHEN** it is dismissed on the other iPhone and a sync brings it, then the dismissal of its neighbour undone
- **THEN** the bar and its fade went down with the end of the text at its place, then they are back with « Suivante »
