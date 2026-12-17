# today Delta

Further terms used below: the **edition block** is what Aujourd'hui shows of the editions, specified in `edition-screen`; an edition is **to read** when it holds an event and is not read.

## ADDED Requirements

### Requirement: The review of the night holds on one line
The « Revue de la nuit » block SHALL show its title and its counts side by side, on one line when they fit, the counts passing under the title otherwise; none SHALL ever be cut: at the accessibility sizes, the moon of the block SHALL give them its width (RG-70).

#### Scenario: The review is one row with its whole text
- **GIVEN** a copy with six items analysed since the review date, a proposed category and a proposed type
- **WHEN** Aujourd'hui is shown at the standard text size, then at an accessibility size
- **THEN** the title and « 6 éléments rangés · 1 catégorie et 1 type proposés » are in one row that may wrap, both visible and without a limit of lines, the moon beside them at the standard size only

### Requirement: The edition comes between the review and what there is to read
The edition block SHALL be under « Revue de la nuit » and above « Reprendre la lecture » and « À lire », whatever its state; it SHALL never hide nor change the other blocks (RG-100, RG-101, RG-122).

#### Scenario: Aujourd'hui is in order
- **GIVEN** a copy with a link to send, an item analysed since the review, an edition to read, an item in progress and an item to read
- **WHEN** Aujourd'hui is shown
- **THEN** « À envoyer », « Revue de la nuit », « L'édition du matin », « Reprendre la lecture » and « À lire » are shown in this order

## MODIFIED Requirements

### Requirement: Nothing to read is said without filling
With a copy and neither « Reprendre la lecture », « À lire » nor an edition to read, Aujourd'hui SHALL show « Rien à lire » and « Partage un lien, un texte ou une image depuis n'importe quelle appli. Hippo le range dans la nuit. », below the « Revue de la nuit » and edition blocks when they are shown (RG-01, RG-100, RG-122).

#### Scenario: Nothing to read
- **GIVEN** a copy synced without any item
- **WHEN** Aujourd'hui is shown
- **THEN** « Rien à lire » and the capture explanation are visible

#### Scenario: Nothing to read under the review block
- **GIVEN** a copy whose only item is read and was analysed since the review date
- **WHEN** Aujourd'hui is shown
- **THEN** the « Revue de la nuit » block is visible, then « Rien à lire »

#### Scenario: An edition to read is something to read
- **GIVEN** a copy without any item, and the edition of the day with one event
- **WHEN** Aujourd'hui is shown, then « J'ai terminé » is pressed
- **THEN** « Rien à lire » was absent, then is visible under the folded edition
