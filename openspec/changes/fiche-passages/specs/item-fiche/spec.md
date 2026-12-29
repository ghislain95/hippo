## ADDED Requirements

### Requirement: Touching a passage lifts it with its actions
Pressing a passage of a fiche SHALL lift it over the page, which pales, with « Modifier », « Annoter », « Ajouter » and « Retirer »; pressing outside SHALL put it down, nothing changed. The long press SHALL stay the one of iOS, which selects and copies. The headings, the code, the links, the facts, the transcript, and what comes from the web, from another fiche, from a comparison or from the capture note SHALL NOT lift (RG-44, RG-164).

#### Scenario: Every passage of every type lifts
- **GIVEN** in turn the example fiche of each content type, with a free section where its template allows it
- **WHEN** each of its passages is pressed
- **THEN** each is lifted with its four actions, and nothing else of the fiche lifts

#### Scenario: A passage put down changes nothing
- **GIVEN** a passage lifted
- **WHEN** the page is pressed
- **THEN** the fiche is as it was, and nothing is written

#### Scenario: A fiche in the format of a former type is changed too
- **GIVEN** an item whose type was corrected after its analysis
- **WHEN** a passage of its fiche is pressed
- **THEN** it is lifted with its actions

### Requirement: A passage is changed and put back
« Modifier » SHALL open the whole text in place, the keyboard up; « C'est bon » SHALL keep it, with or without network, and show it at once with a stroke in the margin and « Modifié par toi ». « Annuler » SHALL ask first when words would be lost. A changed passage, once pressed, SHALL show what Hippo had written and offer « Remettre ». The return key SHALL break the line. The marks of bold and code SHALL be visible in the field only (RG-102, RG-145, RG-164).

#### Scenario: A passage is changed without network
- **GIVEN** a fiche open without network
- **WHEN** a passage is changed and « C'est bon » pressed
- **THEN** its new text and « Modifié par toi » are visible, and one write waits

#### Scenario: The text of Hippo is put back
- **GIVEN** a passage changed
- **WHEN** it is pressed, then « Remettre »
- **THEN** « Hippo avait écrit » had shown the text of Hippo, which is back in its place, without a mark

#### Scenario: An ingredient has two fields
- **GIVEN** the fiche of the `recipe` example
- **WHEN** « spaghetti » is changed to 250 g of linguine
- **THEN** « Quantité » and « Ingrédient » had held « 200 g » and « spaghetti », and the row reads linguine, 250 g

#### Scenario: Words written on a fiche replaced meanwhile are kept
- **GIVEN** a passage being written
- **WHEN** a sync brings another analysis, then « C'est bon » is pressed
- **THEN** the new fiche is shown, and the words are under « Noté par toi »

#### Scenario: A passage changed on the other iPhone while it is written
- **GIVEN** a passage being written
- **WHEN** a sync brings another text of the user for it, then « C'est bon » is pressed
- **THEN** the words just written are in the fiche, and the other ones under « Noté par toi »

#### Scenario: Words kept on a passage removed meanwhile are read
- **GIVEN** a passage being written
- **WHEN** a sync brings its removal, then « C'est bon » is pressed
- **THEN** the words are in the fiche, and « Passage retiré » is gone

### Requirement: A passage is annotated, and one is added
« Annoter » SHALL open an empty card under the passage; the annotation SHALL then be shown unfolded under it, as « Noté par toi ». « Ajouter » SHALL open an empty card under the passage, which says after what the text will come; the text SHALL then be a passage of the same kind right after it, whatever was already added there, with « Ajouté par toi ». Removing an annotation or an added passage SHALL say so with « Annuler », which brings it back (RG-145, RG-164).

#### Scenario: An annotation is read under its passage
- **WHEN** a passage is annotated, the fiche left, then opened again
- **THEN** the annotation is visible under its passage, without a press

#### Scenario: An added step takes its number
- **GIVEN** a recipe of three steps
- **WHEN** a step is added after the first
- **THEN** it is the second of four, with « Ajouté par toi »

#### Scenario: What is added comes right after the passage it was asked on
- **GIVEN** a step after which the user added two others
- **WHEN** a step is added after the one of Hippo, then one after the first that was added
- **THEN** each is right after the step it was asked on, and its card had said « Après : » with this step

#### Scenario: A removed annotation comes back
- **GIVEN** an annotated passage
- **WHEN** its annotation is removed, then « Annuler » pressed
- **THEN** the annotation is under its passage again, whole

#### Scenario: « Annuler » that cannot be kept offers the words again
- **GIVEN** an annotation removed, and an iPhone that cannot write
- **WHEN** « Annuler » is pressed
- **THEN** « Enregistrement impossible » says so, then the message is there again with « Annuler »

### Requirement: A removed passage leaves a line that puts it back
« Retirer » SHALL replace the passage by the line « Passage retiré », with « Remettre », without a question; a section SHALL stay while one of its passages can be put back (RG-164).

#### Scenario: A passage is removed, then put back
- **GIVEN** a passage changed, then removed
- **WHEN** « Remettre » is pressed on « Passage retiré »
- **THEN** the passage is back as the user had changed it

#### Scenario: A section of which everything was removed
- **GIVEN** the `tip` example, whose warnings are all removed
- **WHEN** the fiche is shown
- **THEN** the title of the section is visible with one line « Passage retiré » for each

### Requirement: What the user wrote on a former fiche is under « Noté par toi »
After an analysis replaced the fiche, each passage that its user had changed, annotated or added SHALL be shown at the bottom of the fiche, under « Noté par toi », after the annotations: « À la place de : » or « À propos de : » with what Hippo had written, or « Ajouté par toi », then the words of the user. Each SHALL lift with « Modifier » and « Supprimer ». The new fiche SHALL be shown as Hippo wrote it, with the title of the user (RG-61, RG-163, RG-165).

#### Scenario: The words go down after a reanalysis
- **GIVEN** a fiche with a title of the user, a passage changed, one annotated, one added and one removed
- **WHEN** a sync brings another analysis
- **THEN** the title is unchanged, the fiche has no mark, and the first three are under « Noté par toi », each with what it was about

#### Scenario: Words of a former fiche are changed, then deleted
- **GIVEN** a passage gone down
- **WHEN** it is changed, then deleted
- **THEN** its new words were shown in its place, then « Annuler » offered, and it is gone

#### Scenario: Two versions of one passage are both kept
- **GIVEN** the same passage changed on two iPhones without network
- **WHEN** both have synced
- **THEN** both show the last one received in the fiche, and the other under « Noté par toi »

#### Scenario: A fiche that cannot be drawn keeps the words
- **GIVEN** a fiche of an unknown format, on which the user had written
- **WHEN** it is opened
- **THEN** the words are under « Noté par toi »

### Requirement: The fiche says how much of it is from its user
The line « Écrit par l'IA d'après … » SHALL be followed by the number of passages of the fiche that its user changed, annotated or added, « 1 passage de toi » or « 3 passages de toi », and by nothing without any. The question asked before « Réanalyser maintenant » SHALL say how many go down under « Noté par toi » (RG-36, RG-145, RG-165).

#### Scenario: The line counts the passages of the user
- **GIVEN** a link with a passage both changed and annotated, one added and one removed
- **WHEN** its fiche is opened
- **THEN** « Écrit par l'IA d'après la page · 2 passages de toi » is visible

#### Scenario: The question says what goes down
- **GIVEN** the same fiche
- **WHEN** « Réanalyser maintenant » is chosen
- **THEN** the question also says « Tes 2 passages descendent dans « Noté par toi ». »

### Requirement: Every action on a passage has a second way
The ⋯ menu of a fiche that has a passage SHALL offer « Modifier un passage », which lifts the first one on the screen. For VoiceOver, each passage SHALL carry its actions, and the focus SHALL come back to it once one is done. At the accessibility text sizes the actions SHALL be whole, on several rows. With reduced motion nothing SHALL move nor grow (RG-164, ADR-0051).

#### Scenario: The menu lifts the first passage on the screen
- **GIVEN** a fiche scrolled to its last section
- **WHEN** « Modifier un passage » is chosen
- **THEN** the first passage of what is visible is lifted

#### Scenario: VoiceOver does without the touch
- **WHEN** the action « Retirer » of a passage is asked by VoiceOver
- **THEN** « Passage retiré » is announced, with « Remettre » as an action

#### Scenario: Reduced motion moves nothing
- **GIVEN** an iPhone with reduced motion
- **WHEN** a passage is lifted, changed and kept
- **THEN** the texts change by opacity only

### Requirement: Lifting a passage draws nothing else again
Lifting or writing a passage SHALL draw neither the other passages nor the templates again, whatever the length of the fiche.

#### Scenario: A long fiche stays still
- **GIVEN** a fiche of one hundred passages
- **WHEN** one is lifted, typed in, then put down
- **THEN** no other passage was drawn again

## MODIFIED Requirements

### Requirement: An ingredient is ticked while the fiche is open
Pressing the circle of an ingredient SHALL tick it, shown checked and struck through, and pressing it again SHALL untick it, its words being a passage that lifts (RG-164); ticks SHALL last while the fiche stays open, the app in the background included, SHALL never be sent to the server nor written to the copy or the queue, and SHALL be gone when the fiche is opened again (RG-44, decided by Ghislain on 7 December 2026, the circle on 28 December 2026).

#### Scenario: Pressing an ingredient ticks and unticks it
- **GIVEN** the fiche of the `recipe` example
- **WHEN** the circle of « spaghetti » is pressed, then pressed again
- **THEN** it is announced checked, then not checked, and no request was sent

#### Scenario: Ticks are forgotten when the fiche is left
- **GIVEN** the fiche of the `recipe` example with « spaghetti » ticked
- **WHEN** the fiche is left, then opened again
- **THEN** no ingredient is ticked

#### Scenario: A change keeps the ticks
- **GIVEN** the same fiche with « spaghetti » ticked, for « 3 personnes »
- **WHEN** another ingredient is changed, and one is added above « spaghetti »
- **THEN** « spaghetti » alone is ticked, and « 3 personnes » is still visible
