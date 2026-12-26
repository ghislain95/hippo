# share-extension Delta

## ADDED Requirements

### Requirement: Four starters help to write the capture note of a share
Under the capture note of a link or an image, the form SHALL offer « Cherche… », « Compare avec… », « Surtout… » and « Sans… ». Touching one SHALL add its words and a space at the end of the note, on a new line when it holds a text, prefilled or not. They SHALL NOT be offered for a note, while « Privé » is on, nor once the form is frozen by the first send (RG-01, RG-03, RG-07, RG-12, RG-158).

#### Scenario: A starter begins an empty note
- **GIVEN** a shared link without a text
- **WHEN** « Cherche… » is touched
- **THEN** the capture note is « Cherche », then a space

#### Scenario: A starter leaves the prefilled text whole
- **GIVEN** a link shared with the text « Trouve le meilleur NAS »
- **WHEN** « Sans… » is touched
- **THEN** the capture note is « Trouve le meilleur NAS », a line break, « Sans », then a space

#### Scenario: Neither a note nor a private capture offers a starter
- **WHEN** a text alone is shared, then a link whose « Privé » is switched on
- **THEN** neither form offers a starter, and the note of the link is unchanged

#### Scenario: A frozen form adds nothing
- **GIVEN** a form after its first send
- **WHEN** a starter is asked
- **THEN** the capture note and the request are unchanged
