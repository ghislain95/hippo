## MODIFIED Requirements

### Requirement: Going to the background stops the sync without reporting offline
When the app goes to the background, the running sync SHALL be cancelled: what it applied stays, its state SHALL NOT become offline, and coming back to the foreground SHALL start a new sync (ADR-0018). A sync asked by the background task of the morning notification runs in the background and SHALL be cancelled only when iOS ends the task (RG-135).

#### Scenario: A sync cancelled by the background is not offline
- **GIVEN** a copy last synced at 2026-12-01 18:04 UTC, and a sync whose page has not been answered
- **WHEN** the app goes to the background
- **THEN** the request is cancelled, and the state is not offline: it is up to date since 2026-12-01 18:04 UTC

#### Scenario: The end of the background task cancels its sync
- **GIVEN** the background task running, its sync waiting for a page
- **WHEN** iOS ends the task
- **THEN** the request is cancelled, and what the sync applied stays

### Requirement: The app syncs when it opens, comes back to the foreground, or is asked to
The app SHALL request a sync when it starts, each time it comes back to the foreground, when a screen asks for one (pull to refresh), and when iOS runs the background task of the morning notification; it SHALL NOT sync on a timer of its own (ADR-0018, RG-135). An app that iOS started in the background SHALL sync when it first comes to the foreground.

#### Scenario: The app syncs when it starts and when it comes back to the foreground
- **WHEN** the app starts, goes to the background, then comes back to the foreground
- **THEN** two syncs were requested, one at the start and one at the return

#### Scenario: A screen can ask for a sync
- **GIVEN** the app started and synced
- **WHEN** a screen asks for a sync
- **THEN** one more sync is sent

#### Scenario: An app started in the background syncs when it is opened
- **GIVEN** the app started by iOS in the background, its sync at the start ended
- **WHEN** the app comes to the foreground
- **THEN** one more sync is sent
