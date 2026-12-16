# Tasks

Each scenario of the delta is one test named after it, changed first and seen failing.

## 1. Rule

- [x] 1.1 Amend RG-55 in `docs/metier.md` with the wording decided with Ghislain; verify `make check-docs` passes

## 2. Parent of a proposal (D1)

- [ ] 2.1 Change the store and analysis tests to the scenarios of the delta; verify they fail
- [ ] 2.2 Generalise `rootOf` to `upToLevel`, use it in `correctedParent`; verify the tests pass

## 3. Eval set (D4)

- [ ] 3.1 Write the failing tests: `tree` read and refused when unknown, the `<categories>` block of the deep tree, the former tree by default, `proposed_under`
- [ ] 3.2 Implement both members; write the three cases; verify `TestCommittedCases` passes
- [ ] 3.3 Update `docs/prompt/eval-set.md` and `docs/dev/testing.md`

## 4. Prompt version 6 (D2, D3)

- [ ] 4.1 Change step 2 and the history of `docs/prompt/system-prompt.md`, the description of `parent_id`; `make generate`; update the tests that name the version
- [ ] 4.2 Estimate, then play the paid run once (three times per case); no blocking failure, the report committed
- [ ] 4.3 Refresh the golden file of the wire schema; update `docs/prompt/README.md`

## 5. End

- [ ] 5.1 Update `docs/spec-v1.md`, `docs/backlog.md` and `docs/adr/0042` links if needed
- [ ] 5.2 `make check` green, `code-reviewer` without a blocking finding, `/opsx:verify`
