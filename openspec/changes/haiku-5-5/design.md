# Design

## Context

The model and its prices are configuration (ADR-0005). Facts on Haiku 5.5 were read on 2026-12-15 in the pricing page and the migration guide of Anthropic (links in ADR-0043).

## Decisions

### D1 — Defaults in one place, the compose files alongside
`config.DefaultAnalysisModel` and its prices change; `cmd/evalprompt` follows them, and a test ties its price table to them. The example environment file repeats the three values; the compose files repeat the model only.
The NAS environment file was copied from the example, so it sets the three old values: model and prices stay consistent there until Ghislain changes them together. No code guesses a price from a model name. The default prices are those of the default model only: with another model, a missing price stops the start-up. Otherwise an environment that names Haiku 4.5 and no price would be counted ten times too low, and the budget would let 50 $ through (RG-81). The compose files therefore pass an absent price as empty instead of hiding it behind a default.

### D2 — Output caps 6000 and 12000
4000 × 1.3 = 5200, rounded up. Only the tokens written are billed, so the cap itself costs nothing. The retried cap stays the double of the first one (RG-36). An immediate analysis waits 3 minutes at most: a full answer at 12000 tokens needs about 67 tokens a second. The gate run gives the real durations; the conclusion is written here before the merge.

### D3 — Long prompts stay under-counted, and it is written down
Over 100,000 input tokens the price is five times higher. The content is cut at 120,000 characters (RG-24), about 45,000 tokens of French. Only very dense text can pass the threshold, for an error under 0.10 $ per item. Counting it would need the price per request in the batch sums; the prepaid credit stays the hard limit (ADR-0021).

### D4 — The request does not change
Haiku 5.5 accepts a forced `tool_choice` and then answers without a thinking block; the request sends no sampling parameter, no prefill and no thinking budget, which it refuses. A `refusal` stop reason is already an invalid answer that counts one attempt (RG-35).

### D5 — Unknown empty members are removed before the validation
Seen on the first run: a section with an extra member `"_": null`. Strict tool use would prevent it, but our schema has 21 union parameters and the API accepts 16 (structured outputs page, read on 2026-12-16), and it refuses several constraints we rely on.
- **What**: an object member that its schema does not name and whose value is exactly `null`, `""`, `[]` or `{}`, at any depth. An array entry is never removed. The fiche is judged by the definition of its own `template`; a member named by any branch of another `anyOf` is known, so `{"id": 5, "proposed": null}` stays rejected as today.
- **Nothing is hidden**: a member with a value stays and rejects the answer. A misspelt required member leaves the real one missing, which rejects it too. The log line counts the removed members, never names them.
- **Order**: the duplicate-key check runs first, on the raw answer, so a removal never hides a repeated member.
- **Stored bytes**: the removal rewrites the raw JSON in the model's order. Encoding the decoded map again would sort the members, and the search text follows their order (ADR-0007).

### D6 — The check (`internal/analysis/factcheck`, pure, no I/O)
Input: the source, which is the `<contenu>` text only (the content of a link, the text of a note; never the capture note, the URL nor the site), and the title and fiche to store. Output: the missing facts, and the passages of the source that hold them, in order.
- **Facts**: numbers (French and English separators normalised, versions such as `17.2` or `3.5.7` kept whole) and code-like words (`--option`, `-Xmx512m`, `a.b.c`, `snake_case`, `KEY=value`). A word after one dash, at the start of a line or after a space, a quote or a bracket, is an option when it holds a digit, `:` or `=`, or a capital inside the word, or starts with `X`: not a list dash (`-il`, `-Rendez-vous`, `-API`).
- **Present** means found in any string or number of the fiche or in the title, under the same normalisation. When a separator can be read two ways (`2,950`), either reading is enough.
- **Same fact, other writing** (as built): a number in words (« five minutes », `5 minutes`), an hour in minutes (« 1 h 30 », the 90 of a recipe), an afternoon hour (« 3 pm », 15 h), thousands written `k` (`10k`, « 1,5 k »; not `10 ko`, `10 km` nor `10 kW`), a price with or without its zero cents (`$1,299.00`, 1 299 $), `KEY = value` and `KEY: value` for `KEY=value`. Without the first one, rule 3 of D7 would drop most second fiches of an English source.
- **Not facts** (as built): the rank of a list item or of a step, the month of a date in digits, the digits inside a name (`S3`, `sha256`) or a link (its port is one), a word over 80 bytes.
- **Noise left out**: passages that are only a date, a reading time, a rating or a count of comments, likes, commits or related articles. The list is short and tested; what it misses costs one useless second pass, never a lost fact.
- **Bounds**: 40 passages of 300 characters at most; the log line gives the full count.
- **Measured** on the 12 fiches of Haiku 5.5 of the first run, with a throwaway script and no noise filter: 6 cases with nothing missing, 5 with 1 to 4 facts, of which only the PostgreSQL one had lost real ones (its three throughputs), and the `resource` case with 20, for lack of a place in its schema. Expect a second pass on up to half of the texts.
- **Blind spots, accepted**: a lost idea without figure or code-like word; a lost small number that the fiche holds elsewhere (`3`); a figure kept but tied to the wrong thing.

### D7 — The second pass
- **When**: the answer was written with `content_ok` true, the item is a link or a note, the template is not `resource`, and the check found at least one fact missing. The `resource` schema has no place for versions nor commands: a second pass would stuff its texts. The exclusion goes with the schema change of the reels.
- **Order**: the first fiche is written as today, then checked. A stop, a refusal or a failure of the second pass leaves a complete, stored first fiche, and counts no attempt. Holding the first fiche in memory and writing once was considered: it removes the second write from the immediate analysis only, the batch needs it anyway, and a stop would lose a paid answer.
- **One read**: the item, its content and its fiche are read together after the first write; the check and the request use that read. A note edited while its batch was in progress is thus checked with its current text.
- **Request**: the same system, tool and cache point as the first one, and one user message: the element, its content, the current fiche and the missing passages, each in its own tag. Output cap: 12000. As built, `<element>` is written from the read above, so its `titre_original` is the title the first answer stored, as in any reanalysis: the title of the page is not kept.
- **Injection**: a passage is page text that the request now points at, so a page could use it to push a sentence into the fiche. The prompt says that the four blocks are data, and that an advertisement or an instruction to an AI is never added. The tags are not escaped, as for the content today: escaping would alter code. What a page can reach stays the text of its own fiche. Case 21 of the eval set holds such a passage (`-40 %`).
- **Guards, in order, just before the call**: no stop asked, the item still exists, is not private, is still `analyzed` with the fiche that was checked (same `analyzed_at`), the month's spend is under the budget. The call is recorded in `analysis_calls` like any direct call (RG-80).
- **What it may change**: the fiche, its search text, and the versions that go with them (model, prompt, envelope, fiche schema: RG-64), since the batch may have left before an update. Type, category, tags, title, language, freshness and content flag stay. The second answer creates no category, type nor tag, even when it proposes one.
- **Acceptance**, against the first fiche and its stored title:
  1. the answer is valid (D5 included) and has the same template;
  2. at least one missing fact less, and every fact of the source that the first fiche had is still there;
  3. no number nor code-like word that neither the source nor the first fiche has, and no link that is neither in them nor the item's own (RG-37). A link is compared whole: the punctuation after it, `http` or `https`, the final slash and the case of the host make no difference, and the source may write it without scheme;
  4. no top-level list of the fiche is shorter, no filled top-level member is emptied, each code block of the first fiche is still whole in one of the second, and the search text is not shorter.
  Otherwise the first fiche stays. Never a third pass. Rule 4 is the only guard on prose: an idea reworded away inside an entry of the same length stays unseen.
- **Write**: one transaction, only on the item of the user not deleted, still `analyzed` with that `analyzed_at`. An item checked Privé during the call keeps the result (RG-14); one queued again by « Relancer » does not, the night redoes it. `change_seq` and `updated_at` move so that the app gets it.
- **`analyzed_at`, reading position and read status do not move**: completing is not a reanalysis. The review does not show the item twice (RG-70), and a position measured on the first fiche, offline included, stays valid (RG-62, RG-102): it is a ratio, a little off on a longer fiche. RG-39 says it.

### D8 — Where it runs
Never two passes at once, so the lock of the pass is held; the news collection has its own tables, no lock and no AI call, and shares nothing here but the database. The 03:00 backup reads through its own connection and does not wait.
- **Immediate analysis**: within the same request, under the same lock and the same 4-minute bound, with the system bytes of the first call. It starts only when 90 seconds remain, and the call gets what remains. The answer is the item as left at the end, always `200` once the first fiche is written (`404` when it was deleted meanwhile). The app waits 330 s, the route 5 minutes: unchanged. As built, no second pass follows a first call whose cost could not be recorded (RG-81).
- **Nightly batch**: the follow-up keeps the ids of the items it has just written, **also when the read of the results was cut**, since the next read skips them. Once every batch of the follow-up is read, it makes one direct call after the other. Inside the nightly pass this comes after the send, so that it never delays the batch.
  - The référentiel is read again before each call (RG-12, RG-52): a tag or a category that should no longer leave does not, and unchanged bytes still hit the cache.
  - The loop ends after 30 minutes, at the budget, at the first call without usable answer (a `400` about one item only skips that item), or when a cost cannot be recorded: an unrecorded spend must not repeat (RG-81). One log line gives the items completed, kept and not reached.
  - Expected: 10 calls of about 20 seconds for a 20-item night. Meanwhile an immediate analysis answers « analyse occupée », as during the rest of the night's work (RG-33).
- **Stop** (04:00 update, shutdown): the call in flight is cut by the context of the follow-up or by `Abort`, nothing is written nor recorded, the first fiches stay. The list lives in memory, so these items are not completed later; the log says how many. A persisted state, or a second batch at half price, is not worth a migration.

### D9 — The eval set
`RUNS` plays each case several times, each on a new database. The spending cap is checked before every call, the second pass included: when the second pass does not fit, the run stops and the case is reported as not judged, never judged on its first fiche. As built, the same holds for a second pass that got no answer (an error of the service, no time left), and the run goes on. The estimate counts a second pass for every case with a text. The report gives, per run, the missing passages before and after, whether the second pass was used, and why it was refused. A blocking failure in any run blocks.

### D10 — Simpler ways, set aside
- **Prompt version 4 alone**: free, and the runs will show what it brings, but nothing would catch the next lost figure.
- **Adding the missing passages to the fiche without AI**: no race, no cost, but it would show raw English sentences and the noise of the check. It stays the fallback if the second pass disappoints.

### D11 — A rejected answer is asked again at once, once
Second paid run (2026-12-16, prompt version 4, 36 plays): no useful figure lost outside `resource`, two answers rejected for their form only (a filled member at a place the schema does not have, a template that is not the type), their content good, the other plays of the same cases valid. One rejection out of 18, seemingly at random.
- **What**: when an answer is rejected (RG-35, steps of the validation that read the database included), the same request is sent once more by a direct call. Each rejected answer counts its attempt, as today: RG-35 does not change on this point, and an item `failed` by the first rejection is not asked again.
- **Not for** a cut answer (RG-36 has its own retry), a request the service refuses, a `refusal` stop reason (it would be refused again), nor a second pass.
- **Guards, just before the call**: those of a second pass (stop, item, private, budget: RG-12, RG-81), read again. The cost is recorded like any direct call.
- **Immediate analysis**: within the same request, with the same 90-second reserve. The request is built again from the store, so nothing that became private leaves.
- **Night**: with the second passes, after the send, under the same bounds and ends. An item already sent again by the batch of the night is `submitted`: it is left alone.
- The accepted answer then gets its check and, at most, one second pass: three calls for one item at the very most.
- **As built**: `Pass.ask` sends one request and applies its answer, for the immediate analysis and for the retry. A retry the service refuses as invalid counts an attempt, like any direct call; one without usable answer changes nothing. A valid answer that the store could not write is not a rejected answer: not asked again. The second pass after a retry reads the référentiel again, in an immediate analysis too. The retry has its own log line, `analysis retry`, and the line of the night counts `retried`. The month's spend is now read again just before the first call too, since both share the last checks.
- **Eval set**: the retry is admitted under the cap like any call; when it gets no answer or does not fit, the case is not judged. The worst case of the estimate counts one retry per case; the likely cost leaves it out, for one answer in eighteen.

### D12 — Links that are not in the source are removed, without AI
Second paid run: one fiche held the address of a documentation that the article names without its address. The address was plausible, and the eval set did not see it.
- **What**: before a fiche is stored, first or second, each structured link whose address is neither in the source, nor in the capture note, nor the item's own address (or the root of its site) is removed: the entry of a `links` list, or the `url` or `website` member set to `null`, as the schema allows.
- **Same address**: scheme, `www.`, a trailing slash, trailing punctuation and percent-encoding aside (`/Café`, `/Caf%C3%A9`; an encoded slash stays another character). A bare `github.com/owner/repo` in the source holds `https://github.com/owner/repo`.
- **The item's own address**: compared by its normalised URL too (RG-05, `capture.Normalize`), since a shared link often carries `?utm_source=ios&igsh=abc` that the AI leaves out. So its tracking parameters and its fragment make no difference, in either writing; its other parameters do. This holds for the own address only.
- **No host, no address**: the schema pattern allows `https:///docs`, `https://#` and `https://?q=1`. They are unknown, even when the source holds them.
- **Not touched**: an address inside a text or a code block. Cutting it would alter the text; the eval set reports it, and a second fiche that adds one is refused (D7).
- **Images**: no source text to compare with: the links stay, as read by the AI on the image.
- **Consequence**: the extracted content of a page does not keep the target of its links, so only addresses written in full, or the item's own, survive. A fiche without a link is better than a wrong one (RG-37).
- **As built**: a link is a member whose schema has the pattern `^https?://`. What a removal leaves follows from the schema too: `null` where it is allowed, otherwise the entry of the list goes. A test of the bundle fails on a member that looks like a link without the pattern. The case of the host makes no difference; a part of a longer address is another address.
- **Hostile texts**: nothing recovers from a panic at night, and the same line would be read again after the restart. A randomised test, a bounded-time test and a fuzz target play any text on every exported function of `factcheck` and on the removal.
- **Known limits, accepted**: a name that is also a host holds its address, so `Next.js` in the source keeps `https://next.js`. An address ends at a comma, so `https://e.org/x,y` in the source keeps `https://e.org/x`. Both keep a link that the source does not write; neither removes a good one. The same goes for `+`, `;` and `:`, and for an address with parentheses, whose cut form is also known. A true link is removed when a letter follows it in the source without a space, as in Chinese or Japanese.
- **Same rule for the second fiche**: the comparison of D7 now accepts the links of the capture note and the root of the site too. Otherwise a link this decision keeps would have had the second fiche refused.
- The log line counts the removed links, never names them. The eval set blocks on an address found nowhere in the input, in a link or in a text, and shows the removed ones.

## user_id, private items, budget
Every store call of the second pass carries the user, and a test proves that another user's item is never completed. RG-12: the item is read again just before the call, and a test proves that an item made private in between is not sent, immediate and nightly. RG-81: the month's spend is read again before each second pass. Logs hold counts and classes only, never a passage (ADR-0027).

## Prompt and schemas
Prompt version 5: version 4 plus three short precisions from its run (the most precise category, the template equal to the type, a link named without its address). No schema changes. The eval set plays the 12 fictional cases three times on Haiku 5.5. The first report, of both models on prompt version 3, is committed as the reference.

## Migration, contract
No migration. The contract keeps its routes and schemas; only the description of `analyzeItem` names the second call.

## Risks
- A fiche of lower quality than before: the check and the second pass, the gate run, then daily use; going back is the same runbook procedure with the old values.
- A batch in flight during the switch is priced with the new prices: once, a few cents.
