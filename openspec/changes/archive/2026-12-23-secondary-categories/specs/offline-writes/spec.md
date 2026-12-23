## MODIFIED Requirements

### Requirement: Each field is sent alone, the last write of a field winning
Each pending write of the pin, the annotations, the type, the category or the tags SHALL be sent as its own `PATCH /api/items/{id}` carrying that field only, the category being the main one and the others, always sent together; a new write of the same field of the same item SHALL replace the pending one (RG-50, RG-60, RG-102, ADR-0018).

#### Scenario: Two fields are sent as two requests
- **GIVEN** an item pinned and annotated without network
- **WHEN** the server answers again and a sync succeeds
- **THEN** the server received `{"is_pinned":true}` then `{"annotations":"…"}`, in two requests

#### Scenario: For one field the last write wins
- **GIVEN** an item pinned, unpinned, then pinned again without network
- **WHEN** the server answers again and a sync succeeds
- **THEN** the server received one request, `{"is_pinned":true}`

#### Scenario: The main category and the others are one write
- **GIVEN** an item in IA filed without network in Dev, then given Infra as another category, then filed in Cuisine without any other
- **WHEN** the server answers again and a sync succeeds
- **THEN** the server received one request, `{"category_id":<Cuisine>,"secondary_category_ids":[]}`

### Requirement: The writes are replayed in the order they were made
The replay SHALL send the pending writes of an item in the order they were made, a replaced write taking the place of its last change; writes of different items keep no order between them (RG-102).

#### Scenario: Writes are replayed in their order
- **GIVEN** an item whose category, then pin, then category again were written without network
- **WHEN** the server answers again and a sync succeeds
- **THEN** the server received `{"is_pinned":…}` then `{"category_id":<the second category>,"secondary_category_ids":[]}`
