## MODIFIED Requirements

### Requirement: Terminer completes the review with the date it was answered
« Terminer » SHALL be offered in the header whenever a review is shown, and, as « Terminer la revue », on the last page of the cards and below the items of the list, without confirmation. It SHALL complete the whole review, the cards not seen included: it SHALL send `POST /api/review/done` with the `reviewed_until` of the review shown, exactly as answered, never the phone's clock nor a value read from the copy; once answered `200`, the app SHALL request a sync and go back to Aujourd'hui, at once, or after the moment of the hundred it was answered (`hundredth-item`). Untreated proposals are left as they are (RG-71, RG-73, RG-148, RG-153).

#### Scenario: Terminer sends the date the review answered
- **GIVEN** a review answering two items with `reviewed_until` `2026-12-07T02:01:00.1Z`, the first card shown, and the phone's clock at 09:41
- **WHEN** « Terminer » in the header is pressed and the server answers `200`
- **THEN** the server received `POST /api/review/done` with the body `{"reviewed_until":"2026-12-07T02:01:00.1Z"}`, no confirmation was asked, one sync was requested, and Aujourd'hui is shown

#### Scenario: Terminer la revue below the items does the same
- **GIVEN** the list of a review with `reviewed_until` `2026-12-07T02:01:00.1Z`
- **WHEN** « Terminer la revue » below the items is pressed and the server answers `200`
- **THEN** the server received the same body and Aujourd'hui is shown

#### Scenario: Terminer la revue on the last page does the same
- **GIVEN** a review with `reviewed_until` `2026-12-07T02:01:00.1Z`, every card passed
- **WHEN** « Terminer la revue » is pressed on the last page and the server answers `200`
- **THEN** the server received one completion, with the same body, and Aujourd'hui is shown

#### Scenario: Terminer leaves untreated proposals untouched
- **GIVEN** a review answering the proposed category Kubernetes, left untreated
- **WHEN** « Terminer » is pressed and the server answers `200`
- **THEN** the server received the completion only, and no write on Kubernetes

#### Scenario: The block disappears once the sync brings the new review date
- **GIVEN** a copy whose review date is before an item's analysis, and the review screen opened from « Faire la revue »
- **WHEN** « Terminer » is pressed, the server answers `200`, and the sync after it answers one empty page with the new `last_review_at`
- **THEN** Aujourd'hui is shown, and its scene no longer says « Revue de la nuit »

#### Scenario: An item analysed during the review keeps the block
- **GIVEN** a review read with `reviewed_until` 02:01, then an item analysed at 09:00 received by a sync
- **WHEN** « Terminer » is pressed and the sync after it brings `last_review_at` 02:01
- **THEN** the scene of Aujourd'hui says « Revue de la nuit » and « J'ai rangé 1 élément. »

#### Scenario: A review without any date goes back without sending
- **GIVEN** a review answering no item, a proposed type, and `reviewed_until` null
- **WHEN** « Terminer » is pressed
- **THEN** nothing is sent, one sync was requested, and Aujourd'hui is shown
