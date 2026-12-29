# Delta

## MODIFIED Requirements

### Requirement: A swipe beyond a third of the line does the action of its side
In the list of an edition, a line swiped to the right or to the left SHALL show, under it, the colour, the icon and the name of the action of that side; released beyond a third of the line's width it SHALL do that action, and released before, nothing. A line that slides out before its action, taken again by the finger on its way, SHALL follow it, the action left undone until another release; taken away with its screen on its way, it SHALL do it. An action that could not be done SHALL bring its line back, but not from under a finger that took it again. Each time the finger crosses that third, either way, the iPhone SHALL give a light haptic tap, as in Mail (E5-10). A side whose action is `none` SHALL not move. The action SHALL be the one the copy holds for that side, the defaults while it holds none (RG-134).

#### Scenario: A swipe to the right marks the event read
- **GIVEN** the default setting, and an unread event
- **WHEN** its line is swiped to the right beyond a third of its width and released
- **THEN** « Lue » was shown under it in the accent colour, and the event is read, at its place, its title grey

#### Scenario: A short swipe does nothing
- **GIVEN** an unread event
- **WHEN** its line is swiped to the right over a quarter of its width and released
- **THEN** the line comes back, the event is still unread, and nothing was queued

#### Scenario: A side set to none does not move
- **GIVEN** the setting `{"right":"read","left":"none"}`
- **WHEN** a line is swiped to the left
- **THEN** the line does not move, and nothing was queued

#### Scenario: The setting of the other iPhone is used
- **GIVEN** a copy whose setting is `{"right":"follow","left":"dismiss"}`, as the other iPhone chose it
- **WHEN** a line is swiped to the right beyond a third
- **THEN** « Suivre » was shown, and the event is followed

#### Scenario: Crossing the third gives a haptic tap each way
- **GIVEN** an unread event
- **WHEN** its line is swiped to the right over a fifth of its width, then two fifths, then three fifths, then back to a fifth, and released
- **THEN** a light tap was given when it passed two fifths and another when it came back to a fifth, and the event is still unread

#### Scenario: A short swipe gives no tap
- **GIVEN** an unread event
- **WHEN** its line is swiped to the right over a quarter of its width and released
- **THEN** no tap was given

#### Scenario: A side that does not move gives no tap
- **GIVEN** the setting `{"right":"read","left":"none"}`
- **WHEN** a line is swiped to the left over three fifths of its width
- **THEN** no tap was given

#### Scenario: A line caught again on its way out does nothing yet
- **GIVEN** a line whose action takes it out of its list, released beyond the third, and still sliding out
- **WHEN** a finger takes it again, holds it, brings it back and releases it, then swipes it beyond the third once more
- **THEN** nothing was done while it was held nor when it came back, and the action is done once, after the last release

#### Scenario: A refused action does not take the line from the finger
- **GIVEN** a line out of the screen, its action not answered yet
- **WHEN** a finger takes the line again, then the action is refused
- **THEN** the line stays under the finger, and another release beyond the third does its action

#### Scenario: A line taken away on its way out does its action
- **GIVEN** a line whose action takes it out of its list, released beyond the third, and still sliding out
- **WHEN** its screen is left
- **THEN** its action is done, once
