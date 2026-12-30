# Spec delta: app-motion

## ADDED Requirements

### Requirement: What unfolds pushes what is below, and folds with it
What unfolds in a page that is there SHALL grow from under what opens it to its whole height, in 340 ms, what is below going down with it; folded again, it SHALL close in 260 ms, what is below coming back. A touch on the way SHALL take it back from where it is, without a jump. What unfolds SHALL be readable by VoiceOver from its first image, and what folds MUST NOT be read nor touched from the moment it is folded. An arrow that says it is unfolded SHALL turn with it. What is open when its screen is drawn SHALL be simply there, and what is unfolded for the app to bring it into sight SHALL be there at once, so that its place is known. With reduced motion, both SHALL be done at once (ADR-0051).

#### Scenario: What unfolds grows to its height
- **GIVEN** a category of the shelves with three under it, folded
- **WHEN** it is touched
- **THEN** those under it are on the screen at once for VoiceOver, their block goes from no height to its own in 340 ms, and what is below is pushed as it grows

#### Scenario: What folds leaves with what it held
- **WHEN** the category is touched again
- **THEN** VoiceOver no longer reads those under it, their block closes in 260 ms with its rows still drawn, and nothing of it is left

#### Scenario: A touch halfway takes it back from where it is
- **GIVEN** a block that has done half of its way
- **WHEN** what opens it is touched
- **THEN** it closes from the height it had

#### Scenario: What is open at the opening is simply there
- **WHEN** a screen is drawn with a part already unfolded
- **THEN** that part has its height from the first image

#### Scenario: What is unfolded with reduced motion is there at once
- **GIVEN** iOS set to reduce motion
- **WHEN** a category is unfolded, then folded
- **THEN** its block has its height at once, then is gone at once

### Requirement: A row that comes or leaves makes or gives back its room
In a list that is there, a row that leaves (ticked, removed, filed elsewhere, sent) SHALL fold in its place, and a row that comes SHALL unfold in its own, the others following. A row that leaves MUST NOT be read by VoiceOver nor touched from the moment it has left, and nothing that is counted or said SHALL wait for it. Another list altogether, as another filter, another search or what a first read brings, SHALL take the place of the first at once, and so SHALL a change that moves more than eight rows, as a sync that brings a lot; in « Organiser », where one touch unfolds a whole branch, more than thirty (ADR-0051).

#### Scenario: A row that leaves folds in its place
- **GIVEN** three rows
- **WHEN** the second leaves
- **THEN** it closes between the first and the third, unread by VoiceOver, and is gone

#### Scenario: A row that comes unfolds in its place
- **WHEN** a row comes between two others
- **THEN** it opens between them, and they are drawn as before

#### Scenario: A row that comes back while it leaves stays
- **WHEN** a row leaves, then comes back 80 ms later, as with « Annuler »
- **THEN** it opens again from where it is

#### Scenario: Another list is there at once
- **WHEN** a list gives its place to another that shares no row with it
- **THEN** the second is whole at the first image

#### Scenario: A sync that brings a lot does not move
- **GIVEN** a list of three rows
- **WHEN** nine others come to it together
- **THEN** all are there at once

### Requirement: What is chosen is seen to change
A state that changes under the finger SHALL go from one look to the other: the plate of a segmented choice SHALL slide to the option chosen, a tick SHALL be drawn, a colour that says « chosen » SHALL turn in its place. The new state SHALL be told to VoiceOver, and its action done, at once. What is already chosen when its screen is drawn SHALL be simply so. With reduced motion, the new look SHALL be there at once (ADR-0051).

#### Scenario: The plate of a segmented choice slides
- **GIVEN** a choice of three, the first chosen
- **WHEN** the third is touched
- **THEN** it is told as chosen at once, and the plate slides from the first to the third

#### Scenario: A tick is drawn
- **WHEN** a row to tick is touched
- **THEN** its circle fills and its check is drawn, while the row keeps its size

#### Scenario: What was already ticked does not play
- **WHEN** a screen opens on ticked rows and a chosen option
- **THEN** each has its final look from the first image

#### Scenario: A choice changes at once with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** another option is chosen, then a row ticked
- **THEN** each has its new look at once

### Requirement: A message leaves the way it came
The message that says what an action did SHALL come up to its place, and go back down once its time is over or its button is pressed, without fading. Its button MUST NOT act once it leaves. Another message that takes its place SHALL come at once. With reduced motion it SHALL be there, then gone, at once (ADR-0051).

#### Scenario: A message goes down once its time is over
- **WHEN** the message of an action has been there for its time
- **THEN** it goes down out of sight, VoiceOver no longer meets it, then nothing of it is left

#### Scenario: Another message takes its place
- **GIVEN** a message that is leaving
- **WHEN** another action says what it did
- **THEN** the new message is there, for its whole time

## MODIFIED Requirements

### Requirement: Content enters once
What enters together SHALL rise by 8 points and fade in, in 240 ms, one element after another, 40 ms apart, the first time it is drawn, and never again: a line that a list draws anew SHALL be shown at once, and one that comes later MUST NOT enter so: it makes its own room (« A row that comes or leaves makes or gives back its room »). What comes in a row of tiles that is already there, as a category under the cards of the review, SHALL grow into its place instead, in 240 ms. A text opened for the first time SHALL come from further and more slowly: 24 points, in 400 ms, 60 ms apart. What enters MUST be visible by default: a movement that does not start hides nothing (ADR-0051).

#### Scenario: The first lines enter one after the other
- **WHEN** three lines enter together
- **THEN** each starts 8 points below its place and unseen, the first is ahead of the second and the second ahead of the third, and all end at their place

#### Scenario: The last lines never wait more than 200 ms
- **WHEN** thirty lines enter together
- **THEN** the last one is at its place 440 ms later

#### Scenario: A line that comes back does not enter again
- **GIVEN** lines that have entered
- **WHEN** the list removes one, as when it is scrolled away, then draws it again
- **THEN** it is shown at once

#### Scenario: A line that comes later is shown at once
- **GIVEN** lines that have entered
- **WHEN** a new line comes
- **THEN** it is shown at once: it neither rises nor waits for its turn, and in a list that folds its rows only the room it takes unfolds

#### Scenario: A text opened for the first time comes from further, and more slowly
- **WHEN** three parts of a text opened for the first time enter together
- **THEN** each starts 24 points below its place, takes 400 ms, and comes 60 ms after the one before
