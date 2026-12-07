# Tasks

## 1. Sweep

- [x] 1.1 Fixture of two rich libraries with their markers (D2), the other user's state reader (D3) and the leak check of an answer (D4), in `backend/internal/httpapi/isolation_sweep_test.go`
- [x] 1.2 The sweep table of every operation, its coverage check against the bundled contract, and the scenarios of the `user-isolation` delta as subtests named after them (D1, D3b, D5)
- [x] 1.3 Fix any gap the sweep reveals in the production code, with its scenario and test (D6); record it in this design

## 2. Docs

- [x] 2.1 `docs/dev/testing.md`: the RG-90 row of « Tests obligatoires » cites the sweep (E4-12) and says a new operation needs its entry; the RG-12 row cites « The sweep sends no private item and nothing of the other user to the AI »

## 3. Checks

- [x] 3.1 `make check` green
- [x] 3.2 `code-reviewer` on the uncommitted diff, then `/opsx:verify`
- [x] 3.3 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)
