## MODIFIED Requirements

### Requirement: The block lists the captures to send
The block SHALL show « À envoyer » with the number of captures to send, then one line each in the order they were made: the URL without its scheme, the first non-empty line of a note, or « Image · <format> · <size> »; then its state: « Pas encore envoyée · <time> », « Envoi… », « Envoyée », or « Refusée : » and the server's detail; a private capture SHALL say « Privée ». A news item kept from an edition that the copy still holds is told by its event instead, unless it was refused. Without any capture to show it MUST be absent (RG-06, RG-11, RG-125).

#### Scenario: Captures made without network are listed
- **GIVEN** a server that does not answer, a link captured at 9:38, then a private note at 9:40
- **WHEN** Aujourd'hui is shown
- **THEN** « À envoyer · 2 » is shown, the link without `https://` and « Pas encore envoyée · 09:38 », then the first line of the note, « Privée » and « pas encore envoyée · 09:40 »

#### Scenario: A capture being sent says so
- **GIVEN** a server that has received a capture and not answered yet
- **WHEN** the block is shown
- **THEN** its line says « Envoi… »

#### Scenario: No capture to send, no block
- **GIVEN** a queue without any capture
- **WHEN** Aujourd'hui, then the library, is shown
- **THEN** « À envoyer » is not visible

#### Scenario: A kept news item is told by its event, not by the block
- **GIVEN** a server that does not answer, and an article of the edition of the day kept
- **WHEN** Aujourd'hui is shown, then shown again once the copy holds that edition no more
- **THEN** « À envoyer » was absent, then shows the link of the article
