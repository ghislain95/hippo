# Spec Delta

## ADDED Requirements

### Requirement: A deleted item is never sent to the AI
No request of any batch SHALL contain an item deleted before the batch is sent, its id or any of its content. An item deleted after its items were submitted and before the batch is sent SHALL be left out of the send, and stay deleted; the batch is sent the same night with the other items only, or not at all when none is left. A deleted item SHALL never be put back in the queue (RG-79, RG-92).

#### Scenario: An item deleted after submission and before the send is left out of the send
- **GIVEN** two `extracted` public items selected and submitted by the pass, one of which is deleted before the batch is sent
- **WHEN** the pass sends its batch
- **THEN** the AI service receives a batch with only the other item's request, no byte of it contains the deleted item's id, title or content, the deleted item still answers `404`, and the other item is `submitted`

#### Scenario: When every item of the batch is deleted, nothing is sent
- **GIVEN** two `extracted` public items selected and submitted by the pass, both deleted before the batch is sent
- **WHEN** the pass is about to send its batch
- **THEN** the AI service receives nothing, the batch is `failed`, and both items still answer `404`

#### Scenario: A deleted item is not put back in the queue by a failed batch
- **GIVEN** a `submitted` item of the user deleted, in a batch the service then refuses
- **WHEN** the pass handles the refusal
- **THEN** the item still answers `404`, and the next nightly pass sends nothing for it
