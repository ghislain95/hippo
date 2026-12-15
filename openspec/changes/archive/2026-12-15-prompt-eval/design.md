# Design

## Context

`Pass.Analyze` (`internal/analysis/immediate.go`) already does everything a case needs: it builds the request of the nightly batch for one item, sends it once, prices the answer, validates it and writes the fiche. The eval set must test that code path, not a copy of it.

## Decisions

### D1 — A case goes through the real immediate analysis
For each case and each model, the harness opens a new temporary SQLite database (`store.Open`, real migrations, starting types and categories), captures the case's item, writes its frozen extraction, then calls `Pass.Analyze`. A new database per run of a case keeps a category or a tag proposed by one case out of the next one's référentiel: the cases stay independent and comparable.
Alternative rejected: building the request and validating by hand in the tool. It would drift from production.

### D2 — Packages
- `internal/promptev`: cases (reading and checking a folder), checks, run, report. No SDK import.
- `cmd/evalprompt`: flags, environment, wiring of `internal/analysis/anthropic`, and the image copy child (`imagecopy.ChildCommand`, as `cmd/hippo`).
The analyzer is wrapped to keep the last `analysis.Result` (stop reason, usage) and the last tool input: the reason class of a rejected answer alone does not tell what to fix. The raw answer is written in the report only, never logged.

### D3 — Case format
A folder `<nn-short-name>/` with `input.json`, `expected.json` and, for an image, one image file named by `input.json`. Unknown members are refused, so that a typo never disables a check.

`input.json`: `kind` (`link`, `note`, `image`), `url`, `site_name`, `title`, `extraction` (`full` or `fallback`), `truncated`, `content`, `user_note`, `image`.

`expected.json`:

| Member | Meaning | Blocking |
| --- | --- | --- |
| `types` | acceptable type keys; `may_propose_type` accepts a proposal | no |
| `categories` | acceptable category paths (`Dev › Java & Spring`); `may_propose_category` accepts a proposal | no |
| `content_ok`, `freshness` | expected values; absent means not checked | no |
| `must_contain` | texts looked up, ignoring case, in the title and the flattened fiche; a part of a word is enough (`anonymis`) | yes |
| `must_not_contain` | looked up in the same texts, whole words only: `Redis` is not in « redistribués » | yes |
| `code_verbatim` | texts present unchanged in a code block (`code` member of a fiche) | yes |
| `fiche_values` | exact JSON values of top-level members of the fiche, `null` included (`{"cook_minutes": null}`): the flattened text leaves numbers out, so an invented duration would pass unseen (RG-37) | yes |
| `max_output_tokens` | bound on the output tokens | no |

Blocking follows `docs/prompt/eval-set.md` (points 1, 4 and 5, `fiche_values` being part of point 4); an invalid, refused or cut answer fails point 1.

### D4 — Spending cap
Before each call the harness bounds its cost from above: the size of the request in bytes over 2 as text tokens, 4 784 tokens per image (the highest visual-token limit of the models used), and the output cap. Input is priced at the cache-write rate (1.25 times the standard price), since a request writes its system prompt to the cache. A call without a readable answer counts at its bound, since it may have been billed; a 4xx refusal counts as zero. When the spend so far plus this bound passes `MAX_USD`, the run stops and the report says which cases were not played. The bound is deliberately high (a token is about 3 to 4 bytes of French). A dry run prints the bound and a likely cost, and sends nothing.
The bound stays an estimate: a very dense text may hold more than one token for two bytes, and the last call of a run may then take it over the cap, by a part of that one call.
Only this check protects the cap. `PassConfig.BudgetUSD` gets `MAX_USD` because the pass needs a budget, but that guard can never fire: each case has a new database, whose month's spend is zero.

### D5 — Prices
A small table in `cmd/evalprompt` holds the standard prices of the two models compared, with the date and the page they were read on (2026-12-15). Haiku 5.5 has two price levels, the higher one for a prompt over 100,000 tokens; the table holds both. Another model needs its prices on the command line (`PRICES`); without them the run stops.

For `haiku-5-5`: the service holds one price per model. A prompt over 100,000 tokens would be under-counted there (RG-80); that change decides.

### D6 — Reports
`<cases folder>/reports/<date>-prompt-v<n>.md`, one per folder of cases: summary per model (blocking failures, other failures, tokens, cost), table of the cases, details of each failure, then the fiches for the human reading. The cases of `EVAL_DIR` and their report never reach the repository: the command refuses an `EVAL_DIR` inside a git repository. A fiche is shown as the Markdown export writes it (`export.RenderFiche`). A run never overwrites a report: a counter is added to the name.

### D7 — Key
`make eval-prompt` loads the local environment file as `make dev` does, without showing it. The command reads `ANTHROPIC_API_KEY` only; a missing key stops a real run and not a dry run. The key is never printed.

## user_id, private items, budget

Every store call carries the user of the temporary database. The case format has no privacy member; an item is always public and fictional or chosen for the set, and `Pass.Analyze` keeps its own RG-12 checks. Budget: D4.

## Migration, prompt, contract

None changes.

## Tests (no network)

- Case reading: valid, unknown member, missing file, image missing.
- Checks: each member of `expected.json`, found and missed; case ignored for `must_contain`, respected for `code_verbatim`.
- Run with `analysistest`'s fake: valid, invalid, cut and refused answers; two cases do not share a proposed category; the cap stops before the call; a dry run calls nothing.
- Report: two models compared, name never overwritten.
- The committed cases all load, and each `code_verbatim` and `must_contain` text is present in its own input when it is a link or a note.

## Risks

- The fictional cases are shorter and cleaner than real pages: a pass on them is necessary, not sufficient. Mitigation: `EVAL_DIR`, and the first days of real use.
- One run per case hides the variance of the model. Accepted: the failures are read, and a case can be replayed alone.
