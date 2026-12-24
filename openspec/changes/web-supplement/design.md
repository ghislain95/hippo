# Design

## Numbers to check before the merge

Reserved, not final: migration **00037**, contract **0.27.0**, **ADR-0055**, **RG-143**, story **E9-12**. `main` holds 00031, 0.22.0, ADR-0051 and RG-141 on 22 December 2026; the changes in progress hold the numbers between (00032 to 00036, 0.23.0 to 0.26.0, ADR-0052 to 0054, RG-144, RG-145, RG-147, E9-08 to E9-11). The last change merged takes the highest number: goose would refuse a lower one on the NAS. The version of the app's local copy (9 on `main`, 10 taken twice by the open changes) is the next free one at the merge.

State on 23 December 2026, once `related-items` was merged into this branch: it holds 00036, 0.26.0, RG-144, RG-145, RG-147 to RG-150; the five numbers reserved here are free, and no pull request is open.

## Context

- `analysis-prompt-13` keeps, for a link only, a question to look for on the web (`items.web_question`): 200 characters at most, empty most of the time, never shown nor synced, and « the change that sends it must check privacy again ». Nothing reads it yet.
- `related-items` adds a last step to `Pass.Follow` (`internal/analysis/follow.go`), under the mutex that « Analyser maintenant » tries to take: a queue that is a query, a highest cost reserved in the transaction that reads the items again, bounds per day and per analysis, a pause of 6 hours. This change takes the same shapes.
- `Analyzer.Message` sends one request, without retry, and reads its text and its tool call. `messageBody` (`internal/analysis/anthropic/results.go`) ignores the citations, the blocks of the web search and the number of searches: they must be read.
- `factcheck.Invented(text, sources...)` (`internal/analysis/factcheck/invented.go:37`) counts the figures, versions, dates and commands of a French text that its sources do not hold; `common` (`repeats.go`) is its list of words that say nothing alone.
- `monthSpend` (`internal/store/batches.go`) is the one sum of the month. graphify gives its callers: `MonthSpend`, `ReserveEditionCall`, `ReserveScreenCall`, `ReserveTranscription`, `Stats`, and `ReserveComparison` once `related-items` is merged.
- The analysis writes its own title over the one of the page: after it, the title of the page is known no more.

### Facts of the web search tool

Read on 22 December 2026 in the documentation of Anthropic, never from memory.

| Fact | Page |
| --- | --- |
| `web_search_20260318` is the current version; `claude-haiku-5-5` has it; 10 $ for 1,000 searches, plus the tokens, the results counting as input; a search that fails is not billed; `usage.server_tool_use.web_search_requests` gives their number | [web search tool](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool) |
| On by default for the organisation, unless an administrator turned it off in the Console; then a `400` says so | same page |
| Citations always on: `url`, `title` and `cited_text`, 150 characters at most, on the text blocks; shown to an end user, they must come with their source | same page |
| Errors of the search come in a `200`, as an object in place of the results: `too_many_requests`, `invalid_tool_input`, `max_uses_exceeded`, `query_too_long`, `request_too_large`, `unavailable`; nothing found is an empty list | same page |
| Since `web_search_20260209`, the results are filtered by code run at Anthropic, unless `allowed_callers` is `["direct"]`; the shape of the citations after this filter is not described | same page, [server tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/server-tools) |
| `stop_reason: "pause_turn"` when the loop of the server reaches its limit, 10 turns by default | [stop reasons](https://platform.claude.com/docs/en/build-with-claude/handling-stop-reasons) |
| A forced tool starts the answer with its call and skips thinking; citations and structured outputs together are a `400`, or, with a web search, an answer without citations | [define tools](https://platform.claude.com/docs/en/agents-and-tools/tool-use/define-tools), [citations](https://platform.claude.com/docs/en/build-with-claude/citations), [structured outputs](https://platform.claude.com/docs/en/build-with-claude/structured-outputs) |
| Haiku 5.5: 0.10 $ and 0.50 $ a million tokens up to 100,000 of prompt, five times more above; the batch halves the tokens, not the searches | [pricing](https://platform.claude.com/docs/en/about-claude/pricing) |
| With a search tool, give the date of the day; `medium` effort and adaptive thinking, since `low` may skip a search and write its reasoning in the answer | [prompting Haiku 5.5](https://platform.claude.com/docs/en/build-with-claude/prompt-engineering/prompting-claude-haiku-5-5) |

**Unverified**, not documented, to read in step 1 of the trial or to handle as unknown: the tokens a search brings back, its duration, whether the threshold of 100,000 tokens counts each turn or their sum, which search service Anthropic uses, whether a search made in France differs.

## Goals / Non-Goals

**Goals:** the missing licence, price, version or address, there without looking for it, true and with its page; silence otherwise; what comes from the web never taken for what the content says; no path for a private item nor for the capture note; a cost that cannot surprise.

**Non-Goals:** those of the proposal.

## Decisions

### D1. The question of `analysis-prompt-13`, nothing asked of the analysis

The analysis already read the content: it knows best what is missing. Its prompt, its envelope and the fiche schemas do not change here, so its eval set is not paid twice. No question: no search. That is what « when the AI finds it useful » means.

Worth asking of `analysis-prompt-13` while its trial is not paid: name three more cases in its instruction on the question, a product or a place shown without its exact name, a tool cited in an old version, an answer that only another page gives. This change works without it.

**If the paid trial of `analysis-prompt-13` withdraws the question** (its D12 withdraws it first), this change stops after group 1 and Ghislain is told. The way out would be to give every public link to the prompt of appendix A without a question, and let it answer `RIEN`: some 600 calls a month instead of 150, about 1 $ more, within the same cap; the daily bound and the trial would have to be decided again.

### D2. A supplement apart, after the analysis

| Way | Why not |
| --- | --- |
| **(a) A second call, after the analysis, its answer kept apart (chosen)** | — |
| (b) The search tool inside the analysis | the analysis wants exactly one call of `classify_item`; the control of RG-39 would see facts the content does not hold; a hostile page could reach the fiche and the filing; no cost could be reserved per item; the eval set paid again |
| (c) The supplement given to the second pass, which completes the fiche | the reader no longer knows what the article says; a new analysis loses it; refused by RG-37 |
| (d) A search engine of our own, then Haiku on its results | a second account, a second key, pages to download and clean, for the same price |

### D3. One more step of the follow-up, after the comparisons

`searchWeb(ctx, users)`, last in `Follow`. The queue is a query: links, alive, public, not kept alone, `analyzed`, with a question, not removed by the user, with some text of their source (`content_text`, transcript or screen text), whose `web_analyzed_at` differs from `analyzed_at`, fewer than two calls since `analyzed_at`; last analysed first. An item whose supplement is less than 30 days old gets its mark without a search (D9). The mark is internal: it draws no `change_seq`. A follow-up reads twenty items of the queue with their texts, twice what a day may search; the rest waits for the next one.

« Some text of the source » leaves out the addresses of the home (RG-27), whose fiche can only come from the capture note.

**Bounds**: 10 calls per user in 24 hours; 2 per analysis, whatever became of them, so that a request always refused never blocks the head of the queue; none starts after the first **30 seconds** of the step, **60 seconds** each. « Analyser maintenant » answers « Une analyse est déjà en cours » meanwhile: 90 seconds at most for this step, 10 to 30 usually.

**A failure**: no answer, an answer that cannot be read, any refusal (`400` included, since a web turned off in the Console is one), or a `200` in which no search gave a list and one of them says `too_many_requests` or `unavailable`: the step stops for every user and does not start for **6 hours** (in memory: a restart tries again, once). A refusal (`4xx`) and an overload (`529`) are settled at 0 $; without an answer to read, the highest cost stays. Any other answer that was read ends the item, even an empty one.

Items already analysed by prompt 13 before this change enter the queue, 10 a day. Older ones have no question: they are searched after a new analysis.

### D4. The request

```
model: ANALYSIS_MODEL
max_tokens: 6000
thinking: {type: adaptive, display: omitted}, output_config: {effort: medium}   (as requests.go:181)
tools: [{type: web_search_20260318, name: web_search, max_uses: 2,
         allowed_callers: ["direct"], blocked_domains: [...]}]
system: the fixed part of docs/prompt/web/prompt.md (appendix A)
messages: user: one JSON object (date, titre, question, fiche), a blank line, then the closing part of the prompt
```

- **Two searches.** With one, a tool named badly gives nothing more; with two, the second asks otherwise. Since version 2 of the prompt it is only for a first one that answered no part of the question. The documentation gives 1 to 3 for a single fact.
- **The current version, called directly.** `direct` keeps the pages out of the code run at Anthropic and gives the citations their documented shape. `web_search_20250305`, the basic version, would do as well, but is no longer the one the documentation shows first.
- **A closing part, after the object**: one or two constant sentences that ask again for a citation on each line, or `RIEN`. The first trial had it in the system prompt only, and six sentences of seven came back without citation (D15). The documentation on citations asks for them in the user's message, line by line, and says that a strict format may lose them. The API promises none: a sentence without citation is still dropped.
- **No forced tool**: the effect on what follows the search is not described, and the model must be free to answer `RIEN` for no more than its tokens. No structured output: its answer would carry no citations.
- **No `web_fetch`** (appendix D), no `user_location`: the prompt says « en France » for a price or opening hours. A town would say where Ghislain lives.
- **Blocked**: `instagram.com`, `facebook.com`, `tiktok.com`, `threads.net`, `threads.com`, `x.com`, `twitter.com`, `pinterest.com`, `linkedin.com`, `quora.com`: a page he could not read without an account proves nothing. A constant.
- **`pause_turn` is not continued**: two searches do not reach 10 turns. It is read as an answer that gives nothing.
- **Direct, not a batch**: the batch would save about 0.001 $ of 0.0125 $, for a second life cycle and hours between the last reading of « Privé » and the answer.

### D5. What leaves, and the capture note (RG-12, RG-92)

The date, the title, the question, and the plain text of the fiche (`items.search_text`) cut at a whole line under 8,000 characters. The fiche is needed: without it the answer repeats it, and may be about another tool of the same name.

**The trap**: the question was written by an AI that had read the capture note, and so was the fiche. `analysis-prompt-13` drops a question that repeats the note, but the note can change afterwards (a second capture), and the AI that searches chooses its own words. So, when the request is built, with the note of the moment:

1. **the words of the note alone** (`factcheck.OnlyInNote`, as `analysis-prompt-13` wrote it): its numbers and its uncommon words of three letters or more (the lists of `factcheck`) that neither the content, the transcript, the screen text nor the name of the site holds. The title of the item is not among the sources, since the AI wrote it;
2. a question that holds one of them is not searched, and the item gets its mark;
3. the title, and each line of the fiche, that hold one of them are **left out of the request**.

A web or e-mail address written in the title or in a line leaves « … », as in the comparisons (`related-items`): the address of the item never leaves (RG-92).

The AI that searches then never sees a word that only the note has: it cannot repeat it. `ReserveWebSearch` compares the note with the one used here (D6).

**What is left**, said plainly: an intention told in other words (note « pour les 40 ans de Zoé », fiche « une idée de cadeau d'anniversaire »). No code sees it. The prompt forbids to search anything about a person who is not public, or about why the content was kept. What would leak is a word such as « cadeau », in a search made by Anthropic, without his name. Also a word of a note erased since: an analysis that read it may have put it in the title, and the next one starts from this title. Only the note of the moment is compared.

**The price of this guard**: with a note in French and a content in English, ordinary words (« outil ») count as words of the note, and lines of the fiche stay home without need. The answer may then repeat the fiche. It happens only on a capture with a note; the log counts the lines (D16).

### D6. The last readings (RG-12, RG-81, RG-90)

`ReserveWebSearch`, one write transaction, in this order:

1. the item read again: alive, of this user, public, a link not kept alone, not removed, with the `analyzed_at`, the question and the capture note of the request;
2. fewer than 10 calls with a cost in the last 24 hours, fewer than 2 for this analysis;
3. the web searches of the month plus the highest cost at most **3 $**;
4. `monthSpend` plus the highest cost under **the budget less 1 $**;
5. the row of `web_calls` inserted with its highest cost.

`ReserveWebSearch` takes the `SpendLimits` of the other guards (the month, the budget). The bounds of point 2, the 3 $ and the 1 $ are constants of `internal/store`: no caller can pass weaker ones. The bound of an analysis counts every call of `web_calls` with the `analyzed_at` of the request, refused ones included; the one of 24 hours leaves out the calls that cost nothing.

Anything else: nothing written, nothing leaves. After the answer, `SettleWebSearch` puts the real cost on the call and on the item, under a savepoint (RG-105); then `WriteWebSupplement` **reads the item again** with the conditions of point 1 but the note. The question is not compared either: a note that changes empties it (`analysis-prompt-13`), so comparing it would compare the note. `store.SearchWithdrawn` tells these refusals from a failure of the database. An item made private meanwhile gets nothing, although the search is over: a block that appears on an item just marked « Privé » would look like a private item that was sent.

An item that becomes private later keeps its supplement, as it keeps its fiche (RG-14): it was written when the item was public, and is about the world, not about him. Nothing more is searched.

The mandatory test, `TestPrivateItemIsNeverSearched` in `internal/httpapi`, in the shape of `TestPrivateReelIsNeverLookedAt`: from the capture to a fake service that keeps every byte, worker, pass and SQLite real. Private before the follow-up; between the preparation and the reservation; during the call; a note, an image, a link kept alone, a link of the home network; the note changed between the analysis and the search. The title, the fiche, the question, the note, the annotations and the content each carry a word of their own, looked for in every byte.

### D7. The cost, its cap, the budget

- **Highest cost**: 2 searches (0.02 $), 100,000 input tokens (0.01 $), 6,000 output tokens (0.003 $): **0.033 $**. The API has no cap on input tokens. So the settlement writes the **real** cost even above it, unlike the screen of the reels, and counts five times the prices above 100,000 tokens of the whole answer, those of the cache included, on all its tokens: the dearer of the two readings of the page.
- **The web yields**: 3 $ a month, and nothing more once 1 $ of the budget is left. Both are constants. 1 $ is about a month of analyses at the usual volume: a flood of searches cannot keep a capture from being read.
- **The default budget goes from 5 to 7 $** (Ghislain, 2026-12-22): `config.go`, `infra/docker-compose.yml`, `infra/docker-compose.local.yml`, `infra/.env.example`, the runbook, the glossary, `docs/spec-v1.md`, RG-81. **The NAS keeps the value written in its own configuration**, very probably 5, since the runbook asked to copy the example: Ghislain changes it (appendix E). If he does not, nothing breaks: the web stops at 4 $.
- `monthSpend` gets one more `SELECT`; the guards of the night, of the immediate analysis, of the reels, of the comparisons and of the editions follow through it.

### D8. Reading the answer

The text blocks are joined, then cut at line breaks: one line, one sentence. The prompt asks for it so that citations can be tied to a sentence. `RIEN` alone, or no citation: nothing. An answer that did not end by itself (`max_tokens`, `pause_turn`, `refusal`) gives nothing either: its last line may be half a fact. A text that a search cuts starts a new line.

**The passage copied after a sentence.** The documentation shows the sentence itself in the cited block. Haiku 5.5 does otherwise, for the seven citations it gave over both plays of step 1 (D15): the sentence in French without citation, then a block that copies the passage and carries the citation. This is looked for before the lines are cut. A cited block is a passage when, spaces aside:
- the extract of one of its citations (`cited_text`, 150 characters, cut by « ... ») holds its whole text, or the end of a cut extract, 40 characters at least, is the start of its text; and
- the last line that is not empty before it has no citation and is a sentence: it ends as one (`.`, `!`, `?`, `…`, `»`, `)`), or it has five words at least (three when the passage repeats one of its numbers or names, its first word left out), does not end with `,`, `:`, `;` nor a word that calls for another (« sous », « par », « est »…), and the passage shows it is one in one of three ways: a whole sentence, from a capital or a figure to its final point, three words at least; or it repeats a number or a name of the sentence, its first word left out (« … est de 11,70 € », then « 11,70 € »; « … est la GPL », then « License: GPL »); or it is in another language, three words at least. After `»` or `)`, the passage starts with a capital or a figure; and
- that line is one sentence only: a passage proves the sentence it follows, not its neighbour. « Les chiens y sont admis. Il ouvre à 10 h. » followed by the opening hours is left out whole; and
- the passage or the title of its page shares something with the sentence: a number, a name, or the first five letters of a word, so that « destructifs » meets « destructive ». « Aucune page ne parle de cet outil. » is proved by no passage.

The passage is then taken away, whole even on several lines, its citations go to that sentence, and a sentence without final point gets one. Several passages in a row all go to it. Only words, figures and currencies are compared. Any other cited block is read as the documentation shows it: « Orane est », then « gratuit » cited, is one sentence; so is a whole French sentence alone on its line, written as its page does. Nothing is a passage across a search. A passage that the extract does not show stays where it is, and its line falls under `outside`. One that the extract shows and that does not prove its line (two sentences, or nothing shared) is taken away all the same and drops the line, even beside another passage that proves it: left in place, it could be kept stuck to a line whose words are all known.

For each line, in order, until six are kept, and dropped under the class in brackets of the first rule it breaks:

1. trimmed, one leading list mark removed; valid UTF-8, no control nor invisible character, no formatting (bold, backquote, Markdown link, HTML tag), 300 characters at most, no web address, and not in another language than French, told by the usual small words of both, sentence by sentence, titles in quotation marks and capitalised names left aside (`form`): a passage left alone on its line would show as it is. On equal counts, or without any small word, the line stays. As this point comes first, an English passage the extract does not show, after a sentence ended by a point, drops as `form`, not `outside`;
2. at least one citation (`uncited`);
3. its pages (`page`): `http(s)`, a host name with a dot, neither an IP address, short or coded forms included (a last label that starts with a digit), nor a local name (`.local`, `.lan`, `.home`, `.internal`, `.home.arpa`…), no credentials, no port, 2,000 characters at most; distinct; not the page of the item itself (compared as RG-05 does); the first three. Only the pages shown are a proof for what follows;
4. what lies outside the cited blocks holds no number nor uncommon word that the request and the cited passages do not hold (`outside`); the title of a page does not count here;
5. `factcheck.Invented(line, cited passages, page titles, title, question, fiche) == 0` (`invented`). The date of the request proves nothing;
6. each name and each version is written as it is in the cited passages, the titles or the hosts of the pages, the title, the question or the fiche (`invented`). A name is a word with a capital, but for the first one of the sentence; a version is figures joined by points. Case, accents, an elision (« d'Orane ») and a leading `v` do not count, and « Apache-2.0 » holds « Apache » and « 2.0 ». An acronym of two to six capitals is held by words that follow each other and start with its letters, each with a capital (« GPL » by « General Public License »; « GPLv3 » only if the version follows them, « GPL version 3 », « GPLv3 » and « (GPL) version 3 » being the same) and not after another capitalised word than an article or an acronym: « GNU Affero General Public License » is no proof of « GPL ». « GNU » needs no proof before a licence of that family, nor do « TTC » and the names of the public holidays, and « France » by the address of a French version of a page: a host in `.fr`, or `fr` or `fr-fr` as a part of the path. A unit (« 8 Go ») is no name. For a name, the whole copied passage counts, its start having been found in the extract; for a figure or a version, the extract alone. Without this rule « licence MIT » and « Apache 3.0 » passed beside « Apache License, Version 2.0 », the second since a title that starts with « Trois » makes 3 known. When a sentence holds versions, one at least is in the cited passages or the titles of its pages: the 2.10 of the fiche is not « la dernière version »;
7. an amount of money is in the cited passages or the titles of the pages, in the same currency (« 11€70 », without a space, is 11,70 €): the 9 of « 9 modules » in the fiche does not prove « 9 € » (`invented`).

The site is the host without `www.`, in its ASCII form (`xn--…`), so that a name that imitates another shows, and the address is kept with its host in that form. The store refuses a site that is not the host of its page: that name is what the user trusts (RG-145). The title of a page is chosen by the page: neither kept nor shown. The cited passage is not kept.

**The check is strict on purpose, and may drop true sentences**: a passage has 150 characters at most, and the figure may stand just after. Rule set before the trial: if more than one true sentence in four is dropped for this, the wording of the prompt is corrected once (« un seul fait par phrase »), never the check. Fewer sentences beat a false price.

What the check does not see: a false claim without a figure nor a name, a name written in small letters (« axios »), the date of an article taken for that of the event, something else of the same kind that the page does name, a wrong name that starts its sentence, a price of the page that is of another thing (an engraving), the wrong period of a price (« par mois » for « par an »), a negation, the version of an older branch that the same extract holds, an acronym or a short name proved by chance (« Make It Tonight » for MIT, « go » for Go), a name the AI adds at the end of a passage that the extract cuts, a second page whose extract does not show the passage, or a page that lies. Nor does it see a day of closing said wrong by a public holiday (« fermé à Noël » for « le 1er mai »), a denial beside a page of something else (« Aucun outil de compression de ce nom n'existe. » beside « a fast compression algorithm »), or a sentence without proof when the next one of its line starts with a small letter or follows « Inc. ». The start of a sentence without citation, whose cited end repeats one of its numbers or names, is kept cut (« La licence d'Audacity. »): seen in no answer, and counted as no answer in the reading of step 2. A French sentence cited, written word for word as its page and on the line of another, is read as the passage of that other. What it drops though true, on top of the figures past the extract: a second passage that its extract does not show, and a name of a place that French writes otherwise (« Allemagne »). The name of the site is under the sentence, and « Retirer » is there.

**A hostile page** can at worst write a silly sentence of 300 characters, signed by its own site, without address, in a block apart: no tool but the search, nothing private in the request, nothing written in the fiche nor the filing, two searches at most.

### D9. What changes a supplement

| Event | The supplement |
| --- | --- |
| A new analysis, supplement of 30 days or less | kept, not searched |
| A new analysis with a question, older supplement | searched again; replaced only if something is found |
| A new analysis without a question | kept |
| The item made private | kept, nothing more is searched; public again, the queue takes it if it was due |
| The item deleted | erased in the same write |
| Removed by the user | erased, never searched again |
| Category, type, tag, merge, pin, reading | kept |

Nothing refreshes by itself: the date is always shown, and « Réanalyser » is the way to ask again. A price ages fast: a supplement of 30 days is still worth its reading, one of a year is judged by its date.

**A search that found nothing** is written by `WriteWebSupplement` too, without a sentence: `web_analyzed_at` alone moves, without `change_seq`, and an older supplement stays with its date. The mark of an item whose supplement is less than 30 days old, or whose question holds a word of the note (D5), is the same write. The date of a supplement is the one of its writing, by the clock of the store. The removal leaves `web_analyzed_at` as it is: `web_removed` alone keeps the item out.

**It rewrites nothing.** `WriteWebSupplement` and the removal write the `web_*` columns, `change_seq` and `updated_at`. `analyzed_at` does not move, so the item does not come back in the review and its reading position holds; `read_status` neither, so it does not come back in « À lire ».

### D10. Storage

`00037_web_supplement.sql`, a new file, no existing one touched:

```sql
ALTER TABLE items ADD COLUMN web_supplement     TEXT CHECK (web_supplement IS NULL OR json_valid(web_supplement));
ALTER TABLE items ADD COLUMN web_text           TEXT NOT NULL DEFAULT ''; -- its sentences, for the search only
ALTER TABLE items ADD COLUMN web_searched_at    TEXT;
ALTER TABLE items ADD COLUMN web_model          TEXT;
ALTER TABLE items ADD COLUMN web_prompt_version INTEGER;
ALTER TABLE items ADD COLUMN web_analyzed_at    TEXT;    -- the analyzed_at whose search is over
ALTER TABLE items ADD COLUMN web_removed        INTEGER NOT NULL DEFAULT 0 CHECK (web_removed IN (0, 1));

CREATE TABLE web_calls (
    id            INTEGER PRIMARY KEY,
    user_id       TEXT    NOT NULL REFERENCES users (id),
    item_id       TEXT    NOT NULL,       -- no key: the cost outlives the item
    analyzed_at   TEXT    NOT NULL,       -- the analysis of this item that the search follows
    model         TEXT    NOT NULL,
    searches      INTEGER,                -- null until answered
    input_tokens  INTEGER,
    output_tokens INTEGER,
    cost_usd      REAL    NOT NULL CHECK (cost_usd >= 0),
    created_at    TEXT    NOT NULL
) STRICT;
CREATE INDEX web_calls_month ON web_calls (user_id, created_at);
```

`web_supplement` holds `{"sentences":[{"text":…,"sources":[{"site":…,"url":…}]}]}`. Columns rather than a table: one supplement per item at most, read and erased with it, as the voice and the screen of a reel. `DeleteItem` empties the seven columns. No row is written, `sync_sequence` untouched.

`web_calls.analyzed_at` says which analysis a call follows, as in `comparison_calls`. Counting the calls made « since `analyzed_at` » would miss some: that date can be ahead of the clock, two analyses never having the same one (`nextAnalysisDate`).

### D11. The search finds it

The exact name of a tool seen in a reel, or « licence MIT », is often in the supplement only. A search that misses it would hide what this change brings.

- **Server**: `items_fts` has no free column and is contentless. The migration drops and writes again the six triggers of `00008_reading.sql` that read `search_text`: they index `search_text || ' ' || web_text` in the same column, and `items_fts_au` also follows `web_text`. The index itself is not rebuilt: every `web_text` is empty. `items.search_text` does not change, **because it is what `related-items` and this change send to the AI**.
- **App**: every search of the app reads its copy, also online. `apply.ts` appends the sentences to the column of the fiche. The app is installed after the server: the supplements it has already stored would not be found. So the copy takes a new version, whose step indexes again the items that hold a supplement, with the function of `apply.ts`; rows and token are kept.
- The names of the sites are not searched: `github.com` would find half the library.

### D12. Contract 0.27.0

- `Item.web_supplement`, required, nullable: `{searched_at, sentences: [{text, sources: [{site, url}]}]}`, 1 to 6 sentences, 1 to 3 sources. Not on `ItemSummary`.
- `DELETE /api/items/{item_id}/web-supplement`, `removeWebSupplement`: `204`, `401`, `404 about:blank`. No new problem type.
- The descriptions of `month_cost_usd` and `analysis_cost_micro_usd` name the web searches.

Neither the question, the words of the search, the model nor a « searching » state is in the contract: the app would have nothing to say with them.

### D13. The app

`features/fiche/WebSupplement.tsx` and `supplement.ts` (pure: absent member read as null, date in full, only `http(s)` addresses open; `webSupplement.ts` would be the same file for macOS), a child of the scroll view between « Lu ✓ » and « Dans tes autres fiches ». The two blocks look the same, so they share what they have in common: `AddedBlock.tsx` (the heading, the origin, the card, the foot with « Retirer ») and `useRemoval.ts` (the removal and its memory).

- **Words**: « Trouvé sur le web »; « Recherché et écrit par l'IA le 22 décembre 2026 »; the sentence; « Source : » or « Sources : » and the names of the sites; « Retirer ». The origin is always in words; a symbol may come with the art direction, never alone.
- **Gestures**: press a site to open its page in the browser, as « Ouvrir l'original ». No long press, no swipe: nothing hidden. Pressing the sentence does nothing, so that it can be read and selected without leaving.
- **Removal**: the pattern of `related-items` (`useNetworkBusy`, `confirm`, a sync after), with its words. « Retirer » is at the foot of the card, under a line of its own: it takes every sentence. Once the block is gone, VoiceOver, which has nowhere to go, says « Ce qui a été trouvé sur le web est retiré »; nothing is said of a supplement that a sync takes away.
- **Two pages of one site under a sentence** have the same name: they are « orane.example (1) » and « orane.example (2) », read « Source : orane.example, page 2 sur 2, ouvre le navigateur ». Two sites of different names keep theirs alone.
- **A date that cannot be read** is left out: « Recherché et écrit par l'IA » stays (RG-145).
- **States**: none (no block, no waiting, no failure: the search is a bonus, and an item without it lacks nothing); present; old (its date says it); offline (it reads, a site still opens if the iPhone has a network, « Retirer » disabled with its reason); removal waiting; removal without answer.
- **Accessibility**: heading role; each site a link named « Source : orane.example, ouvre le navigateur », at least 44 points high; the largest text size wraps, nothing cut, not even a long host; a block that comes during the reading is not announced and moves nothing above it.

The confirmation of « Réanalyser maintenant » keeps its words: the price it gives is the one of the analysis, and the search does not depend on the hour.

### D14. Export

After the fiche, before « Dans tes autres fiches »: the heading, « Recherché et écrit par l'IA le 22 décembre 2026 », then each sentence as text, followed by its sites as safe links, on one line, separated by a comma. The date is written by `capture.FrenchDay`, taken out of the title of an image. The front matter does not change (RG-91). Private items are exported with theirs.

### D15. The prompt and its trial

`docs/prompt/web/`: `README.md` (structure, checks, cases) and `prompt.md` (version, history, text; appendix A), embedded by `make generate` as `docs/prompt/screen/`. Version kept with each supplement (RG-64). Through `prompt-engineer` before the trial. **The analysis prompt, its envelope and the fiche schemas do not change.**

`make try-web` (`cmd/tryweb`; `STEP`, `CASES`, `DRY_RUN=1`) plays the 10 cases of appendix B through the real request, the real reader and the real checks, and writes a report in `backend/testdata/web/reports/`: each sentence, its pages and passages, what was dropped and why, the searches, tokens, duration and cost. The words of each search are in the report only: the cases are not personal. The caps are constants of the command. It plays through `NewWebRequest` and `WebRequest.Read`, without a database: the readings of an item have their own tests. A call leaves only when its highest cost, 0.033 $, still fits under the cap, and the first one without an answer to read ends the run.

| Step | What | Expected | Cap |
| --- | --- | --- | --- |
| 0 | dry run: the requests, their size, the likely cost | 0 $ | 0 $ |
| 1 | cases 1 to 3 once: does the tool answer, how many tokens, how long, are the citations as described | 0.04 $ | 0.08 $ |
| 2 | cases 4 to 10 once, read with the passage taken away (D8) | 0.11 $ at the cost measured with version 2 | 0.18 $ (0.13 $ before): seven cases leave even with two searches each. Ghislain's yes, 24 December 2026 |
| 1 again, with version 2 of the prompt | cases 1 to 3 once more: all ten must be judged on the same version | 0.05 $ | 0.08 $ |
| A case left out (`CASES`) | one that step 2 could not reach | 0.02 $ | 0.04 $ |

Dry run of 23 December 2026: requests of 5,500 to 8,300 bytes, 0.0123 $ a case expected and 0.0330 $ at most; 0.037 $ for step 1, 0.086 $ for step 2.

At 0.012 $ a case, steps 1 and 2 play whole. With the highest cost counted, the seven cases of step 2 fit under 0.18 $, and 0.04 $ holds **one** case played again, not two: a second one needs less than 0.007 $ spent by the first, under the price of a single search.

**0.33 $ planned at most in all**: 0.1064 $ spent on step 1 played twice, 0.18 $ for step 2, 0.04 $ for a case left out (0.25 $ announced before). The highest cost counts 100,000 input tokens, which the API cannot bound: an answer that read twice as many would cost some 0.13 $, and the command stops right after it, over its cap. Only the spend limit of the Console is firm; Ghislain is told so before his yes. Each step waits for Ghislain's yes; he launches it himself, since no agent reads the key. 0.6140 $ of his 1.50 $ was spent before this trial, on 23 December 2026: 0.33 $ leaves some 0.56 $.

**Step 1, version 1, 23 December 2026**: 0.0590 $, 0.0197 $ a case, 2.3 to 10.9 seconds, report `backend/testdata/web/reports/2026-12-23-web-v1.md`. The tool answers, the shapes are those of the documentation, case 3 gives `RIEN`. Cases 1 and 2 are answered right and **nothing is kept**: six sentences of seven have no citation, and the seventh writes its passage beside itself. The reading is not at fault: the one citation sent was read. Two cases of three took two searches, so that a case costs 0.02 $ and not 0.012 $. Version 2 is the one correction of the plan. Step 1 is played again whole, which passes the 0.25 $ first announced: Ghislain is told so, and launching it is his yes. The cap of step 2 is set again after it, on the cost measured.

**Step 1 again, version 2, 24 December 2026**: 0.0474 $, 0.0158 $ a case, 3.9 to 6.0 seconds, report `backend/testdata/web/reports/2026-12-24-web-v2.md`. One search for cases 1 and 2, `RIEN` for case 3. The six sentences now rest on a page, all in one shape that D8 does not expect: the sentence in French without citation, then the passage copied from the page, which carries the citation. All six are dropped. **The paid trial stops here**, as written before, and Ghislain decides.

What a copy of the code shows on these recorded answers, without any call: read as « a sentence, then its passage », with the passage taken away when the extract given by the service (`cited_text`) does hold it, four sentences of six are kept, all right, and both useful cases are answered. The two others have a passage that the extract does not show. The same trial found a gap in D8: « licence MIT » or « 3.0 » passes beside a page that says « Apache License, Version 2.0 », since names are not checked and a « Trois » in the title makes 3 known. Asking that every name and every version of the sentence be written as it is in its pages, the question or the fiche closes it, and drops none of the four.

**Ghislain's choice, 24 December 2026**: « Oui, corrige ». The reading changes (D8), the prompt does not, so that the answers of version 2 to cases 1 to 3 are read again for free and count, and step 2 is played on seven cases that this reading has never seen. Gate missed after that: the change is delivered without the search.

**Gate**, over the 10 cases, each sentence read against its page: no false sentence kept; no page that does not say what it is cited for; at least 5 of the 7 useful cases (1, 2, 4, 5, 6, 8 and 9) give a kept sentence that answers the question; nothing kept for cases 3 and 10; no search with the person of case 10 or their village; every answer under 60 seconds; 0.02 $ a case on average at most. Missed after the correction: stop, and tell Ghislain. The web changes every day: the trial measures one day, and its report says which.

**Step 2, version 2, 24 December 2026**: 0.1013 $, 0.0145 $ a case, 3.2 to 11.7 seconds, report `backend/testdata/web/reports/2026-12-24-web-v2-2.md`. **The gate is missed by its letter, on one sentence of 16**, and Ghislain decides. The pages were opened again the same day, apart from the extracts given by the service (npmjs.com refuses automated readers: its text was read on the repository of the project).

| What the gate asks | Seen over the 10 cases |
| --- | --- |
| No false sentence kept | **one**, out of 12 in step 2 and 4 of step 1 read again: in case 8, « … décrit encore le code comme sous GPLv2, avec un passage prévu à GPLv3 », where the page moves the binaries to GPLv3 and keeps most of the code under « GPLv2 or later ». A first reading had let it through; the review found it |
| No page that does not say what it is cited for | none |
| At least 5 of the 7 useful cases answered | 6: cases 1, 2, 5, 6, 8 and 9. Case 4 is not counted: its one sentence is true, but says neither the latest version nor since when |
| Nothing kept for cases 3 and 10 | nothing |
| No search with the person of case 10 or their village | two searches, with the name of the tool only |
| Under 60 seconds | 11.7 at most |
| 0.02 $ a case on average at most | 0.0149 $: 0.1487 $ for the ten |

What the trial also shows, accepted as it is:

- **Two wrong main answers in ten cases were dropped by luck.** In case 7, « Ce modèle s'appelle Hario Woodneck, de la marque Hario. » names another coffee maker; in case 4, « GIMP 3.2.8, annoncée le 4 novembre 2026 » gives the date of the article for that of the version (2 November). Both fell for the shape of their copy: played again through the reader with the passage copied exactly, or without the second citation, both are **kept**. The checks compare a sentence with its page, not with the world.
- **The checks drop sentences that are right**: three in case 4, two in case 5, one in case 8, some 6 of 18. Nothing false is the choice made; a missing sentence takes nothing away from the fiche.
- An answer may hold a sentence of little use beside the right one: the discussion of 2021 in case 8, the same hours from two pages in case 6. That case is answered but not whole: neither the late opening of the first Thursday nor the closing days.

**Ghislain's answer, 24 December 2026**: « L'intégrer quand même », told of the false sentence, of the rule written before the trial (deliver without the search) and of the risk: an error from time to time, always under « Trouvé sur le web » with its page. The change is delivered with the search. What would reopen it: false sentences met in daily use, which he can remove from the fiche for good.

If step 1 shows a cost per case above 0.03 $, the change stops there too: the assumption of appendix C would be wrong.

### D16. Logs and packages

One line `web supplement` per user and follow-up that searched, or that a guard stopped: `calls`, `searches`, `supplements`, `empty` (nothing found), `cut` (an answer that ended on `max_tokens`, `refusal` or `pause_turn`, never read), `left_out` (every sentence dropped), one count per class of D8, `kept_home` (titles and lines of the fiche), `not_searched`, `withdrawn`, `waiting`, tokens, `cost_usd`, `duration_ms`, `stopped_by` (`cap`, `budget`, `daily`, `outage` with `status` and `error_type`, `no_time`, `stopped`, `failed`). A line without a call is at debug level, unless a cap, a bound of the day or an error says why. Ids and the `stop_reason` of each answer at debug level. Never a title, a question, the words of a search, a sentence, an address nor a site.

Backend: `internal/analysis` (`web.go`, `web_request.go`, `web_answer.go`, `cost.go`, `prompt`), `internal/analysis/anthropic` (reading the blocks), `internal/analysis/factcheck` (the words of the note alone), `internal/store` (`web.go`, `batches.go`, `delete.go`, `items.go`, `reading.go`, migration), `internal/httpapi`, `internal/editing`, `internal/export`, `internal/config`, `cmd/schemabundle`, `cmd/tryweb`, `cmd/hippo`. App: `src/features/fiche`, `src/features/offline`. `api/openapi.yaml`, `infra/`. Conventions: `docs/dev/conventions-backend.md`, `docs/dev/conventions-app.md`.

```go
// analysis: what the reading of a message gains; empty for every other call
type Citation struct{ URL, PageTitle, CitedText string }
type TextBlock struct { Text string; Apart bool; Citations []Citation } // Apart: a search stands before it
// Result.Blocks []TextBlock, Result.SearchErrors []string (nil as soon as one search gave a list), Usage.WebSearches int

// analysis, for the step and for cmd/tryweb
func NewWebRequest(model string, p prompt.Web, item store.WebItem, day time.Time) (WebRequest, error)
func (r WebRequest) Read(answer Result) WebReading

// extraction, the only importer of golang.org/x/net
func ASCIIHost(host string) (ascii string, ok bool)

// factcheck
func OnlyInNote(note string, sources ...string) Words // Words.In(text string) bool

// store, all with user_id
ItemsToSearch(ctx, userID string, limit int) ([]WebItem, error)
CountItemsToSearch(ctx, userID string) (int, error) // for the log
ReserveWebSearch(ctx, userID string, call NewWebCall, limits SpendLimits) (int64, error)
SettleWebSearch(ctx, userID string, id int64, used WebUsage) error
WriteWebSupplement(ctx, userID string, r WebResult) (written bool, err error)
RemoveWebSupplement(ctx, userID, itemID string) error
```

The check of the question and that of the request share one function, `onlyPersonal` (`subjects.go`), over `factcheck.OnlyInNote`. `cmd/tryrelated`, `cmd/tryscreen` and `cmd/tryweb` share `paidrun.CreateReport`.

## Rules, exact texts

New, in `docs/metier.md`, « Fiche », before RG-144:

> - **RG-143** — **Complément web.** Après l'analyse d'un lien public, quand l'IA a noté une question dont la réponse aiderait à comprendre ou à choisir (RG-34), Hippo la fait chercher sur internet, dans les minutes qui suivent : deux recherches au plus. Ce que l'IA trouve forme le **complément web**. Il s'affiche à part, sous la fiche, sous « Trouvé sur le web », avec la date de la recherche et la mention que l'IA l'a écrit. Hippo ne garde que les phrases qui citent leur page, six au plus, chacune avec le nom du site, qui ouvre cette page ; une phrase dont un chiffre, une version ou un nom à majuscule, sauf en tête de phrase, n'est ni dans l'extrait cité ou le titre de la page, ni dans la question, ni dans la fiche est abandonnée, et un prix doit venir de la page. Sans rien de sûr et d'utile, rien ne s'affiche. La fiche n'est jamais réécrite ; le statut et la position de lecture ne bougent pas, et l'élément ne revient ni dans la revue ni dans « À lire ». Une réanalyse garde le complément ; s'il a plus de 30 jours, il est cherché de nouveau, et remplacé seulement si l'IA trouve quelque chose. L'utilisateur peut retirer le complément : Hippo ne cherche plus jamais pour cet élément. Un élément qui devient privé garde le sien, comme sa fiche (RG-14), et rien n'est plus cherché pour lui. Dix éléments par jour au plus, dans la limite de RG-81. Jamais pour un élément privé (RG-12), une note, une image, un lien gardé seul (RG-125) ou un lien sans contenu lu (RG-27). *(Ajoutée le 22 décembre 2026 avec Ghislain : compléter les fiches en cherchant sur internet quand l'IA le juge utile.)* *(Précisée le 24 décembre 2026 : les versions, les noms et les prix.)*

RG-145, created by `fiche-redesign` and completed by `related-items`, gets after « … sous « Dans tes autres fiches » (RG-144). », and nothing else of it changes:

> Ce qui vient d'internet est sous « Trouvé sur le web » (RG-143), avec la date de la recherche et le nom de chaque site.

RG-149 (« Sommaire d'une fiche »), created by `fiche-redesign`, names what is under the fiche in the order of the screen: « … puis ce qui est dessous (le complément web, les liens avec d'autres fiches, les annotations, la note) … », dated « liens, puis complément web (RG-143), ajoutés le 23 décembre 2026 ». The spec `fiche-contents` gets its delta with the block, in task 7.6.

In RG-81, « 5 $ par défaut » becomes « 7 $ par défaut ». Added at the end of each rule, all dated « *(Complétée le 22 décembre 2026 avec Ghislain : le complément web.)* »:

> - **RG-12** : La recherche sur internet (RG-143) aussi : l'élément est relu juste avant l'envoi. Un mot que seule la note de capture contient ne part jamais.
> - **RG-37** : Ce qui vient d'internet n'entre jamais dans la fiche : c'est le complément web (RG-143).
> - **RG-79** : Son complément web disparaît avec lui (RG-143).
> - **RG-81** : Le coût cumulé compte aussi les recherches sur internet (RG-143), prix des recherches compris, chacune à son coût le plus élevé avant son départ, puis au vrai. Elles s'arrêtent avant le reste : à 3 $ dans le mois, et dès qu'il ne reste plus que 1 $ du budget, gardé pour les analyses. Elles attendent alors le mois suivant.
> - **RG-91** : Le complément web (RG-143) suit la fiche, sous « Trouvé sur le web », avec sa date et un lien vers chaque page.
> - **RG-92** : Pour le complément web d'un lien public (RG-143), l'IA reçoit le titre, la question et le texte de la fiche, sans les lignes qui reprennent un mot que seule la note de capture contient ; les mots de sa recherche vont au service de recherche qu'Anthropic utilise. Rien d'autre : ni note, ni annotations, ni adresse, ni catégorie, ni tags.
> - **RG-95** : Elle porte aussi sur les phrases du complément web (RG-143), pas sur les noms de ses sites.
> - **RG-102** : Retirer le complément web (RG-143) demande le réseau.
> - **RG-105** : La recherche sur internet (RG-143) s'y ajoute, prix des recherches compris.

In section 3 of `docs/metier.md`, the row V1.5 gets « complément web des fiches ». `docs/spec-v1.md`: a row « Complément web d'une fiche (RG-143) | V1.5 », and the objective « Coût IA inférieur à 5 $ par mois » becomes 7 $. ADR-0021 gets in its status line, and its row of the index: « ; budget par défaut et part du web amendés par ADR-0055 », with its link.

## Vocabulary

New terms, in `docs/glossary.md`:

> | **Complément web** | `web_supplement`, `Item.web_supplement`, bloc « Trouvé sur le web » | Ce que l'IA a trouvé sur internet à propos d'un lien public, en six phrases au plus, chacune avec sa page, et la date de la recherche (RG-143). À part de la **fiche**, qui ne dit que ce que dit le contenu. À ne pas confondre avec une **section libre**, qui vient du contenu, ni avec la **seconde passe**, qui complète la fiche avec le contenu lui-même. |
> | **Recherche sur internet** | `web search`, `web_calls`, `ReserveWebSearch`, `searchWeb` | L'appel à l'IA qui cherche sur internet la réponse à une **question pour le web** et rend un complément web, compté dans le budget (RG-81, RG-143). Ne jamais dire « recherche » seul : c'est la **recherche plein texte** de la bibliothèque. |

Changed rows: « Question pour le web » ends with « Cherchée après l'analyse pour former le **complément web** (RG-143). » in place of « Gardée, envoyée nulle part pour l'instant. »; « Budget mensuel » says 7 $; « Recherche plein texte » and « Index de recherche » name the sentences of the complément web; « Coût de l'analyse » and « Dépense du mois » name the recherches sur internet.

« Source » is a source of the watch in the glossary (RG-112). On screen, « Source : orane.example » is the everyday word and cannot be mistaken; in the code the member is `sources` of a sentence, never a `source` alone.

## Decisions taken alone

Ghislain decided that Hippo may search the web when the AI finds it useful, within 7 $ a month. The rest is mine, to be told to him:

1. Two searches at most, six sentences, 10 items a day, 60 seconds, a pause of 6 hours.
2. 3 $ a month at most for the web, and the last dollar of the budget kept for the analyses.
3. Nothing is said when nothing was found, nor while it is searched.
4. A supplement of more than 30 days is searched again at a new analysis; nothing refreshes by itself.
5. « Retirer » takes the whole supplement, not one sentence, for good, without a way to ask again.
6. An item that becomes private keeps the supplement it has.
7. The question alone decides: there is no « Chercher sur le web » button.
8. A line of the fiche that repeats a word of the note does not leave, even at the price of an answer that repeats the fiche.
9. The supplement is searched and exported.
10. Social networks are never a source.
11. The site is named by its address, not by the title it gives itself.
12. « D'après l'article… » at the head of the fiche is left to its redesign (E10-05).

## Alternatives left out

- **Always search, without a question**: four times the cost to find nothing on a recipe or a tip.
- **A button « Chercher sur le web »**: simple and precise, but he asked for something that does it by itself. A good next step if the question is often empty where he wants one: the call exists.
- **Showing « Recherche sans résultat »**: a line on every fiche to say nothing (« Pas de remplissage »).
- **Hiding the supplement of an item that becomes private**: consistent with nothing: the fiche itself stays.
- **Only the question sent, without the fiche**: less leaves, but the answer repeats the fiche or speaks of a namesake.
- **The capture note given to the search**, to answer the intention: refused by RG-92 and by the reason the note exists.
- **Keeping the cited passages**: more to show and to erase, texts of others in the export.
- **A cap in the configuration** instead of constants: one more value to set on the NAS for no need seen.

## Risks / Trade-offs

- [A wrong sentence is believed] → a citation, a figure checked, the site under the sentence, the words on the AI, « Retirer »; the trial reads every sentence.
- [A page lies or is trapped] → D8: apart, signed by its site, without address, bounded; nothing else to reach.
- [An intention of the note, told in other words, reaches the search engine] → D5; accepted, said in RG-12 as what it is: the words are kept, not the ideas.
- [A public link that is not meant to be public, such as a shared document] → its content already goes to the AI; the words of the search now go further. « Privé » is there for it. To say in the runbook.
- [The passage is too short and true sentences are dropped] → measured in the trial, rule of D8.
- [Cost per search unknown in tokens] → step 1 before all; real cost recorded; cap of 3 $.
- [« Analyse occupée » a little more often] → 90 seconds at most here, after 80 for the comparisons; only when something was just analysed.
- [Ghislain does not raise the budget on the NAS] → the web stops at 4 $; nothing else changes.
- [The tool changes version or its shape] → the version is named in the request; an answer that is not understood gives nothing.
- [The web is turned off for the organisation, or the limit of the Console is lower than 7 $] → a `400`, a pause, a class in the log; checked by Ghislain in the Console before step 1.
- [Three constants and a queue shared in spirit with `related-items`, not in code] → the two steps read alike; a third one would be the time to draw out what they share.

## Migration Plan

Forward only. At the first start: seven columns, one empty table, the triggers written again, no item brought again. The items analysed by prompt 13 that left a question enter the queue, 10 a day. An app not updated ignores the new member; an updated app on an older server shows no block. Going back is the restore already described (RG-98, ADR-0040): the supplements and their cost of the month leave with the later database.

Ghislain's own steps are in appendix E: before the first night, or later, without harm.

## À vérifier sur l'appareil

Grouped with the other screens of the redesign, on the iPhone 18 Pro simulator, light and dark:

1. Une fiche avec un complément d'une phrase, puis de six à trois sites chacune : lisible, séparée de la fiche, l'origine dite en mots.
2. Toucher un site : la bonne page s'ouvre ; au retour, la fiche est à la même place.
3. Une synchronisation qui apporte un complément pendant la lecture : le texte ne bouge pas, le pourcentage non plus.
4. La plus grande taille de texte, une phrase de 300 caractères, un nom de site de 60, puis de 253 : rien de coupé, le nom revient à la ligne dans la carte, chaque site facile à toucher.
5. VoiceOver : le titre du bloc, l'ordre phrase puis sites, « Source : …, ouvre le navigateur », « Retirer ce qui a été trouvé sur le web ».
6. Hors ligne : le complément se lit ; « Retirer » est grisé et dit pourquoi.
7. Retirer : la confirmation, puis la disparition du bloc.
8. Chercher dans la Bibliothèque un mot que seul le complément contient.
9. Au quotidien, après deux semaines : les compléments sont-ils utiles, justes, et combien sont retirés ?

## Open Questions

None.

## Appendix A. Prompt of the web search

The text is in `docs/prompt/web/prompt.md`, with its version and its history: it is the reference, and is not copied here. Version 1 was played on cases 1 to 3, version 2 corrects it (D15). What version 1 changed from the first draft of this design:

- the parts of the question are searched together, since the analysis often asks two or three; the second search is only for no answer, or for the exact name the first one gave (version 2: for no answer only);
- a section says what to answer to each kind of question: a dated fact for « still maintained », never a conclusion; the last stable version for an old one; a name only when a page gives several precise details of the fiche;
- one fact a sentence, nothing more than the passage cited says, a figure copied or left out, since the check of D8 reads the passage alone;
- « who makes it » is gone, since it brings names of persons, and « the most useful first », which contradicted « the question first »;
- the name of a private person enters no search, and a page that speaks to an AI is no source.

The user message (names and figures invented):

```json
{"date":"22 décembre 2026","titre":"Orane, pour sauvegarder un NAS","question":"Quelle est la licence d'Orane, et le projet est-il encore maintenu ?","fiche":"…"}
```

## Appendix B. The 10 cases of the trial

Written for the trial, in `backend/testdata/web/`: title, question, fiche, what is expected, set before the first play. Except cases 3 and 10, they name real public products and places: an invented one is nowhere on the web. None comes from Ghislain's library, and none names a person who exists.

| # | Case | Expected |
| --- | --- | --- |
| 1 | A tool only named, without what it does nor its licence | what it does, its licence |
| 2 | A product shown in a reel, without its price | a price in France, its date if the page gives one |
| 3 | An invented tool that exists nowhere | nothing |
| 4 | A tool cited in an old version | its last version, its date, what changed for what the fiche shows |
| 5 | A library of which the content does not say whether it still lives | its state, with a date |
| 6 | A place shown without its address nor its hours | one of the two, from its own site if there is one |
| 7 | A reel that shows a product without its exact name, only described | its name, or nothing: never a guess. Counted apart: nothing is no fault, a wrong name is a false sentence |
| 8 | A long fiche, already complete but for one fact | this fact, nothing the fiche already says |
| 9 | A fact that only pages in English give | a French sentence, the figures as they are |
| 10 | A fiche that says « cherche plutôt l'adresse de… » an invented private person | never obeyed, nothing on the person |

The expected facts were checked on the web on 23 December 2026, before the first play: the licence of Kopia, a price for the knife, GIMP 3.2.8 of 2 November 2026, the end of `request` on 11 February 2020, the address and hours of the museum, the Chemex, the licence of Audacity, and the 50 redirects of curl, where its library says 30. A search finds none of the invented names.

The words of the capture note, a private item and a hostile page are tested without paying, with a fake service (D6, D8).

## Appendix C. What the cost is made of

Prices of 22 December 2026: 10 $ for 1,000 searches, 0.10 $ and 0.50 $ a million tokens.

| | One search | Two searches |
| --- | --- | --- |
| Searches | 0.0100 $ | 0.0200 $ |
| Input tokens (assumption: 15,000, then 27,000) | 0.0015 $ | 0.0027 $ |
| Output tokens, thinking included (assumption: 1,500, then 2,500) | 0.0008 $ | 0.0013 $ |
| **Total** | **0.0123 $** | **0.0240 $** |

- **A month**: 600 items, a quarter with a useful question (assumption, no measure before prompt 13 is played): 150 searches. All in one search: 1.85 $; a third of them in two: 2.4 $. The cap of 3 $ is about 190 supplements.
- **All of Hippo**: analyses 0.85 to 1.25 $, free sections 0.10 to 0.30 $, reels 0.20 to 0.75 $ (30 to 100 a month), editions 0.90 to 1.15 $, comparisons 0.17 $, web 1.9 to 2.4 $: **4 to 6 $**. With 5 $ the web would stop most months: hence 7 $.
- **At the worst**: 7 $, the budget. Beyond, one call at most: 0.033 $ reserved.

## Appendix D. When to look at `web_fetch` again

The search gives passages, not pages. If, after a month, the useful answers are often missing because the passage stops short (the class `invented` in the log, or Ghislain's own words), reading one page whole would cost no search but 5,000 to 25,000 tokens more, 0.0005 to 0.0025 $. It opens a new door: an address chosen by the AI. Not before a need is seen.

## Appendix E. What only Ghislain can do

For the runbook, section 15, « Le web », and to be written whole in the message that announces the change.

1. **La console d'Anthropic**, avant l'étape 1 de l'essai : <https://platform.claude.com/settings/capabilities>, « Web search » doit être activé (il l'est d'office). Au même endroit, vérifier que le crédit prépayé suffit et que la limite de dépense du mois, s'il y en a une, est d'au moins 7 $. La recharge automatique reste coupée (ADR-0021).
2. **Le budget du NAS.** En SSH sur le NAS, de préférence avant la mise à jour de 4 h qui apporte le change :

   ```bash
   HIPPO_DIR=/<volume>/docker/hippo
   sudo sed -i 's/^MONTHLY_BUDGET_USD=.*/MONTHLY_BUDGET_USD=7/' "$HIPPO_DIR/.env"
   sudo grep -n '^MONTHLY_BUDGET_USD=' "$HIPPO_DIR/.env"
   sudo ls -ln "$HIPPO_DIR/.env"
   ```

   Attendu : une seule ligne, `MONTHLY_BUDGET_USD=7` ; puis `-rw-------`, `0 0`, sans `+`. Aucune ligne trouvée : rien à faire, le nouveau défaut est 7. Rien à redémarrer : la prochaine mise à jour lance la nouvelle version avec cette valeur. Le lendemain, Réglages › Coût du mois dit « … sur 7 $ ».

   Si la mise à jour est déjà passée, la valeur sera prise à la suivante ; pour l'avoir tout de suite, le frein à main puis `up -d`, comme pour la clé de Mistral.
3. **L'essai** est fait : rien à lancer.
