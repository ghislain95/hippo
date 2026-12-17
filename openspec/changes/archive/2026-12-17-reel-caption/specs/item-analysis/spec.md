# Spec Delta

## ADDED Requirements

### Requirement: The digit of a numbered emoji is not a fact
When a fiche is checked against its source, the digit of one or two numbered emojis (`1️⃣`, `1️⃣2️⃣`) before any word of its line SHALL not count as a fact: it is the rank of a list item. Elsewhere in a line, or three in a row, it SHALL count. The figures written after it SHALL still count (RG-39, RG-104).

#### Scenario: A list numbered with emojis asks for no second pass
- **GIVEN** a link whose content is three lines starting with `1️⃣`, `2️⃣` and `3️⃣`, without any other figure, and a valid response whose fiche holds the three lines without their numbers
- **WHEN** the user analyses it now
- **THEN** the AI service received exactly one call

#### Scenario: A figure after a numbered emoji is still checked
- **GIVEN** a link whose content holds the line « 2️⃣ Ajoute 350 g de farine », and a valid response whose fiche does not hold 350
- **WHEN** the user analyses it now
- **THEN** a second call is made, and its missing passages hold « Ajoute 350 g de farine »
