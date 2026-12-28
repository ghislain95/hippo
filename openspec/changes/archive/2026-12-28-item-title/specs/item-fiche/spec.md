## ADDED Requirements

### Requirement: The title is changed from the fiche
Touching the title of a fiche SHALL lift it from the page, the rest of the fiche faded, with « Modifier » beside it and, when it is the user's, the title Hippo had written and « Remettre »; touching elsewhere SHALL put it back. « Modifier » SHALL make it a field, at its place, with « Annuler » and « C'est bon » above the keyboard. « C'est bon », or the return key, SHALL keep a title that is not blank, with or without network. « Modifier le titre », in the menu of the fiche, SHALL open the field directly. A long press SHALL still select the text of the title (RG-102, RG-163).

#### Scenario: The title is touched, then changed
- **GIVEN** an open fiche
- **WHEN** the user touches its title, then « Modifier », writes another one and presses « C'est bon »
- **THEN** the fiche shows the new title, the layer is gone, and the write is in the queue

#### Scenario: Touching elsewhere changes nothing
- **GIVEN** a title lifted
- **WHEN** the user touches beside it
- **THEN** the title is back in the fiche and nothing is written

#### Scenario: A blank title cannot be kept
- **GIVEN** the title being written
- **WHEN** its field is emptied
- **THEN** « C'est bon » is disabled, and the return key keeps nothing

#### Scenario: Leaving with words not kept asks first
- **GIVEN** the title being written, its words changed
- **WHEN** the user presses « Annuler » or goes back
- **THEN** the app asks before dropping them; unchanged words are dropped without asking

#### Scenario: The menu opens the field
- **GIVEN** an open fiche
- **WHEN** the user chooses « Modifier le titre » in its menu
- **THEN** the field is there, with the title in it

#### Scenario: A title that could not be kept is not lost
- **GIVEN** a copy that cannot be written
- **WHEN** the user presses « C'est bon »
- **THEN** the app says that it was not kept, and the field still holds the words

#### Scenario: Words typed outlive what they are written over
- **GIVEN** the title being written, its words changed
- **WHEN** the copy does not answer for a moment, or the item is deleted from the other iPhone
- **THEN** the field still holds the words, and « C'est bon » keeps them or says that it could not

### Requirement: A title of the user says so
Under a title the user changed, the fiche SHALL show « Modifié par toi », which lifts the title as touching it does, the one Hippo had written and « Remettre » beside it; a stroke of ink SHALL mark it in the margin. Under a title of Hippo, nothing SHALL be added (RG-145, RG-163).

#### Scenario: The title of Hippo is one touch away
- **GIVEN** a fiche whose title the user changed
- **WHEN** the user touches « Modifié par toi », then « Remettre »
- **THEN** Hippo's title was shown, then is the title of the fiche, and « Modifié par toi » is gone

#### Scenario: A title of Hippo has no mark
- **GIVEN** a fiche whose title nobody changed
- **WHEN** it is opened
- **THEN** neither « Modifié par toi » nor a stroke is beside its title

### Requirement: Changing a title is alive, and calm when asked
The title SHALL lift from its very place and go back to it. While it is written, the mascot SHALL look over the bar, and SHALL jump once the title is kept; the stroke in the margin SHALL then be drawn once. With reduced motion, neither the mascot nor the drawing SHALL be there, and the field and the bar SHALL be at their place at once; at the accessibility text sizes, the mascot SHALL NOT come (ADR-0051).

#### Scenario: The stroke is drawn once
- **GIVEN** a title just changed, its stroke drawn
- **WHEN** the fiche is left, then opened again
- **THEN** the stroke is there from the start, without being drawn

#### Scenario: Reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** the title is changed
- **THEN** the field, the bar and the stroke are there at once, and no mascot comes

#### Scenario: VoiceOver changes the title
- **GIVEN** VoiceOver on, its focus on the title
- **WHEN** the action « Modifier le titre » is chosen
- **THEN** the field has the focus, what is under the layer is not read, and the title kept is announced
