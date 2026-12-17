## MODIFIED Requirements

### Requirement: The capture note, privacy and source are recorded
A link capture SHALL store its `user_note` as the capture note, its `is_private` flag (`false` when absent) and its `source` (`share` when absent, otherwise `share`, `manual`, or `rss` for an article kept from an edition). The source `rss` SHALL be refused for a note and for an image (RG-03, RG-10, RG-125).

#### Scenario: Capture with a note, private, from the app
- **WHEN** the user captures `{"url": "https://example.com/a", "user_note": "for the trip", "is_private": true, "source": "manual"}`
- **THEN** the answer is `201` with `user_note` `for the trip`, `is_private` true and `source` `manual`

#### Scenario: Defaults of a bare capture
- **WHEN** the user captures `{"url": "https://example.com/a"}`
- **THEN** the item has `user_note` null, `is_private` false and `source` `share`

#### Scenario: Unknown source is refused
- **WHEN** the user captures `{"url": "https://example.com/a", "source": "feed"}`
- **THEN** the answer is `400` with a problem of type `about:blank` and no item is created

#### Scenario: A note does not come from an edition
- **WHEN** the user captures `{"note": "milk", "source": "rss"}`
- **THEN** the answer is `400` with a problem of type `about:blank` and no item is created
