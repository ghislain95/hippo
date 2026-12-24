# Delta for follow-screens

## MODIFIED Requirements

### Requirement: The list of the followed events tells what moved
« Nouvelles suivies » SHALL show « N sur 10 au plus. Pas de notification. », then « Suivies »: those with a step of the edition day first, then the latest step first, each with its title and « Du nouveau ce matin », « Rien de nouveau depuis hier », or « Rien de nouveau depuis le D » with « s'arrête seule le D' » once two mornings are quiet; a follow whose only step is of the edition day, or that the copy does not hold yet, says « Dès la prochaine édition », ranked by the day of its last step; then « Arrêtées », the latest stopped first, with « Sans nouvelle pendant 14 jours » or « Arrêtée le D », and « effacée le D' », 30 days after the stop. Each row SHALL open its thread. A follow waiting in the queue SHALL be listed with « Sur cet iPhone. Partira au retour du réseau. ». Without any: « Aucune nouvelle suivie » and « Ouvre un événement de l'édition et touche « Suivre ». » (RG-97, RG-128).

#### Scenario: The list tells each state
- **GIVEN** on 17 December 2026 a follow with a step of that day, one quiet since 12 December with 5 quiet mornings, one quiet since 16 December, and one stopped by itself on 10 December
- **WHEN** the list is shown without network
- **THEN** « 3 sur 10 au plus. Pas de notification. », then « Du nouveau ce matin », « Rien de nouveau depuis hier », « Rien de nouveau depuis le 12 décembre · s'arrête seule le 26 », in this order, then « Sans nouvelle pendant 14 jours · effacée le 9 janvier »

#### Scenario: A follow made this morning waits for the next edition
- **GIVEN** on 17 December 2026 a follow with a step of that day, one made that morning from the edition of that day, and one quiet since 16 December
- **WHEN** the list is shown
- **THEN** « Du nouveau ce matin », « Dès la prochaine édition » and « Rien de nouveau depuis hier » come in this order

#### Scenario: An empty list says how to follow
- **GIVEN** a copy without follows, and one creation refused
- **WHEN** the list is shown
- **THEN** « Aucune nouvelle suivie » and « Ouvre un événement de l'édition et touche « Suivre ». » are visible
