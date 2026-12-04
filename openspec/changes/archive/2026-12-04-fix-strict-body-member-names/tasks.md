# Tasks

Before starting: read ADR-0017, proposal.md and design.md (D1 to D4). Every scenario of the delta gets one sub-test named after its title.

## 1. Strict member names

- [x] 1.1 Tests first: the two new scenarios of `specs/api-conventions` in `server_test.go`; `TestStrictJSONBodiesMemberNames` (every operation of `strictBody`: another case, `null` under another case, a repeated member with or without `null`; a valid body and a declared nullable member set to `null` still pass); the guard against anonymous fields (D4); the cases added to `TestCategoryBodies` and the merge body test. See them fail on `main`.
- [x] 1.2 `checkMembers` and `declaredMembers` in `body.go` (D1 to D3), replacing `refuseNulls`. Verify `go test -race ./internal/httpapi/` and `golangci-lint run ./internal/httpapi/`.
- [x] 1.3 Docs: post-archive check of `docs/spec-v1.md` and `docs/dev/conventions-backend.md` on strict bodies. Verify `make check-docs`. Done: both pages name the other case and the repeated member.
