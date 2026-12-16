# Tasks

Groups 2 to 8 add the check and the second pass (design D5 to D9) to the work of group 1, already reviewed. Each scenario of the deltas is one test named after it, written first and seen failing.

## 1. Model, prices and caps

- [x] 1.1 Change the tests of the defaults, of the start-up line and of the caps; verify they fail
- [x] 1.2 Change `internal/config`, `internal/analysis`, both compose files and the example environment file; verify the tests pass
- [x] 1.3 Write ADR-0043, its index line and the status of ADR-0005 and ADR-0021; update `docs/spec-v1.md`, `docs/prompt/`, `docs/runbook-nas.md` and `README.md`; verify `make check-docs` passes
- [x] 1.4 `make check` green and `code-reviewer` pass on this group; findings fixed

## 2. Rules and words

- [x] 2.1 Write in `docs/metier.md` the wording Ghislain agreed to: RG-39 (new) and the amendment of RG-35
- [x] 2.2 Update `docs/glossary.md`: « contrôle de la fiche » (`factcheck`), « fait manquant », « passage manquant », « seconde passe » (`second pass`); amend « appel direct », no longer the only request of an immediate analysis, and « analyse occupée »
- [x] 2.3 Complete ADR-0043, not merged yet: the second pass, its cost, the alternatives of design D10; verify `make check-docs` passes

## 3. Format repair (D5)

- [x] 3.1 Write the failing tests of « An unknown empty member is removed from a response » and « Removed members are counted, not named », plus a unit test on the answer of the first run (`"_": null` in a section)
- [x] 3.2 Implement the removal on the raw answer, in its order, after the duplicate-key check, with the schema of the fiche's own template; verify the tests of 3.1 and the existing validation tests pass
- [x] 3.3 Update the validation steps of `docs/prompt/README.md` and `docs/spec-v1.md`; verify `make check-docs` passes

## 4. Check (D6)

- [x] 4.1 Write the failing table tests of `internal/analysis/factcheck`: facts, separators, versions, noise, bounds, and the committed cases played on the fiches of the first report (the three throughputs of case 05 found, nothing on cases 07, 13, 15 and 17)
- [x] 4.2 Implement the search of the missing facts and passages; verify the tests pass
- [x] 4.3 Write the failing tests of the comparison of two fiches (design D7, acceptance 1 to 4), then implement it; verify the tests pass

## 5. Prompt version 4

- [x] 5.1 With `prompt-engineer`: every measure copied, the tutorial type for a procedure, the second pass (four blocks of data, complete without losing anything, leave out what is of no interest, never an advertisement nor an instruction to an AI); raise the version and its history in `docs/prompt/system-prompt.md`, with the format of the second user message
- [x] 5.2 `make generate`; update the tests that name the prompt version; verify `make check-generated` and `make check-schemas` pass

## 6. Second pass, immediate (D7, D8)

- [x] 6.1 Write the failing store tests: the second fiche is written only on the user's live item still `analyzed` with the given `analyzed_at`; fiche, search text, versions, `updated_at` and `change_seq` move, nothing else
- [x] 6.2 Implement the store read (item, content and fiche together) and the write; verify the tests of 6.1 pass
- [x] 6.3 Write the failing tests of the second request: same system bytes, cap 12000, four blocks; implement it next to the request of an item
- [x] 6.4 Write the failing immediate scenarios of « A fiche is checked against its source without AI », « An incomplete fiche gets one second pass » and « A second fiche replaces the first only when it loses nothing »
- [x] 6.5 Write the failing immediate scenarios of « A failed second pass leaves the first fiche », « A second pass sends no private, deleted nor changed item », « A second pass respects the monthly budget » and « Second passes log no item content », with a test hook between the first write and the second call
- [x] 6.6 Implement the second pass in `Pass.Analyze`; verify the tests of 6.3 to 6.5 and the existing immediate tests pass
- [x] 6.7 Update « Analyse immédiate » of `docs/spec-v1.md` (second call, bounds, refusals, logs); verify `make check-docs` passes

## 7. Second pass, nightly (D8)

- [x] 7.1 Write the failing scenarios of « The second passes of a batch follow the read of its results », and the nightly scenarios of the requirements of group 6 and of « One analysis runs at a time »
- [x] 7.2 Make the follow-up return the items it wrote, a cut read included, and run their second passes after every batch, after the send inside the nightly pass; verify the tests pass with `-race`
- [x] 7.3 Test a stop during a second call through the shutdown of the service (`cmd/hippo`): no wait, first fiches kept
- [x] 7.4 Update the follow-up and the costs in `docs/spec-v1.md`; verify `make check-docs` passes

## 8. Eval set, `RUNS` (D9)

- [x] 8.1 Write the failing tests of `internal/promptev`: `RUNS` on new databases, both calls metered and under the cap, a case whose second pass does not fit reported as not judged, the report per run
- [x] 8.2 Implement `RUNS` in `internal/promptev`, `cmd/evalprompt` and the `Makefile`; verify `make eval-prompt DRY_RUN=1 RUNS=3` estimates both calls and sends nothing
- [x] 8.3 Update `docs/prompt/eval-set.md`, `docs/dev/testing.md` and `.claude/skills/eval-prompt/SKILL.md`; verify `make check-docs` passes

## 8b. Retry and links (D11, D12)

- [x] 8b.1 Write in `docs/metier.md` the amendments of RG-35 and RG-37 agreed on 2026-12-16, and complete the glossary and ADR-0043; verify `make check-docs` passes
- [x] 8b.2 Write the failing scenarios of « A rejected answer is asked again at once », immediate then nightly, with the RG-12 and RG-81 ones; implement; verify they pass with `-race`
- [x] 8b.3 Write the failing scenarios of « Links that are not in the source are removed »; implement; verify they pass
- [x] 8b.4 Eval set: the retry metered under the cap and shown in the report, the removed links shown, an address found nowhere in the input blocks; tests first; update `docs/prompt/eval-set.md`
- [x] 8b.5 Prompt version 5 and `make generate`; verify `make check-schemas` passes
- [x] 8b.6 Update `docs/spec-v1.md` and `docs/prompt/README.md`; verify `make check-docs` passes

## 8c. Schema for the model, thinking and noise (D13 to D15)

- [x] 8c.1 Write the failing tests of the wire schema (every member of the source schema still there, order, descriptions, empty string to null, round trip of every committed example), then implement it
- [x] 8c.2 Send the wire schema, the tool offered and the thinking on every path, batch included, caps 12000 and 18000, the forced tool for a model that cannot think; an answer of text only is rejected and asked again; update the delta, ADR-0043, ADR-0006, `docs/prompt/README.md` and `docs/spec-v1.md`
- [x] 8c.3 Eval set: production by default, `THINKING=0` to compare, durations and facts missing before the second pass in the report; « À lire aussi » is noise (D15); tests first
- [x] 8c.4 Paid runs by the agent, 1 $ at most in all: strict mode accepted by the API, then both variants; write the choice in D14

## 9. Gate

- [x] 9.1 First paid run on both models, prompt version 3 (2026-12-15)
- [x] 9.2 Commit its report as the reference
- [x] 9.3a Paid run of prompt version 4, `RUNS=3`, on Haiku 5.5 (2026-12-16): two rejected answers; report committed
- [x] 9.3 Paid run of prompt version 5 with Ghislain's key, `RUNS=3`, on Haiku 5.5 with the whole mechanism: no blocking failure as `docs/prompt/eval-set.md` defines it; write in the design how many second passes ran, were kept and dropped, and the conclusion of D2 on durations; commit the report

## 10. Integration checks

- [x] 10.1 `make check` green
- [x] 10.2 `code-reviewer` pass on the uncommitted diff; findings fixed
- [x] 10.3 `/opsx:verify` passes
- [x] 10.4 /dod-check passes (make check green, definition of done in docs/dev/workflow.md)
