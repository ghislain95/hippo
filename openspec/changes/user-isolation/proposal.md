# Proposal

## Why

RG-90 asks that no query read or write without filtering by user, and ADR-0022 prepares the model for several users. Each story proved isolation for its own routes (`internal/httpapi/isolation_test.go` and the tests of each change), but nothing proves it for the API as a whole, nor fails when a new operation of the contract arrives without its proof. Backlog E4-12 asks for one integration test: with two users, no route lets one read or change the other's data.

## What Changes

No framing question for Ghislain: the story is a test of an existing rule (RG-90), with no behaviour change; the choices below are technical.

- **A sweep of every operation of the contract**, in one integration test on a real SQLite database and real image files:
  - two users, each with a rich library written through the API and the store: links, notes and images (private ones included), at every processing status, categories (active, proposed, a subcategory), tags, a review completed, batch and immediate-analysis costs; each user's titles, notes, annotations, tags, category names and image bytes carry a marker of their own;
  - the operations are read from the bundled contract (`api/openapi.bundled.gen.json`); a table gives each one its calls: as the first user, with the first user's own ids, and with the second user's ids (items, images, categories, tags) where the operation takes one;
  - after every call, no answer to the first user (body, headers, archive entries) holds the second user's marker or ids, and the second user's whole state, read back through the API (full sync, stats, review, lists, export) is unchanged;
  - an operation of the contract missing from the table fails the test, so that every new route gets its proof.
- **Shared content types** stay the one named exception (ADR-0022): renaming, accepting or merging a type is seen by both users; the sweep checks that no item, count or name of the other user leaks through them.
- Gaps found by the sweep are fixed in the same change (none is expected; each fix gets its own scenario).

## Capabilities

### New Capabilities
- `user-isolation`: the API as a whole keeps each user's data to that user, proven by a sweep of every operation of the contract (RG-90, ADR-0022).

### Modified Capabilities
None.

## Impact

- **Story**: E4-12.
- **Rules**: RG-12, RG-90. **ADR**: ADR-0022, ADR-0033.
- **Business rules written in `docs/metier.md`**: none.
- **AI cost**: none (the fake AI service of the tests).
- **Private items**: included in the sweep; no path to the AI.
- **Persisted data**: none.
- **API contract**: none.
- **Prompt or fiche schemas**: none.
- **Code**: tests of `internal/httpapi` (and a `storetest` helper if a state cannot be written otherwise); production code only if the sweep finds a gap.

User QA: no (no app change).

## Non-goals

- Authorisation between users (sharing), several tokens per user, or an admin role: V1 has one user (RG-90).
- Isolation inside the app's local copy (one user per iPhone).
- Rewriting the per-story isolation tests: they stay, the sweep adds the whole-API proof.
