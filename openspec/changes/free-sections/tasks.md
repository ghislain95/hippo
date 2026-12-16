# Tasks

Each scenario of the deltas is one test named after it, written first and seen failing. `make check` is green at the end of each group. Groups 2 to 7 are in this order so that no reader meets a member it does not know.

## 1. Rules and words

- [x] 1.1 Once Ghislain has agreed to the wording of the design: RG-103, the amendments of RG-39 and RG-43 and §7 in `docs/metier.md`, « Section libre » in `docs/glossary.md`; verify `make check-docs` passes

## 2. Schema and contract (D1 to D4)

- [x] 2.1 Write the failing tests of `internal/analysis/schema`: each of the six fiches valid with and without `extra_sections`, versions 2 and 1, `tech_article` and `generic` without it, the member required and last on the wire, the rule of `Wire` on a fiche with an optional member
- [x] 2.2 Add `extraSections` to `_common.schema.json` and to the six schemas, with their version 2; `make generate`; write the rule of `schema.Wire`; refresh `wire.golden.json`, not measured yet (the gate of group 9 does it); verify the tests of 2.1, `make check-schemas`, `lint-api` and `check-generated` pass
- [x] 2.3 Update « Schéma d'envoi » and « Versionner » of `docs/prompt/README.md`, and add the free sections to the steps of `.claude/skills/new-content-type/SKILL.md`; verify `make check-docs` and `make check-tooling` pass

## 3. Stored fiche and search (D3, D6)

- [x] 3.1 Write the failing scenarios of « An empty list of free sections is not stored » and « A fiche may end with free sections », plus a unit test: an empty `code` in a free section stays, and a repeated `extra_sections` still rejects
- [x] 3.2 Make `Repair` remove an empty optional member at the root of a fiche, not counted; update the scenarios of « A valid response is written to the item » and « Each request follows the prompt contract »; verify the tests pass
- [x] 3.3 Update « Validation d'une réponse » of `docs/prompt/README.md` and the writing of a response in `docs/spec-v1.md`; verify `make check-docs` passes

## 4. Export (D6)

- [x] 4.1 Write the failing scenarios of « Free sections are exported after the template »
- [x] 4.2 Decode and write the free sections for the six templates; verify the tests and the eight golden files, unchanged, pass
- [x] 4.3 Add the line of the free sections to « Libellés et rendu » of `docs/spec-v1.md`; verify `make check-docs` passes

## 5. App (D5)

- [x] 5.1 Write the failing scenarios of « Free sections are shown after the template », the guard tests of `templateFor`, and a test of `searchText.ts` on a free section
- [x] 5.2 Accept the member in the six guards; draw `ExtraSections` in `FicheTemplate`; verify the tests pass
- [x] 5.3 Add free sections to the `resource` (with a code block) and `recipe` examples, and refresh their two export golden files; verify `make check` is green
- [x] 5.4 Check the six types in the simulator (iPhone 18 Pro), light and dark, large text
- [x] 5.5 Update « Fiche » of `docs/spec-v1.md` and « Fiches et templates » of `docs/dev/conventions-app.md`; verify `make check-docs` passes

## 6. Second pass of a resource (D8)

- [x] 6.1 Write the failing scenarios of « A resource fiche gets its second pass », and the two new ones of « A fiche is checked against its source », which replaces « … without AI »; remove the test of « A resource fiche gets no second pass »; add table tests of the counters, real sentences included
- [x] 6.2 Remove the exclusion and add the counters to the furniture of `factcheck`; verify the tests pass with `-race`
- [x] 6.3 Update « Contrôle de la fiche et seconde passe » and « Coûts et garde-fous » of `docs/spec-v1.md`; verify `make check-docs` passes

## 7. Prompt (D7)

- [x] 7.1 With `prompt-engineer`: the section « Sections libres », the rule of `resource` and the second pass; next free version and its history in `docs/prompt/system-prompt.md`
- [x] 7.2 `make generate`; update the tests that name the prompt version; verify `make check-generated` passes

## 8. Eval set (D9)

- [x] 8.1 Write the failing tests of `internal/promptev`: `max_extra_sections`, `max_missing_facts`, `resource` counted in the missing facts, the facts absent from the source in the report
- [x] 8.2 Implement them; verify the tests pass
- [x] 8.3 Amend the expectations of cases 08, 11, 13, 14, 15 and 17, and write the fictional cases `09-saas-tool-page` and `25-recipe-with-extras`; verify `make eval-prompt DRY_RUN=1 RUNS=3` sends nothing and estimates the run
- [x] 8.4 Update `docs/prompt/eval-set.md` and `.claude/skills/eval-prompt/SKILL.md`; verify `make check-docs` and `make check-tooling` pass

## 8b. After the first gate run (D11)

- [x] 8b.1 Write the failing scenarios of « An unknown member that repeats the fiche is removed », then implement it in `Repair`; verify the tests pass
- [x] 8b.2 Prompt: borrowed members, names of recommended tools, `practical_info` of a place; RG-35 in `docs/metier.md`
- [x] 8b.3 Update « Validation d'une réponse » of `docs/prompt/README.md` and `docs/spec-v1.md`; verify `make check-docs` passes
- [x] 8b.4 Write the failing scenarios on the addresses and the code of a borrowed member, then those of « A fiche written as text is read »; implement them in `Repeats` and `Repair`, with the count `fiche_as_text`; verify the tests pass with `-race`
- [x] 8b.5 Update the same two documents and D11; verify `make check-docs` and `make check-openspec` pass
- [x] 8b.6 `factcheck`: « quarante » and « quarantaine », once rewritten by the linter, hold 40 again; a test compares the whole table, and misspell leaves both words alone
- [x] 8b.7 After the last gate run (D14): an unknown member beside the fiche, and the members of the envelope written after a fiche as text; tests first, replay of the rejected answers, the two documents
- [x] 8b.8 After the end-to-end review: the words of an unknown member compared too, the fiche read once and 20 such members at most, three surviving mutants killed; D11, D14, the delta and the two documents follow, with the schema really sent and the figures of the final reports
- [x] 8b.9 After the second review: a negative sentence repeats only whole, a value without word only as written, a placeholder only under its name; tests of each negation and bound, replay with `-v7-9.md`
- [x] 8b.10 A useful member in the wrong place becomes a free section (D15): tests first, the table of the headings checked against the schemas, the count `moved_members`, replay; D11, the delta and the two documents follow
- [x] 8b.11 A second copy of a member of the fiche, with the same value, is left out (D15): tests first, replay, the delta and the document follow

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
