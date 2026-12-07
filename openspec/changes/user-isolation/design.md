# Design

## Context

Isolation is proven route by route today (`internal/httpapi/isolation_test.go`: `TestReadRoutesIsolateUsers`, `TestWriteRoutesIsolateUsers`, `TestCategoryWritesIsolateUsers`, `TestTypeAndTagWritesIsolateUsers`, `TestExportIsolatesUsers`, the log tests; plus scenarios of each change: analyze, retry, review, stats). `operations_test.go` already reads the bundled contract to sweep every operation for the `501` check and the strict-body registry. Every operation is now implemented (E4-10). The test package runs its tests in parallel (`t.Parallel()`, PR #57), each with its own database, server, clock and logs.

## Goals / Non-Goals

**Goals**: one test that proves RG-90 for the whole API and fails when a new operation arrives without its proof. **Non-Goals**: see the proposal.

## Decisions

### D1. One table, keyed by operation id, read against the contract

`isolationSweep` (in `internal/httpapi/isolation_sweep_test.go`) maps every `operationId` to a list of calls: method, path built from the user's own identifiers, and, for operations with a path or body reference, the same call with the other user's identifier and its expected status. The test reads the operations of `api/openapi.bundled.gen.json` with the helper of `operations_test.go`, and fails on an operation without entry and on an entry without operation. `getHealth` has an entry with no user data (it answers without token).

*Alternative*: generate the calls from the contract alone. Rejected: valid bodies and the order of writes need hand-written knowledge; the table is short (26 operations).

### D2. Two rich libraries, each with its marker

The fixture writes, for each user, through the API where it can (capture of links, notes, images; corrections; reading; review) and through `storetest` for states the API cannot write directly (analysed, failed, submitted items; proposed category and type; costs): items at every status, private ones included, an image, a root and a subcategory, a proposed category, tags, a review completed, a batch and an immediate-analysis cost. Every text of a user carries the user's marker (`marker-pomme`, `marker-poire`), and their image bytes a marker too, so that a leak is found by a substring search in every answer, archive entries included.

### D3. The other user's state, read before and after

`stateOf(otherToken)` reads, as the other user: a full sync (every page, without token), `GET /api/stats`, `GET /api/review`, the lists of categories, content types and tags, every item by id, every image's bytes, and the export's entries (names and contents). It normalises what may legitimately change for the other user: the server's dates of shared content types, and the content types themselves (renamed, accepted or merged by the user, ADR-0022). The sweep compares the state before and after the whole sequence of calls; a difference fails with the operation that caused it (the state is read again after each write operation, so that the failing call is named).

### D3b. Order of the calls

Reads first, then writes, in an order where each write finds what it needs (an item to correct before deleting it; the analysis of a public item before retrying a failed one); each write targets the user's own identifiers once, then the other user's identifiers where the operation takes one. Destructive calls on the other user's identifiers are expected to fail (`404`, `400 unknown-category`, `400 unknown-tag`), so the other user's data stays.

### D4. What « reveals nothing » means

For every answer to the user: the body (JSON, problem, or zip entries read with `archive/zip`), and the headers (`Content-Disposition` included), must not contain the other user's marker, nor any identifier of the other user's items, images, categories and tags (collected from the other user's state). The shared content types are the named exception for type keys and names; their `item_count` must count the user's items only.

### D5. AI

The fixture wires the fake AI service of `analysistest`; after the sweep, the recorded bodies (batch and direct calls) hold no private item id and no marker of the other user.

### D6. Gaps

A failure of the sweep that reveals a real gap is fixed in the production code within this change, with its own scenario and test; the design records it. None is expected: each route already has its own isolation test.

*Outcome*: the sweep found no gap; no production code changed. Its checks were proven by temporary mutations of the production code, each failing the sweep: an item read by id, a duplicate link and a replayed client id without their user filter, the tags listed for every user, the counts of a shared type over every user's items, and the private check of an immediate analysis removed.

*After review*: the sweep runs in both directions (`as marker-pomme`, `as marker-poire`), each on its own fixture, so that neither the first user nor the first library written is favoured; a filter `user_id <= ?` on the read of an item escapes the first direction and fails the second. The user's own state is read before and after the other user's library is written, so that a count, a cost or a date of the other's reaching the user fails as a leak.

### D7. Cost of the test

The sweep runs once per run (one test, `t.Parallel()`), on its own database; its state reads are the costly part. Page sizes of the sync and of the export are the fixture's (small), and the state is read again only after write operations.

## Risks / Trade-offs

- **False positive on a marker inside a shared type**: a type proposed for the other user's item carries a name written by the AI; the fixture gives it no marker, and D4 exempts type keys and names.
- **Maintenance**: each new operation needs an entry — which is the point (the coverage scenario).
