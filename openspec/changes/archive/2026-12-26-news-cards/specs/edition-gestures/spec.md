## MODIFIED Requirements

### Requirement: Each action says what it did, with « Annuler »
After an action, a message SHALL say what it did, above the tab bar or, on the screen of an event, above its floating bar (`floating-bars`), with « Annuler », for 5 seconds, or 10 while VoiceOver runs, and SHALL be announced: « Lue. », « Non lue. », « Gardée : <média>, fiche la nuit prochaine. », « Gardée : <média>, sans fiche. », or, without network, « Gardée : <média>, avec sa fiche. Partira au retour du réseau. » and « Gardée : <média>, sans fiche. Partira au retour du réseau. », « Plus gardée. », « Suivie. », « Plus suivie. », « Écartée. Les prochaines éditions en tiendront compte. » for an event that can weigh, « Écartée. » for one that is followed or whose articles all refuse the AI. « Annuler » SHALL bring the event back to what it was before the action, but for a dismissal made on the cards, whose card « Annuler » brings back in front: it is read, as any card in front (RG-123, RG-125, RG-128, RG-133, RG-134).

#### Scenario: A dismissal is undone
- **GIVEN** an unread event
- **WHEN** it is dismissed by a swipe, then « Annuler » is pressed within 5 seconds
- **THEN** « Écartée. Les prochaines éditions en tiendront compte. » was shown, and the event is back at its place, unread and not dismissed

#### Scenario: A dismissal that cannot weigh says less
- **GIVEN** a next step of « Tu suis », and an event whose articles all refuse the AI
- **WHEN** each is dismissed by a swipe
- **THEN** « Écartée. » is shown each time, without « Les prochaines éditions en tiendront compte. »

#### Scenario: A keeping without network says so
- **GIVEN** the setting `{"right":"keep","left":"dismiss"}`, an event whose proposed article is of La Dune, another told only by Le Cap, which refuses the AI, and a server that does not answer
- **WHEN** the line of each is swiped to the right beyond a third
- **THEN** « Gardée : La Dune, avec sa fiche. Partira au retour du réseau. », then « Gardée : Le Cap, sans fiche. Partira au retour du réseau. » are shown, each with « Annuler »

#### Scenario: A follow is undone by stopping it
- **GIVEN** the setting `{"right":"follow","left":"dismiss"}`, and an event not followed
- **WHEN** its line is swiped to the right, then « Annuler » pressed
- **THEN** « Suivie. » was shown, and the event offers « Suivre » again

#### Scenario: The message goes away
- **GIVEN** an event marked read by a swipe
- **WHEN** 5 seconds pass
- **THEN** « Lue. » and « Annuler » are no longer shown, and the event is still read
