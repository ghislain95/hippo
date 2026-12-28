# hundredth-item Specification

## Purpose
Every hundredth item filed has its great moment, at the end of a review (RG-153): which hundred a completed review celebrates, how the server gives it to one completion only, and what the iPhone that completed it shows.

Terms used below: a **filed item** is an item of the user, not deleted, that has a category; a **hundred** is a multiple of 100, and the hundred **reached** the greatest one not above the number of filed items; **completing the review** is `POST /api/review/done`; the **name** of a completion is its header `Completion-Id`, and a completion is **named** when it has one; a hundred is **celebrated** once it was answered to a completion. The scenarios of the server run on a real SQLite database with every migration applied; those of the app on its real routes, with a real copy and a fake server.

## Requirements

### Requirement: A completed review answers the hundred reached, once
Completing the review SHALL answer, beside `last_review_at`, `hundred`: the hundred reached when it is greater than the last one celebrated, else null. That hundred is then celebrated, in the same write as the review date, and MUST NOT be answered to another completion, even if deletions bring the number of filed items down and it is reached again. Every filed item counts, filed by the AI or by hand, in a proposed category too, private ones included. Several hundreds reached at once SHALL be answered by the highest alone. The date sent decides nothing: a review completed again with the date already recorded celebrates too. Each user has their own hundreds (RG-153, RG-11, RG-90).

#### Scenario: A hundred is answered to the review completed after it
- **GIVEN** a user with 99 filed items and nothing celebrated
- **WHEN** a named completion is sent, five items are filed, and two more completions are sent, each with its own name
- **THEN** the three answers are `200`, with `hundred` null, 100, then null

#### Scenario: Every item that has a category counts, and no other
- **GIVEN** 100 items filed by the AI, by hand, in a proposed category, or private, and one of them left without a category
- **WHEN** a named completion is sent, that item is filed by hand, another is deleted, a completion is sent, an item is filed, and a last one is sent
- **THEN** `hundred` is null, null, then 100

#### Scenario: Several hundreds at once answer the highest
- **GIVEN** a user with 250 filed items and nothing celebrated
- **WHEN** two completions are sent, each with its own name
- **THEN** `hundred` is 200, then null

#### Scenario: Deletions do not bring a hundred back
- **GIVEN** the hundred 100 celebrated with 100 filed items
- **WHEN** five are deleted, six are filed, and a completion with another name is sent
- **THEN** `hundred` is null

#### Scenario: A review with nothing new celebrates too
- **GIVEN** a review completed with 99 filed items, then an item filed by hand
- **WHEN** a completion is sent with the date already recorded and another name
- **THEN** the answer is `200` with that same date, and `hundred` is 100

#### Scenario: Each user has their own hundreds
- **GIVEN** a user and another user with 100 filed items each
- **WHEN** each of them sends a named completion
- **THEN** both are answered 100

### Requirement: A hundred belongs to the completion it was answered to
A completion MAY be named by the header `Completion-Id`, a ULID drawn by the app. Sent again with the name the last hundred was answered to, it SHALL be answered that hundred again, unless a greater one is reached. Without a name it SHALL complete the review as before and answer `hundred` null: nothing is celebrated, and the hundred waits for the next named completion (RG-153, RG-71, ADR-0035).

#### Scenario: The same completion sent again is answered the same hundred
- **GIVEN** a user with 100 filed items
- **WHEN** a named completion is sent three times with the same name and date
- **THEN** the three answers are `200` with the same `last_review_at` and `hundred` 100

#### Scenario: Two iPhones at once share one moment
- **GIVEN** a user with 100 filed items
- **WHEN** two completions with different names are sent at the same time
- **THEN** both answers are `200`, one with `hundred` 100 and the other with null

#### Scenario: An app that does not name its completion leaves the hundred
- **GIVEN** a user with 100 filed items
- **WHEN** a completion without a name is sent, then a named one
- **THEN** the answers are `200`, with `hundred` null, then 100

### Requirement: The hundreds reached before are celebrated in silence
The update that brings the hundreds SHALL record, for each user, the hundred reached at that moment as celebrated, and change nothing else: no item is sent again by the sync (RG-153).

#### Scenario: The first review after the update is silent
- **GIVEN** a database of the version before, with 104 filed items for one user and 42 for another
- **WHEN** the service starts on it, both send a named completion, then the second user files 58 items and sends another one
- **THEN** `hundred` is null, null, then 100, and every item kept its modification sequence

### Requirement: The hundred never holds a review back nor leaves the NAS otherwise
The count SHALL be made on the server alone: only the hundred reaches the app, nothing of it goes to the AI, and no log line holds it nor the name of a completion. A record of what was celebrated that cannot be read MUST NOT stop a review from being completed: the hundred reached is then recorded in silence, and the next one is celebrated (RG-12, RG-71, RG-153).

#### Scenario: The hundred sends nothing to the AI and is not logged
- **GIVEN** 100 filed items, some private, and a fake AI service
- **WHEN** a named completion is answered 100
- **THEN** the AI service received nothing, and no log line holds the name of the completion nor the title of an item

#### Scenario: An unreadable record does not stop a review
- **GIVEN** a user with 104 filed items, whose record of what was celebrated holds « garbage »
- **WHEN** a named completion is sent, then another one once 200 items are filed
- **THEN** both answers are `200` with the date recorded, and `hundred` is null, then 200

### Requirement: Ink floods the screen of the iPhone that completed the review
When a completion is answered a hundred while the review is shown, ink SHALL flood the whole screen from its middle, the native bar included, in less than a second; then the hundred SHALL be written (« Cent. »), then « Cent choses que tu n'as plus besoin de retenir. », word after word, while the mascot dives across among bubbles. The front of the ink SHALL be edged in ivory, so that it is seen over the night too, and what is written SHALL keep 4.5:1. The moment SHALL last about five seconds, or until a touch. What is written then fades off the ink, and the screen of the review, ink all over with neither its title nor its buttons, goes back as it does without a hundred: once covered, the review MUST NOT be seen again before it closes. If another screen came over it meanwhile, it is not closed, and is found again as it was. The place of the cards is forgotten as soon as the answer is there: nothing done during the moment can undo the completion. It MUST NOT take a touch while the ink spreads: a second tap on « Terminer la revue » would close it unseen. Its time SHALL be counted by the clock, and only while the app is in front: put aside, the moment is still there when it comes back. Without a hundred, or from a server that does not answer any, the review closes at once (RG-153, RG-71, RG-148, ADR-0051).

#### Scenario: The ink says the hundred, then the review closes
- **GIVEN** a review on its last page, and a server that answers `hundred` 100
- **WHEN** « Terminer la revue » is pressed, and nothing touched since
- **THEN** the ink spreads from the middle over the whole screen, « Cent. » and « Cent choses que tu n'as plus besoin de retenir. » are read on it, the clock is ivory, and Aujourd'hui is shown after five seconds, the moment gone

#### Scenario: The review is not seen again once the ink is there
- **GIVEN** a review completed from its first card, from the night, then from its list, with then without reduced motion
- **WHEN** a completion is answered 100, and the moment goes to its end
- **THEN** from when the ink is in place until Aujourd'hui is shown, neither a card, « Tout est vu », the title nor « Terminer » is there, the whole screen is ink, and the clock is ivory

#### Scenario: A touch closes the moment
- **GIVEN** the moment shown over the list of a review, the ink in place
- **WHEN** the screen is touched anywhere
- **THEN** the moment fades and Aujourd'hui is shown, once

#### Scenario: A second tap on Terminer la revue does not close the moment
- **WHEN** « Terminer la revue » is pressed, answered 100, and the screen touched again while the ink spreads
- **THEN** the moment goes on, and « Cent. » is shown

#### Scenario: Without a hundred the review closes at once
- **WHEN** a review is completed with an answer whose `hundred` is null, then another with an answer that has no `hundred`, as from an older server
- **THEN** each time Aujourd'hui is shown at once, without any ink

#### Scenario: A moment put aside is still there
- **GIVEN** the moment just shown
- **WHEN** the app is put in the background for a minute, then comes back
- **THEN** « Cent. » is still shown, and the review closes by itself a few seconds later

### Requirement: The app keeps the name of a completion until its answer is shown
The app SHALL name every completion it sends, and keep that name, whatever review it completes, until it has shown the hundred answered or was answered none; it SHALL then draw another one. An answer that comes once the review is no longer the screen shown SHALL show nothing and keep the name, as long as the app runs (RG-153, RG-71).

#### Scenario: A hundred lost on its way is shown at the next try
- **GIVEN** a server that does not answer the first completion, then answers 100
- **WHEN** « Terminer » is pressed, « Annuler », then « Terminer » again, and later the next review is completed
- **THEN** the first two completions had the same name, the moment was shown once, and the third had another name

#### Scenario: A review left before its answer keeps its hundred
- **GIVEN** « Terminer » pressed, and the review left before the server answers 100
- **WHEN** the answer comes, then the review is opened again and completed, answered 100
- **THEN** nothing was shown over Aujourd'hui, both completions had the same name, and the moment is shown at the second

### Requirement: The hundreds are written in words
The hundred SHALL be written in words up to nine thousand nine hundred, as French spells them, in figures beyond, and the sentence under it SHALL begin with the same words (RG-153).

#### Scenario: The hundreds are spelled as French does
- **WHEN** 100, 200, 900, 1000, 1100, 2000, 2300 and 10000 are written
- **THEN** they are « Cent », « Deux cents », « Neuf cents », « Mille », « Mille cent », « Deux mille », « Deux mille trois cents » and « 10 000 », each followed by « . », then by « choses que tu n'as plus besoin de retenir. »

### Requirement: The moment is for everyone
With reduced motion the ink SHALL be there in a fade, with the whole text and the mascot still, the clock turning ivory with it, and not take a touch in its first half second; it lasts as long. At the standard text sizes, « retenir. » MUST NOT be left alone on the last line of the sentence; with reduced motion, on two lines. With VoiceOver on, the moment SHALL be there at once, be one element that says the hundred and its sentence, take the focus, answer from the start, and stay until it is closed, by a double tap or by the gesture that goes back: a time would cut it. At the accessibility text sizes the text SHALL come alone and whole. At any size, a text taller than the screen SHALL scroll, and the moment then stay until it is touched. The night under the ink SHALL rest, and the mascot and its bubbles be taken away once it is across (RG-153, ADR-0051).

#### Scenario: With reduced motion the ink and its text are there at once
- **GIVEN** iOS set to reduce motion
- **WHEN** a completion is answered 100, and the screen touched at once, then a second later
- **THEN** the ink, both texts and the mascot are there from the first drawing, nothing moves, and only the second touch closes the moment

#### Scenario: « retenir. » is not left alone on the last line
- **GIVEN** the sentence of a hundred at the standard text size, on two lines whose last one would be « retenir. »
- **WHEN** iOS has measured its words
- **THEN** it is still on two lines, about as long, and no word enters a second time

#### Scenario: VoiceOver reads the moment and closes it
- **GIVEN** VoiceOver on
- **WHEN** a completion is answered 100, a minute goes by, then the moment is closed by the gesture that goes back
- **THEN** « Cent. Cent choses que tu n'as plus besoin de retenir. » had the focus, was the only element, was still there after the minute, and Aujourd'hui is shown

#### Scenario: The largest texts are whole
- **WHEN** the moment of 2300 is shown at the largest accessibility text size, on a small screen
- **THEN** no line is limited, the whole of it can be scrolled to, it is still there a minute later and closes under a touch, and the mascot is not there

#### Scenario: The ink is seen over the night and read
- **WHEN** the edge of the ink is compared to the ink and to each colour of the night, and what is written to the ink, in both themes
- **THEN** the edge keeps 3:1 at least, and the texts 4.5:1

#### Scenario: The night rests under the ink, and little moves over it
- **GIVEN** the moment over the night
- **WHEN** what moves by itself is counted once the ink covers the screen, then once the mascot is across
- **THEN** nothing of the night moves, the mascot and its bubbles are 18 views at most, then are gone
