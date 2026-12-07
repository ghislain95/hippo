# Tasks

## 1. Contract

- [ ] 1.1 Make the descriptions of `Stats` precise in `api/openapi.yaml` (D5), `info.version` 0.7.1, then `make generate`
- [ ] 1.2 Tell the app sessions of the contract change

## 2. Month bounds and store

- [ ] 2.1 Move `analysis.monthBounds` to `schedule.MonthBounds` with its tests; `analysis` calls it (D2)
- [ ] 2.2 Write the store tests of `Stats` (counts by status, private, deleted, queue, spend in the month, another user) on a real SQLite
- [ ] 2.3 Implement `store.Stats` in a read-only transaction, sharing the queue condition with `AnalysisQueue` and the spend query with `MonthSpend` (D3)

## 3. Domain and route

- [ ] 3.1 Write the HTTP tests of every scenario of the `statistics` delta in `internal/httpapi`
- [ ] 3.2 Implement `internal/stats` (`Service.Read`, D1, D4) and its depguard rule `stats-knows-no-http`
- [ ] 3.3 Implement the handler `GetStats`, remove its stub, update the tests that expected `501`
- [ ] 3.4 Wire the service in `cmd/hippo` (D6)

## 4. Checks and docs

- [ ] 4.1 `make check` green
- [ ] 4.2 `code-reviewer` on the diff, then `/opsx:verify`
- [ ] 4.3 Docs: `docs/spec-v1.md` (route), `docs/dev/conventions-backend.md` (package `stats`, depguard), `docs/dev/testing.md` (isolation row), backlog E4-11
