# Spec delta: today

## ADDED Requirements

### Requirement: A Sunday may bring a bottle
On a Sunday, by the clock of the iPhone, Aujourd'hui SHALL hold a bottle when the copy has an item for it: an item « Lu » with a fiche, other than the one of « Reprendre la lecture », whose last reading is more than 30 days old, and whose own Sunday it is. Each reading SHALL give an item one Sunday, among the eight that follow these 30 days, the same on every iPhone; among the items of a Sunday, one SHALL be drawn. Ignored, an item MUST NOT come back in a bottle until it is read again. Nothing SHALL be stored nor sent for it (RG-97, RG-167).

#### Scenario: A bottle comes on the Sunday of an item only
- **GIVEN** an item read 40 days ago and not since
- **WHEN** the bottle of each day of the next twelve weeks is asked for
- **THEN** it holds this item on one day, a Sunday, and is absent on all the others

#### Scenario: What was read lately, or never, is in no bottle
- **GIVEN** an item read 20 days ago, an item to read captured 100 days ago, and an item read 40 days ago without a fiche
- **WHEN** the bottle of each Sunday of the next three weeks is asked for
- **THEN** none holds the first before its 30 days, and none ever holds the two others

#### Scenario: Read again, an item waits for another Sunday
- **GIVEN** an item in the bottle of a Sunday
- **WHEN** it is read again that day, and the bottle is asked for on the four next Sundays
- **THEN** it is in none of them

#### Scenario: What is to be resumed is not in the bottle too
- **GIVEN** a Sunday, and two items whose Sunday it is, one of them in « Reprendre la lecture »
- **WHEN** the bottle is asked for
- **THEN** it holds the other one

### Requirement: The bottle gives back what it holds
The bottle SHALL be a button, « Une bouteille à la mer ». Touched, a card SHALL unfold under the scene, with the title of the item, its lock when it is private, and when it was last read, « Lu le 14 mars, et gardé depuis »; touched again, it SHALL fold back. The card SHALL open the fiche, which grows from it. No count, badge nor notification SHALL speak of the bottle (RG-167).

#### Scenario: The bottle is opened, then its fiche
- **GIVEN** a Sunday with a bottle, its item read on 14 March
- **WHEN** the bottle is touched, then the card
- **THEN** nothing of the item was shown before, the card said its title and « Lu le 14 mars, et gardé depuis », and its fiche is open

#### Scenario: The bottle is closed again
- **GIVEN** a bottle whose card is unfolded
- **WHEN** the bottle is touched again
- **THEN** the card is gone, and VoiceOver reads the bottle as folded

#### Scenario: Without a bottle nothing changes
- **GIVEN** a Sunday without any item for it, then a Monday
- **WHEN** Aujourd'hui is shown
- **THEN** there is neither a bottle on the sea nor an empty place in the page
