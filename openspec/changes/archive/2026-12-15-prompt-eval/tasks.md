# Tasks

## 1. Harness

- [x] 1.1 Write the failing tests of `internal/promptev` (design « Tests »): case reading, checks, run with the fake analyzer, spending cap, dry run, report
- [x] 1.2 Implement `internal/promptev` (design D1 to D4, D6); verify the tests of 1.1 pass
- [x] 1.3 Implement `cmd/evalprompt` and the target `make eval-prompt` (`CASES`, `MODELS`, `EVAL_DIR`, `MAX_USD`, `DRY_RUN`; design D5, D7); verify `make eval-prompt DRY_RUN=1` runs without a key and sends nothing
- [x] 1.4 Update `docs/dev/testing.md`, `backend/CLAUDE.md` and `.claude/skills/eval-prompt/SKILL.md` (variables, cap, reports); verify `make check-docs` passes

## 2. Cases

- [x] 2.1 Write the fictional cases in `backend/testdata/eval/` and the test that loads them all (design « Tests »); verify it passes
- [x] 2.2 Update `docs/prompt/eval-set.md` (JSON format, committed cases, real contents outside the repository, cap) and the E3-09 entry of `docs/backlog.md`; verify `make check-docs` passes

## 3. Integration checks

- [x] 3.1 `make check` green
- [x] 3.2 `code-reviewer` pass on the uncommitted diff; findings fixed
- [x] 3.3 `/opsx:verify` passes
- [x] 3.4 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)
