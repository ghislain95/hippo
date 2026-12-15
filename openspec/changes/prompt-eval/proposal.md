# Proposal

Backlog story: **E3-09 — Jeu de test du prompt** (the harness and a first set of cases; the real contents chosen by Ghislain come later).

Rules: RG-12, RG-34 to RG-37, RG-58, RG-80, RG-81 · ADRs: ADR-0005, ADR-0006, ADR-0021, ADR-0027, ADR-0033.

## Why

The eval set is mandatory before any change of the prompt, of a fiche schema or of the model (golden rule 5 of `CLAUDE.md`), but its harness was never built: `/eval-prompt` stops at its first precondition. Two changes decided with Ghislain on 2026-12-15 need it now: the move of the whole app to Claude Haiku 5.5 (`haiku-5-5`), then the Instagram reels, which change the prompt (`reel-caption`, `reel-video`). The morning news will need it too.

## What Changes

- **A command, `backend/cmd/evalprompt`, run by `make eval-prompt`**: it plays each case through the code of the immediate analysis (same request, same validation, same writes, on a temporary SQLite database), applies the automatic checks of `docs/prompt/eval-set.md` and writes the report.
- **Several models in one run**: `MODELS="claude-haiku-4-5 claude-haiku-5-5"` plays every case on each and the report compares them, checks, tokens and cost.
- **A hard spending cap** per run (`MAX_USD`, 0.50 by default): a call whose worst case would take the run over the cap is not sent. A dry run (`DRY_RUN=1`) sends nothing and prints the estimate, so that Ghislain agrees on a figure.
- **A first set of fictional cases**, written for the project and safe for a public repository, covering the types and the hard cases of the eval set (paywall, instructions hidden in a page, dictated note…).
- **Real contents stay out of the repository**: `EVAL_DIR` names a second folder of cases, anywhere on the Mac; its report is written beside it, never in the repository (ADR-0027: third-party texts and personal choices).
- **`expected.json` instead of `expected.yaml`**: the standard library reads JSON; YAML would be a new dependency for no gain.

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- none. A development tool: no route, no stored state, no behaviour of the service changes (`skip_specs: true`). Its behaviour is described in `docs/prompt/eval-set.md` and tested in Go.

## Non-goals

- Running the paid eval set: it needs an API key, absent from the Mac, and Ghislain's agreement on the figure.
- Changing the model, the prompt, a schema or an output cap (`haiku-5-5` and the next changes).
- Running in CI, batch calls, an AI judge of the fiches, human marks entered in the tool.

## Impact

- **AI cost**: none by itself. A run spends at most `MAX_USD`; that spend is billed on the key used but is not in the month's cost shown by the app, which reads its own database.
- **Private items**: none sent. The harness reads only case folders, never the database of Hippo, and refuses a case marked private.
- **Persisted data, API contract, prompt and fiche schemas**: none.
- **Dependencies**: none.
- **User QA: no**.
