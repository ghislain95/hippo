# Tasks

Each scenario of the delta is one test named after it, changed first and seen failing.

## 1. Rule

- [x] 1.1 Amend RG-55 in `docs/metier.md` with the wording decided with Ghislain; verify `make check-docs` passes

## 2. Parent of a proposal (D1)

- [x] 2.1 Change the store and analysis tests to the scenarios of the delta; verify they fail
- [x] 2.2 Generalise `rootOf` to `upToLevel`, use it in `correctedParent`; verify the tests pass

## 3. Eval set (D4)

- [x] 3.1 Write the failing tests: `tree` read and refused when unknown, the `<categories>` block of the deep tree, the former tree by default, `proposed_under`
- [x] 3.2 Implement both members; write the three cases; verify `TestCommittedCases` passes
- [x] 3.3 Update `docs/prompt/eval-set.md`

## 4. Prompt version 6 (D2, D3)

- [x] 4.1 Change step 2 and the history of `docs/prompt/system-prompt.md`, the description of `parent_id`; `make generate`; update the tests that name the version
- [x] 4.2 Push the branch to `free-sections`, which plays the shared paid run (three times per case); read every case against the criteria of D5, written before the run
- [x] 4.3 The result written in D5; the golden file of the wire schema refreshed in `free-sections` with the report

## 5. End

- [x] 5.1 Update `docs/spec-v1.md` and `docs/backlog.md`, the question of case 16 included
- [x] 5.2 `code-reviewer` without a blocking finding, `/opsx:verify`; `make check` green here but for `TestWireGolden`, and green with it in the pull request of `free-sections`
