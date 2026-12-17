# Tasks

## 1. Rule and cases

- [x] 1.1 Amend RG-53 in `docs/metier.md`
- [x] 1.2 Change the expectation of case 24; write cases 26 to 28; update `docs/prompt/eval-set.md`; verify `TestCommittedCases` passes

## 2. Prompt version 8, once `free-sections` (version 7) is in `main`

- [x] 2.1 Merge `main`; change step 2, the history and the description of `category`; `make generate`; update the tests that name the version
- [x] 2.2 `code-reviewer` on the prompt and the cases, before the paid run
- [x] 2.3 The paid run, three times per case; read it against D4: version 8 fails on case 16
- [x] 2.4 Prompt version 9 (D5, D6), fourteen more cases, the paid run three times per case; commit the reports and refresh the golden file of the wire schema

## 3. End

- [x] 3.1 Update `docs/backlog.md`; `make check` green; `/opsx:verify`
