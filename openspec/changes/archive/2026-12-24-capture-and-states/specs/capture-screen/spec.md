# Delta for capture-screen

## ADDED Requirements

### Requirement: What became of a capture is said once the sheet is closed
Once « Enregistrer » has closed the sheet, the app SHALL say, above the tabs and to VoiceOver, what became of the capture: « Enregistré. Hippo le range dans la nuit. » when the server accepted it, « Enregistré. Privé : il attend dans À trier. » when it is private, « Hippo a refusé cette capture. La raison est dans « À envoyer ». » when it was refused. Without an answer 1.5 seconds after it was kept, it SHALL say « Envoi en cours… » while the capture is being sent, « Gardé sur l'iPhone. Il partira dès que possible. » when it is not, and nothing when it was taken back. It MUST NOT say that Hippo has a capture the server has not accepted. After « Envoi en cours… », a refusal of that sending SHALL be said by its message, its end without an answer SHALL be said by « Gardé sur l'iPhone. Il partira dès que possible. », and an acceptance SHALL add nothing. A link answered as already in Hippo SHALL be said by « Déjà dans Hippo » alone, and a sending made later SHALL NOT be said again. A touch on the message SHALL close it (RG-01, RG-04, RG-06, RG-12).

#### Scenario: A capture the server accepts is said
- **GIVEN** a server that accepts captures
- **WHEN** a link is saved
- **THEN** « Enregistré. Hippo le range dans la nuit. » is shown once and announced, after the sheet is closed

#### Scenario: A private capture is said without the filing of the night
- **GIVEN** a server that accepts captures
- **WHEN** a note is saved with « Privé » on
- **THEN** « Enregistré. Privé : il attend dans À trier. » is shown, and « Hippo le range dans la nuit » is not

#### Scenario: A capture without answer is said kept on the iPhone
- **GIVEN** a server out of reach
- **WHEN** a link is saved, and the server answers one minute later
- **THEN** « Gardé sur l'iPhone. Il partira dès que possible. » was shown 1.5 seconds after it was kept, and nothing more is said once it is sent

#### Scenario: A photo still being sent is said so
- **GIVEN** a server that takes three seconds to accept a photo
- **WHEN** a photo is saved
- **THEN** « Envoi en cours… » is shown 1.5 seconds after it was kept, « Gardé sur l'iPhone » is not, and nothing more is said once it is accepted

#### Scenario: A photo refused after a while sends to its reason
- **GIVEN** a server that takes three seconds to refuse a photo with `413`
- **WHEN** a photo is saved
- **THEN** « Envoi en cours… » is shown, then « Hippo a refusé cette capture. La raison est dans « À envoyer ». »

#### Scenario: A sending that ends without answer is said kept on the iPhone
- **GIVEN** a server that does not answer
- **WHEN** a link is saved, its request is given up 15 seconds later, and the server accepts the next one
- **THEN** « Envoi en cours… » is shown 1.5 seconds after it was kept, then « Gardé sur l'iPhone. Il partira dès que possible. » once the request is given up, and nothing more is said

#### Scenario: A capture taken back at once is not said kept
- **GIVEN** a server out of reach
- **WHEN** a link is saved, then taken back from « À envoyer » one second later
- **THEN** nothing is said of it

#### Scenario: A refused capture sends to its reason
- **GIVEN** a server that refuses captures with `400`
- **WHEN** a link is saved
- **THEN** « Hippo a refusé cette capture. La raison est dans « À envoyer ». » is shown, and the block shows the reason

#### Scenario: A duplicate has one message only
- **GIVEN** a copy holding the item of `https://example.com/a`, and a server that answers `200` with it
- **WHEN** that link is saved
- **THEN** « Déjà dans Hippo » is shown, and « Enregistré » is not

#### Scenario: Two captures in a row have each their message
- **GIVEN** a server that accepts captures
- **WHEN** a link is saved, then a private note
- **THEN** the message of the note takes the place of the one of the link

### Requirement: The photo chosen is shown whole
« Image » SHALL show the whole photo chosen, never cropped, above « Image · <format> · <size> », so that a wrong choice is seen before « Enregistrer »; the photo SHALL be hidden from VoiceOver, which reads its format and its size (RG-01, RG-38).

#### Scenario: A tall screenshot is seen whole
- **WHEN** a PNG image three times taller than wide is chosen
- **THEN** it is shown whole, above « Image · PNG » and its size, and VoiceOver reads the format and the size only
