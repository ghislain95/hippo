# Design

## Context

`strictJSONBodies` (`backend/internal/httpapi/body.go`, `main` at `03756d7`) reads the body of every operation of `strictBody`, decodes it into the generated struct with `DisallowUnknownFields`, refuses data after the value, then `refuseNulls` decodes it again into a `map[string]json.RawMessage` and refuses `null` for the names of `nonNullMembers`.

`encoding/json` (Go 1.27.3) matches a member to a field by exact name first, then without regard to case, and a later member of the same name overwrites the earlier one, in the struct as in the map. Hence `{"NAME": "x"}` passes as `name`, and `{"Name": null}` or `{"name": null, "name": "x"}` pass the `null` check.

## Goals / Non-Goals

**Goals:** a strict body passes only with the exact names of its struct, each once, on every operation of `strictBody`; one place that checks it.

**Non-Goals:** nested objects (none in a strict body); a body other than an object or `null`, already refused by the strict decoding.

## Decisions

### D1. One pass over the members, after the strict decoding

`checkMembers(raw, target, nonNull)` replaces `refuseNulls`. It walks the top-level object with `json.Decoder.Token`, reading each value as a `json.RawMessage`, and fails on the first member whose name is not exactly a declared one, that was already seen, or that is `null` while in `nonNull`. The declared names come from the `json` tags of the struct `strictBody` returns (`declaredMembers`, by reflection), so a new strict body needs no list of its own.

Rejected: a custom `UnmarshalJSON` per body (generated code is never edited); comparing names case-insensitively to detect a clash (still lets `{"NAME": …}` through when it is alone).

### D2. A repeated member is refused, whatever its values

RFC 8259 leaves a repeated name's meaning to the parser; `encoding/json` keeps the last. Accepting `{"name": "a", "name": "b"}` would make the body mean something other than what a reader of the JSON sees, and the `null` check would need to look at every occurrence. Refusing it is simpler and the generated client never sends one. Decision taken without Ghislain: it is an API convention, not a business rule (`docs/dev/workflow.md`, « Pour tout le reste »).

### D3. A `null` body is left to the operation

The decoding into a struct accepts `null` and the operations already answer it as their contract says (`POST /api/items`: `empty-capture`; the category writes: `400 about:blank` through their own checks). `checkMembers` lets it through, so no answer changes.

### D4. Anonymous fields are guarded by a test

`encoding/json` flattens the members of an anonymous struct field; `declaredMembers` does not read them, so such a body would refuse its own members. No strict body has one (`api.gen.go` at `03756d7`); a test fails if one appears, so the gap cannot pass silently. `strictBody` reads a map, `strictBodies`, rather than a switch, so that the tests range over every strict body and one added later cannot escape them.

## Risks / Trade-offs

- A client that sent another case or a repeated member now gets `400`. Only the generated client calls the API, and it sends the exact names once.
