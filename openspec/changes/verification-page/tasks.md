# Tasks

Before starting: read RG-21, RG-23, RG-26, proposal.md and design.md (D1 to D3). Every new scenario of the delta gets one test named after its title.

## 1. The verification page

- [x] 1.1 Fictional pages in `backend/testdata/pages/`: `verification-anubis.html`, `verification-reddit.html`.
- [x] 1.2 Tests first, seen failing: « Verification page with a text of its own », « Verification page without text », « Verification page that passes on the description of the page »; « Verification page that passes on the image of the page », « Article that quotes a verification page » and « Article whose form has a field against robots » guard what must not be lost.
- [x] 1.3 The marks in `readMeta` (D1), the fallback in `readPage` (D2), the reason `verification` (D3).
- [x] 1.4 Docs: the reason class in `docs/glossary.md`; `docs/spec-v1.md` and `docs/dev/testing.md` checked.

## 2. Integration

- [x] 2.1 `code-reviewer` on the uncommitted diff, twice: its three findings are fixed (the mark of Reddit, the image, the morning edition). `/opsx:verify`: each of the seven scenarios added has its test. Checks run locally: `check-secrets`, `check-docs`, `check-tooling`, `check-openspec`, `lint-api`, `check-schemas`, `check-backend`, `check-infra`. The app, the Swift code and the generated files are not touched: their checks are left to the CI.
- [x] 2.2 `/dod-check` passes, with `ci-ok` green on the pull request before the merge.
