## ADDED Requirements

### Requirement: The words of the user name no fiche to compare
What the user wrote in the passages of a fiche SHALL NOT make it answer a requested comparison, since no comparison reads it; what the user changed or removed SHALL NOT prevent it either (RG-92, RG-158, RG-164).

#### Scenario: An annotation does not name a fiche
- **GIVEN** two public fiches annotated with « Parlotte », of which one says it in the text of Hippo too
- **WHEN** a request to compare with « Parlotte » is answered
- **THEN** the answer holds the second only
