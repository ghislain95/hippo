# Tasks

Each scenario of the deltas is one test named after it, written first and seen failing. `make check` is green at the end of each group. Groups 2 to 7 are in this order so that no reader meets a member it does not know.

## 1. Rules and words

- [x] 1.1 Once Ghislain has agreed to the wording of the design: RG-103, the amendments of RG-39 and RG-43 and §7 in `docs/metier.md`, « Section libre » in `docs/glossary.md`; verify `make check-docs` passes

## 2. Schema and contract (D1 to D4)

- [ ] 2.1 Write the failing tests of `internal/analysis/schema`: each of the six fiches valid with and without `extra_sections`, versions 2 and 1, `tech_article` and `generic` without it, the member required and last on the wire, the rule of `Wire` on a fiche with an optional member
- [ ] 2.2 Add `extraSections` to `_common.schema.json` and to the six schemas, with their version 2; `make generate`; write the rule of `schema.Wire`; refresh `wire.golden.json`, not measured yet (the gate of group 9 does it); verify the tests of 2.1, `make check-schemas`, `lint-api` and `check-generated` pass
- [ ] 2.3 Update « Schéma d'envoi » and « Versionner » of `docs/prompt/README.md`, and add the free sections to the steps of `.claude/skills/new-content-type/SKILL.md`; verify `make check-docs` and `make check-tooling` pass

## 3. Stored fiche and search (D3, D6)

- [ ] 3.1 Write the failing scenarios of « An empty list of free sections is not stored » and « A fiche may end with free sections », plus a unit test: an empty `code` in a free section stays, and a repeated `extra_sections` still rejects
- [ ] 3.2 Make `Repair` remove an empty optional member at the root of a fiche, not counted; update the scenarios of « A valid response is written to the item » and « Each request follows the prompt contract »; verify the tests pass
- [ ] 3.3 Update « Validation d'une réponse » of `docs/prompt/README.md` and the writing of a response in `docs/spec-v1.md`; verify `make check-docs` passes

## 4. Export (D6)

- [ ] 4.1 Write the failing scenarios of « Free sections are exported after the template »
- [ ] 4.2 Decode and write the free sections for the six templates; verify the tests and the eight golden files, unchanged, pass
- [ ] 4.3 Add the line of the free sections to « Libellés et rendu » of `docs/spec-v1.md`; verify `make check-docs` passes

## 5. App (D5)

- [ ] 5.1 Write the failing scenarios of « Free sections are shown after the template », the guard tests of `templateFor`, and a test of `searchText.ts` on a free section
- [ ] 5.2 Accept the member in the six guards; draw `ExtraSections` in `FicheTemplate`; verify the tests pass
- [ ] 5.3 Add free sections to the `resource` (with a code block) and `recipe` examples, and refresh their two export golden files; verify `make check` is green
- [ ] 5.4 Check the six types in the simulator (iPhone 18 Pro), light and dark, large text
- [ ] 5.5 Update « Fiche » of `docs/spec-v1.md` and « Fiches et templates » of `docs/dev/conventions-app.md`; verify `make check-docs` passes

## 6. Second pass of a resource (D8)

- [ ] 6.1 Write the failing scenarios of « A resource fiche gets its second pass », and the two new ones of « A fiche is checked against its source », which replaces « … without AI »; remove the test of « A resource fiche gets no second pass »; add table tests of the counters, real sentences included
- [ ] 6.2 Remove the exclusion and add the counters to the furniture of `factcheck`; verify the tests pass with `-race`
- [ ] 6.3 Update « Contrôle de la fiche et seconde passe » and « Coûts et garde-fous » of `docs/spec-v1.md`; verify `make check-docs` passes

## 7. Prompt (D7)

- [ ] 7.1 With `prompt-engineer`: the section « Sections libres », the rule of `resource` and the second pass; next free version and its history in `docs/prompt/system-prompt.md`
- [ ] 7.2 `make generate`; update the tests that name the prompt version; verify `make check-generated` passes

## 8. Eval set (D9)

- [ ] 8.1 Write the failing tests of `internal/promptev`: `max_extra_sections`, `max_missing_facts`, `resource` counted in the missing facts, the facts absent from the source in the report
- [ ] 8.2 Implement them; verify the tests pass
- [ ] 8.3 Amend the expectations of cases 08, 11, 13, 14, 15 and 17, and write the fictional cases `09-saas-tool-page` and `23-recipe-with-extras`; verify `make eval-prompt DRY_RUN=1 RUNS=3` sends nothing and estimates the run
- [ ] 8.4 Update `docs/prompt/eval-set.md` and `.claude/skills/eval-prompt/SKILL.md`; verify `make check-docs` and `make check-tooling` pass

## 9. Gate (paid)

- [ ] 9.1 Merge `main` into the branch; when the prompt or a schema moved there, take the next free prompt version and generate again
- [ ] 9.2 Ask Ghislain for his agreement with the estimate, 0.60 $ at most, then play every case three times, and cases 02 and 08 eight times each
- [ ] 9.3 Compare with `2026-12-16-prompt-v5-2.md` against the conditions of D9; read the fiches for repeats and for fields emptied into free sections; commit the reports; write the result in D9, `docs/prompt/README.md` and the costs of `docs/spec-v1.md`
- [ ] 9.4 Before the merge, verify that neither the prompt nor `wire.golden.json` changed since the gate; otherwise play it again

## 10. Integration checks

- [ ] 10.1 `make check` green
- [ ] 10.2 `code-reviewer` pass on the uncommitted diff, with `/web-design-guidelines`; findings fixed
- [ ] 10.3 `/opsx:verify` passes
- [ ] 10.4 /dod-check passes (make check green, definition of done in docs/dev/workflow.md); the PR tells Ghislain to rebuild the app the same day
