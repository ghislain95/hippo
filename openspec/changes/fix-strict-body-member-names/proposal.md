# Proposal

## Why

The strict body of the implemented operations (ADR-0017, `strictJSONBodies` in `backend/internal/httpapi/body.go`) misses two cases, found during `morning-review` and `manage-categories` (E4-06, E4-07, 3 December 2026):

- `encoding/json` matches a member name to a field **without regard to case**, so `DisallowUnknownFields` never sees `{"NAME": "Photo"}`: `PATCH /api/categories/{id}` renames the category and answers `200`. The spec `api-conventions` requires `400` for a member the contract does not declare, and the contract declares `name`, not `NAME`.
- The refusal of `null` for a member that is not nullable compares names with their exact case, on a map that keeps the last of two members of the same name: `{"Name": null}` and `{"name": null, "name": "Photo"}` escape it.

The behaviour contradicts `api-conventions` (« Requests that break the contract answer 400 »), so the fix is a change, not a hotfix (`docs/dev/workflow.md`, « Hotfix »).

## What Changes

- A member name of a strict JSON body matches the contract only with its **exact case**; any other spelling is an undeclared member and answers `400 about:blank`, on every operation with a strict body (capture, item edit, reading progress, review completion, category creation, edit and merge).
- A strict body that holds **the same member twice** answers `400 about:blank`, whatever its values. JSON leaves the meaning of a repeated name open (RFC 8259 §4) and `encoding/json` keeps the last one: refusing it is the only reading that never lets a `null` or a second value slip past the checks.
- A `null` body is unchanged: each operation answers it as before (`POST /api/items` answers `empty-capture`).

## Capabilities

### Modified Capabilities
- `api-conventions`: the requirement « Requests that break the contract answer 400 » states that member names match with their exact case and that a repeated member is refused.

## Impact

- **Story**: none; correction of E4-06 and E4-07 findings. **Rules**: none of `docs/metier.md` (API convention only). **ADR**: ADR-0017.
- **AI cost**: none. **Private items**: no new path to the AI.
- **Persisted data**: none, no migration.
- **API contract**: unchanged. `api/openapi.yaml` already declares the exact names; the generated client always sends them.
- **Prompt or fiche schemas**: none.
- **Code**: `backend/internal/httpapi/body.go` and its tests.

User QA: no (no app change).

## Non-goals

- Nested objects: no strict body has one today.
- Members declared by an anonymous field or `additionalProperties`: no strict body has one; a test guards it.
