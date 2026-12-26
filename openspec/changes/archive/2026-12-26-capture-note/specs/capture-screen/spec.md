# capture-screen Delta

## ADDED Requirements

### Requirement: Four starters help to write the capture note
Under « Note (facultative) », « Lien » and « Image » SHALL offer « Cherche… », « Compare avec… », « Surtout… » and « Sans… ». Touching one SHALL add « Cherche », « Compare avec », « Surtout » or « Sans » and a space at the end of the note, on a new line when it holds a text already, and put the cursor there; the note stays free. The starters SHALL be hidden while « Privé » is on, nothing of the note being taken away. The empty field SHALL ask why the item is kept, and say that the AI takes the note into account only while « Privé » is off. « Note » SHALL offer none (RG-03, RG-07, RG-12, RG-158).

#### Scenario: A starter begins the note
- **GIVEN** the form of a link with an empty note
- **WHEN** « Compare avec… » is pressed
- **THEN** the note is « Compare avec », then a space, and its field has the focus

#### Scenario: A starter goes on a new line
- **GIVEN** the form of an image with the note « pour le salon »
- **WHEN** « Cherche… » is pressed
- **THEN** the note is « pour le salon », a line break, « Cherche », then a space

#### Scenario: A private capture offers no starter
- **GIVEN** the form of a link with the note « Cherche le prix »
- **WHEN** « Privé » is switched on, then off
- **THEN** the starters are hidden, then shown, and the note is unchanged; the empty field says that the AI takes the note into account only while the starters show

#### Scenario: A note offers no starter
- **WHEN** « Note » is chosen
- **THEN** no starter is shown

#### Scenario: Each starter that asks is a request for Hippo
- **GIVEN** a link analysed with a note begun by « Cherche… », and one by « Compare avec… », each followed by « Parlotte »
- **WHEN** each response gives the request that the note asks
- **THEN** each request is kept
