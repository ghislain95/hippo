## MODIFIED Requirements

### Requirement: A movement never holds an action nor an information
An action SHALL run as soon as the finger lets go, whatever moves, and what enters SHALL be on the screen, readable by VoiceOver, before it has finished entering. One movement alone SHALL hold a screen back: the sea that rises from « Faire la revue » shows the review once it covers the window, less than half a second after the touch, and what the review reads SHALL NOT wait for it (`rising-sea`). No information SHALL be carried by a movement alone: a number that rolls is told whole to VoiceOver from its first image, and is there for the eye in less than two seconds, or at once with reduced motion (ADR-0051).

#### Scenario: An action does not wait for the movement
- **WHEN** a button is pressed and let go
- **THEN** its action has run before the button is back to its size

#### Scenario: What enters is there before it has finished entering
- **WHEN** lines start to enter
- **THEN** the text of every line is already on the screen

#### Scenario: The sea holds the review for less than half a second
- **WHEN** « Faire la revue » is pressed on a window of 375 by 667 points, then of 440 by 956
- **THEN** the server has received the read of the review at once, and the review is opened less than 500 ms after the touch, each time
