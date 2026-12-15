# Tasks

## 1. Model, prices and caps

- [x] 1.1 Change the tests of the defaults, of the start-up line and of the caps; verify they fail
- [x] 1.2 Change `internal/config`, `internal/analysis`, both compose files and the example environment file; verify the tests pass
- [x] 1.3 Write ADR-0041, its index line and the status of ADR-0005 and ADR-0021; update `docs/spec-v1.md`, `docs/prompt/`, `docs/runbook-nas.md` and `README.md`; verify `make check-docs` passes

## 2. Gate

- [ ] 2.1 Paid run of the eval set on both models, with Ghislain's key: no blocking failure on Haiku 5.5; commit the report

## 3. Integration checks

- [ ] 3.1 `make check` green
- [ ] 3.2 `code-reviewer` pass on the uncommitted diff; findings fixed
- [ ] 3.3 `/opsx:verify` passes
- [ ] 3.4 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)
