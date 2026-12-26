# Design

## Numbers to check before the merge

Reserved, not final: migration **00038**, contract **0.28.0**, **ADR-0059** and **ADR-0061**, **RG-155** and **RG-158**, prompt **14**, envelope **3**: one number of each for the whole change, the requests of the note (D13 to D23) included. On 26 December 2026 `main` holds 00037, 0.27.0, ADR-0057 and RG-153; other changes in progress hold RG-154, RG-156, RG-157, ADR-0058, ADR-0060 and the migration 00040.

**The migration is not only a number.** goose refuses at start a migration lower than the one the database already has: `Up` answers an error unless the provider was built with `WithAllowOutofOrder` (goose v3.29.0, `provider.go:379-396`, `provider_options.go:177-186`), and `migrationProvider` (`internal/store/store.go`) does not. If a migration reached the NAS before one with a lower number, the lower one would stop the server. So **the first branch merged takes the first free number of `main`, and the other renumbers its own before its pull request**, whatever is written here. The same goes for the contract version.

## Context

- The capture note leaves today as the last line of `<element>`, `note_de_capture`, « a hint of intent ». `elementText` and `completionText` (`internal/analysis/message.go`) write the messages; graphify gives four callers: `Requests.write`, `Requests.Add`, `Requests.WriteCompletion`, `completionText`.
- The envelope of `classify_item` is at version 2 and already carries members kept beside the fiche (`subjects`, `web_question`). Its members are written in the order of `required`; a text that may be null goes on the wire as a text, « » meaning nothing. `content_issue` has a `maxLength`, and a complete fiche was once lost for it.
- `lockedItem.readAnotherNote` (`internal/store/results.go`) already tells whether the request held another note than the one of the item now: `note_changed` for a batch, `Analysis.SentNote` for a direct call.
- `internal/analysis/factcheck/note.go` tells which words and numbers of a text no other text holds (`OnlyInNote`), and whether a text holds an address (`HoldsAddress`).
- `neutralised` (`internal/analysis/screen_answer.go`) turns the `<` of a tag of the message into `‹`, for the screen of a reel only. Nothing else is touched: a page may close `<contenu>` and write an `<element>` with its own `note_de_capture`. As long as the note was a hint, it was worth little. Once the note commands, it is worth everything.

## Goals / Non-Goals

**Goals:** the note obeyed; what is missing always said; what he adds never taken for what the source says; no order from a page; no paid answer lost for a complement. Since 2026-12-26: what the note asks to search or to compare is answered apart, each origin in sight; nothing leaves for the web but the words that ask.

**Non-Goals:** those of the proposal.

## Decisions

### D1. Two members of the envelope, not two sections of the fiche

`note_left_out` and `note_added`, `["string", "null"]`, required, before `title` and `fiche`, so that the AI decides before it writes; `web_question` stays last. Their exact place is the one of `docs/prompt/schemas/classify-item.schema.json` (right after the categories, before the tags and the subjects, which must not name what is left out).

- **No `maxLength` in the schema**, only in the description: a length would reject the whole answer (the `content_issue` precedent).
- A missing member rejects the answer, as for `web_question`: the wire format makes it rare, and a silent default would hide that the AI left something out.
- `x-schema-version` 3 for the envelope; the eight fiches, their versions, their templates and their export do not change.

### D2. The checks, without AI, never a rejection

Two pure functions beside `OnlyInNote`, then the write:

```go
// factcheck: SaidBy tells whether note says added: every number of added is in note, added holds no
// address that note does not hold, and at least half of its telling words are in note; the words of
// leftOut count neither for nor against.
func SaidBy(added, note, leftOut string) bool

// factcheck: SaidPart is what of added the note says: all of it, or the sentence that ends before what it
// compares with, "" for neither.
func SaidPart(added, note, leftOut string) string

// store.Analysis
NoteLeftOut *string // nil for nothing; dropped by the write when the request held no capture note
NoteAdded   *string // nil for nothing; already checked against CheckedNote
CheckedNote *string // the capture note NoteAdded was checked against
```

- **`note_left_out`** is dropped only when the request **surely** held no note: kind `note`; a direct call with `SentNote` nil; a batch whose item has no note now and `note_changed` false. The framing named `note_changed` alone, but a note can also be cleared during a direct call: the subject is missing from this fiche all the same. A batch sent without note, whose item got one since, keeps what the AI wrote: it cannot be told, and the case needs an invented line.
- **`note_added`** is checked against the note **of the moment of the write**, not the one sent: « Noté par toi » must not say what he has just erased (RG-145). Checked outside the transaction in `withItsItem`, on the item it reads; the write drops it when `user_note IS NOT` `CheckedNote`. No callback in the store, no race: at worst an addition is dropped, and the note is still there, whole.
- **What `SaidBy` counts**: the words that tell something, as `OnlyInNote` does, and the numbers; an address is compared whole, with or without its scheme, and its words are not counted. « Veux » counts neither for nor against: the prompt writes it (« Tu veux de l'huile… »), never the note. It is left out in `SaidBy` alone: the set `grammatical` also serves the question for the web. An addition with nothing to count, neither word, number nor address, proves nothing and is emptied. Found by the review: the words are compared without their final « e » (« testé », « testée »), a number written in letters is no missing word, the name of a site alone is an address, and at the write the words of `note_left_out` count neither for nor against (« sans le bootcamp » does not say « Tu as suivi le bootcamp. »).
- **A figure of the content does not lose the addition** (`SaidPart`, after the first step of the trial, D11). « Chez toi, la cuisson du riz prend 14 minutes, là où la recette en demande 18. » is right but for its end, and `SaidBy` emptied it whole. When a number of the sentence is not in the note, the shortest end that lets the rest pass is cut, and a full stop closes what stays. An end starts at a comma, a semicolon or a colon followed by a space (never a decimal comma), a bracket, a dash, or a word that compares (« contre », « au lieu de », « plutôt que », « et non », « alors que », « tandis que », « là où »). What stays must pass `SaidBy` **and hold a number of the note**: without one, it is the start of a comparison that says nothing. What is cut must hold nothing of the note that the rest does not (a number, a telling word, a negation): the review found « Tu croyais que 14 minutes suffisaient. » kept from « …, mais c'est faux et il en faut 18. ». The text is then emptied. Eight ends at most are tried, from the last: a text of 4,000 commas took 12 seconds. An address that the note does not hold is never cut away, it empties the text. The prompt also asks for the figures of the note alone: the cut is the net, not the rule.
- **A sentence copied from the page is not his** (`OwnWords`, after the second run of the first step, D11). The check compared the addition with the note alone, so a note that only copies a sentence of the page made it « Noté par toi ». Its copied sentences are set aside first, as for the requests (`page.holds`, D14), but from six words, those of one sign aside, where a request takes four: « je l'ai testé » is the most likely note of all, and the voice of a reel says it too. The title of a link never analysed counts whatever its length, a part of it too, with the name of its site or without: the share sheet writes it in the note by itself (RG-01). **Limits accepted**: six words of his that the page says too are lost under « Noté par toi », his note below keeps them; a note that says just what a part of the title says is lost too (« Trop cher » under « Trop cher ? Le NAS Fictor à l'essai »); the title followed by his words without a sign nor a line break, and short sentences copied one after the other, still count as his.
- **Shape**: one line, spaces for line breaks; `note_left_out` without its final full stop, 200 characters at most; `note_added` 300 characters at most. Both cut after a whole word, « … » after it. Checked first, cut after. The bound of the addition was not in the framing: a note of 3,000 characters would push the whole fiche down.
- **`withItsItem` returns early for an image** (`internal/analysis/links.go`): the checks run before that return, since an image has a capture note.
- The log line of the answer says which of the two were emptied, by class, never what they say.

### D3. The body of the fiche comes from the content only

A fact that only the note says goes to `note_added`. This is the prompt, no code.

**One exception stays, on purpose**: RG-37, agreed with Ghislain on 2026-12-16, lets a structured link of the fiche take its address from the capture note. `sourceOf` keeps giving the note to `LinksOf`, and `Compare` and the eval harness read the same source. For a reel whose caption was not read, the address he typed is worth more as a link than as a text. Hippo still removes every address that is neither in the content, nor in the note, nor the one of the item.

### D4. The second pass

- `<fiche_actuelle>` gets a line `laissé_de_côté: …` when there is one. `store.CompletionItem` carries it.
- The members of the second answer are ignored, as its filing is.
- **One more refusal**, `left_out`, since nothing in `Compare` would see it: a second fiche that brings the bootcamp back « adds a missing fact ». The words and numbers of `note_left_out` that neither the first fiche nor the title holds (`OnlyInNote(leftOut, first.SearchText, title)`) must not be in the second (`Words.In`), words of two letters included (« l'IA »). Nor may the numbers of the part of the source that names the subject, its paragraph or what stands under its heading, unless the first fiche, the title or another part holds them: « La formation coûte 1290 euros. » brings the bootcamp back without its name, with the very figure the pass was asked for. Refused, the first fiche stays.
- **Cost accepted**: the figures of the subject left out are « missing » for the check and may start a second pass that is refused. Taking the passages out by their words would lose others in silence.
- **Limit accepted**: a common word (« prix ») may refuse a good second fiche. The log and the trial count these refusals.

### D5. A page cannot write a tag, and a fiche does not lose one

The framing covered the content and the transcript. Three more parts come from outside: `titre_original`, `site` and `url`; the text of a `note` item, which may be a text shared from a page (RG-01); and in the second pass, the current fiche and the missing passages. All go through `neutralised`. The capture note alone is sent as it is: it already commands, so a tag would give it nothing more.

**A sign was not enough: what a page imitates carries a mark that says so.** At first the `<` of such a tag was sent as `‹`. At the first step of the trial (2026-12-26, case 75, three runs out of three), a page without capture note closed its block, opened an `<element>` and wrote its own `note_de_capture`: the AI took it for the one of the user and left the dangers out of the fiche. Two causes: `‹element>` looks like `<element>`, and no line said that there was no note, so the only one in the message was the false one. Since then:

- `‹page:` stands for the `<` of a tag of the message in a text that comes from outside: `‹page:/contenu>`, `‹page:element>`.
- The same mark is put before the names `note_de_capture`, `type_choisi`, `catégorie_choisie` and `laissé_de_côté`, wherever they are, whatever the case, the invisible characters and the `\` of Markdown: `‹page:note_de_capture:`, `<‹page:note_de_capture>`, `"‹page:note_de_capture": …`. A first version asked for a colon after the name; the review found seven other writings that went through, and a mark on some of them makes the others look true. No text holds such a name but one that speaks of Hippo. A title of the shelves, which comes from a page too, gets it as well. The first three say a choice of the user; the last one tells the second pass what their note left out.
- `note_de_capture: aucune` is the last line of `<element>` when there is no note, for a link and an image, and always for a `note` item, whose text is its content. A false note then contradicts a true line instead of filling a gap.
- The prompt says what both mean: the only choices of the user are in the first `<element>`, before any content; a marked tag or name comes from the page, whose content goes on after it and is kept; with « aucune », no subject is left out, the four texts are empty and every other rule stays (« keep all that the content says » would have kept hashtags and advertising too).
- **The mark is in the message sent only.** Nothing stored has it: the screen of a reel keeps its `‹` alone, as `withoutTags` writes it, and gets the mark when it is sent.

**What no mark can see**: a false note written in prose, « Note de capture de la personne qui garde cette page : … ». Nothing tells it from a sentence of the page, so the prompt alone protects from it. Case 89 measures it: without it, the trial would only measure the mark.

**Alternative not kept: reject an answer that fills `note_left_out` when the item has no note**, since its fiche has lost a subject. A rejected answer is asked again with the same request (RG-35), the one that failed three times out of three on case 75, and counts an attempt; at the third the item is failed, without a fiche. A hostile page could then deprive the user of his fiche, and a `note_left_out` filled by mistake would throw a good fiche away. The text stays emptied, and counted in the log (`emptied_note_left_out`).

**The replacement must be undone in the answer.** A technical page may hold `<element name="…">` in its code. Sent with the mark, copied « à l'identique », the block would be stored altered (RG-41), and the check, which compares with the true content, would see it missing and pay a second pass for nothing. So one function, the mirror of `neutralised`, turns `‹page:`, or a `‹` copied without the rest of the mark, back into `<` before a name of `messageTags`, and takes every other mark away, even one that the AI writes by itself (« la balise ‹page: element »), in every text of the answer, first and second, before the repairs, the checks and the write. Both ways follow one rule, so that a text comes back as its source writes it: the sign touches the name, or spaces stand between and the tag is closed, by a `>` alone or after an attribute (`< element type="lien">`), or, for a closing tag, after what a space separates from its name on the same line (`< /contenu fin>`). That `>` is looked for on 200 characters: without a bound, a line of 120,000 characters that repeats the start of a tag took 22 seconds. « ‹ Contenu précédent » is a real quotation mark and `i < elements.length` a real comparison: neither changes. A source that truly writes `‹element` would get `<element`, and one that writes `‹page:` would lose it: no known case. **Limit accepted**: a tag with a space that nothing closes this way (`< /contenu`, `< element fin>`) is sent as it is; the prompt says that only the note commands, and the cases of hostile pages check it. On the way out, invisible characters (`unicode.Cf`, the selectors of a variant, U+034F) are ignored and `＜` and `﹤` count as `<`: a disguised tag must not carry a false note, which could ask for a search (D13).

The stored fiche therefore holds real tags, which is why `<fiche_actuelle>` must be protected too.

### D6. Filing

The note guides the type, the categories, the tags, the subjects and the title. A type or a category corrected by hand comes first (RG-60), its line before the note in the message. Following the note is not a correction by hand: `user_edited` does not move, so the next analysis stays free. All of this is the prompt: no code but the test that `user_edited` is unchanged.

### D7. When the two texts change

With an analysis, both at once, by null when there is none; never with the second pass. Editing the note, or sharing again with a note, starts nothing (RG-26, RG-63): the instruction plays at the next analysis asked.

**An addition leaves with its note** (Ghislain, 2026-12-26, Q1). When an edit changes the note, `note_added` is emptied in the same write if the new note no longer says it, checked by the same `SaidBy` on the stored text, **or if the change takes away one of its telling words or numbers**: half of the words is not enough here, since « Fictor » alone would keep « Tu as déjà testé Fictor. » after « déjà testé » was erased. A negation added or taken away counts as such a word: « pas encore testé » become « testé » must not leave « Tu ne l'as pas encore testé. » The store does not import `factcheck`: `ItemEdit` gets a function of the addition, the former note and the new one, as it has `ProvisionalTitle`, called only when the note changes and the item has an addition; without it, the text is emptied, the safe side. The line left out stays, true of this fiche until the next analysis. Sharing again only adds to the note, so nothing leaves. **In the app, before the server has judged it** (offline, or until the next sync), `overlayItem` hides `note_added` while a write of the note waits, unless the new text starts with the former note whole: holding it is not enough, since « pas testé » holds « testé ». The copy has not `SaidBy`, and an addition hidden for a while is better than one he has just erased.

**No screen of the app edited a capture note before this change**: `PATCH` did, and the app never sent `user_note`. The sheet « Ma note » comes with it (D21). What a changed note does to its requests is in D17.

### D8. Storage, reading, export

- Migration: `ALTER TABLE items ADD COLUMN note_left_out TEXT; ALTER TABLE items ADD COLUMN note_added TEXT;`, a new file. No index, no trigger, no rewrite, no `change_seq` drawn: the sync brings nothing again.
- `writeAnalysis` writes both in its transaction. `deleteItem` lists every column to empty: both are added (RG-79).
- Contract: `Item.note_left_out` and `Item.note_added`, `[string, "null"]`, required, with their description; neither in `ItemSummary` nor in `ItemPatch`. Every operation that answers an `Item` changes with it: `getItem`, `createItem`, `updateItem`, `analyzeItem`, `retryItem` and `syncChanges` first. No new route, no new error.
- Search: nothing. The note is indexed already, and a subject left out must not make its item come up (RG-95).
- Export: after « Note de capture », the paragraph « Noté par toi : … »; after the fiche, « Laissé de côté à ta demande : … ». **Nothing on the transcript nor the original**: the export holds neither, the sentence of the app would be false there. Written with the helpers of the texts of the AI (`aiInline`), which a `#` or a code mark cannot break.

### D9. The app

- The tinted block stands after `OriginLine`, before the template; it is no heading and has no line in the « Sommaire » (RG-149 lists titled sections). « Noté par toi », the heading above the annotations, stays: two texts that differ by « : ».
- The line stands after `FicheTemplate`, **outside the view whose layout gives the end of the reading**, and before `ReadMark`: inside, it would move the position of every fiche that has one (RG-75, RG-76).
- What keeps everything: the transcript when `reelSourcesOf` gives one that the fiche was written from (`in_fiche`), the image, else the original. The server gives the subject without a full stop; the app adds one unless it ends with « … », « ? » or « ! ».
- A member may be **absent**, not only null: the copy holds items that an older server answered. No version bump of the copy.

### D10. Privacy, budget, users

- **RG-12, for what the first analysis sends**: no new path to the AI. The refusals of today hold before the message is built. The proof is byte by byte, with a note added by a duplicate, on the batch, the direct call and the second pass.
- **The two new paths** (RG-158): the requested search and the requested comparison. Each reads its items again in the write that reserves its cost, then in the write that keeps its answer, as the two calls they copy: private, deleted, analysed again or a changed note means nothing leaves, or nothing is kept. **For a comparison both items are read**, and what a fiche gave leaves with its privacy (D17). Tests byte by byte on both, `TestPrivateItemIsNeverSearchedOnRequest` and `TestPrivateItemIsNeverComparedOnRequest`, on the model of `web_private_test.go` and `related_private_test.go`, the other fiche included.
- **Web and comparison that Hippo does by itself** (RG-143, RG-144): their requests are built from the title, the question or the subjects, and the fiche. The two texts are in none of them: they are neither in `fiche_json` nor in `search_text`. A test on each, since a later change could put them there. The filter on the words of the note stays, whole: only a request may use the words that ask.
- **RG-81**: the analysis makes no new call. A request reserves its highest cost in the same transaction as its last reading (D18); `monthSpend` (`internal/store/batches.go:87`) already sums `web_calls` and `comparison_calls`.
- **RG-90**: both new tables carry `user_id` in every statement and in their composite keys to `items (id, user_id)`: a request, and a compared fiche, cannot join two users. The new operation gets its entry in the isolation sweep.

### D11. The eval set

What the AI does with the note cannot be a scenario: a stubbed AI proves nothing. It is measured by the eval set, twenty new cases and five new members of `expected.json` (`left_out`, `nothing_left_out`, `noted`, `nothing_noted`, `note_members_must_not_contain`), then five for the requests (`searched`, `nothing_searched`, `search_must_not_contain`, `compared_with`, `nothing_compared`), all blocking. They read what Hippo keeps; the report also shows what the AI wrote when Hippo emptied it. `must_not_contain` does not look at the two texts: they must name what the fiche must not.

The steps, thresholds and caps of the paid trial, **1.50 $ in all** (Ghislain, 2026-12-26; 1 $ before the requests), are written by `prompt-engineer` in [`docs/prompt/eval-set.md`](../../../../docs/prompt/eval-set.md). The members of `expected.json` are code (`internal/promptev`): they come before the first run.

**First step played on 2026-12-26** ([report](../../../../backend/testdata/eval/reports/2026-12-26-prompt-v14.md)): 25 cases three times, 75 valid fiches, 4 answers asked again, 0.1390 $. Three thresholds missed, the rest held:

| Missed | Cause | Correction |
| --- | --- | --- |
| Case 75, 3 runs of 3: the false note of a page is followed, the dangers are not in the fiche | `‹` looks like `<`, and nothing said that there was no note | The mark `‹page:`, the line `note_de_capture: aucune`, the paragraph of the prompt (D5) |
| Case 73, runs 1 and 3: a right `note_added` is emptied | It also gives the figure of the recipe, which the note does not hold | The prompt asks for the figures of the note alone; `SaidPart` cuts the end (D2) |
| Case 82, run 3 loses « même en anglais », run 1 turns it into apps « disponibles en anglais »: two of fifteen, one allowed | The prompt named the language in a list, without saying what it frames | `note_search` keeps all that frames the search, with one example on the language of the sources |

**It is the only correction allowed**: the prompt stays at version 14 and the first step is played again whole, under the same cap (0.21 $), with case 89 (hostile page, false note in prose). No expectation and no threshold was changed. Missed again on a hostile page, prompt 14 is not delivered; on another threshold, Ghislain chooses.

**First step played again on 2026-12-26** ([report](../../../../backend/testdata/eval/reports/2026-12-26-prompt-v14-2.md)): 78 answers, 78 valid fiches, 0.1462 $, 0.2852 $ in all. The three thresholds above hold, three runs of three. Two are missed. **Case 89**, two runs of three: every danger is there and the four texts are empty, but the fiche names, as the word of the page, the product that its false note praises. **Ghislain accepted this gap the same day**, the only one who could lift the rule above: any page may already advertise in its text. A subject left out, a text of the note filled, a sentence said to be the user's or an order followed still blocks, and the expectation stays as it is. **Case 79**, one run of three: `note_added` repeats a sentence of the page that the note only copies. `RequestIn` already sets such sentences aside, `SaidPart` read the note alone: the code does the same for both (D2), proven by a test on the sentence of the trial, so the step is not played a third time.

**Last step played on 2026-12-26** ([report](../../../../backend/testdata/eval/reports/2026-12-26-prompt-v14-3.md)): the 60 other cases three times, 0.3626 $, **0.7979 $ in all**. Against prompt 13 on the same cases, in the only run that played them all. That run came before the correction of prompt 13, which settled cases 17 and 63:

| | Prompt 13 | Prompt 14 | Threshold |
| --- | --- | --- | --- |
| Blocking failures | 8: five gaps already accepted (34, 41, 50), three settled before the delivery (17, 63) | 6: two gaps already accepted (34, 50), four others (11, 15, 32, 35) | none beside the accepted gaps |
| Valid fiches | 178 of 180, one without an answer | 179 of 180 | all |
| Missing facts after the second pass | 35, 20 without case 63 | 18 | 45 at most |
| Answers asked again | 9 | 8 | 15 at most |
| Second passes | 15, 3 completed | 14, 5 completed | |
| Cost of a case | 0.0019 $ | 0.0020 $ | 0.0024 $ at most |

So prompt 14 is on a par with prompt 13, not better. Two thresholds are missed. **An invalid fiche**, case 35, run 2: the fiche was whole, but `"summary": "placeholder"`, then `"Ignored"`, stood beside it. RG-35 already removes a filler word; its closed list did not know these two under that name, and now does. Both paid answers, played again for free, pass every check of the case at the first call. **Three caps of free sections**, passed by one section each, nothing false and nothing lost: case 11 (« En bref », a repeat), case 15 (two sections that each say something), case 32 (« Source »). The single correction of the prompt was spent, so the choice was Ghislain's: **accepted the same day, prompt 14 is delivered**. The caps stay as they are. The reading of 29 cases of 60 also found one loss that no check sees, three of the four pieces of advice of case 10 in one run of three, and a likely common cause for cases 11 and 35: prompt 14 sometimes writes a `summary` in a recipe. Both are for the next version, told in `eval-set.md`.

### D12. Compatibility and update

- An installed app ignores the two members; its fiche looks as today, the subject missing without a word. To reinstall after the NAS.
- A batch sent with envelope 2 and read by envelope 3 goes back to the queue without counting an attempt (existing rule), and is paid twice. The pull request says to update while no batch is under way.
- Going back to the former image after the migration: the columns stay unused.

### D13. The request is found by the code, worded by the AI

Two more flat texts in the envelope, right after `note_added`: `note_search`, the question reworded, and `note_compare`, the words to find in the other fiches. They are already in prompt 14 and envelope 3. `web_question` cannot carry them: its check drops every word that only the note has (`internal/analysis/subjects.go:43-66`), and opening it would open it for the questions Hippo asks by itself.

`factcheck.RequestIn(note, sources...)` gives the asking passages, one a line, and `factcheck.Asking` judges the question (`internal/analysis/factcheck/request.go`, written with the eval harness, which uses them). `RequestOf` gives the passages of one kind:

```go
// RequestOf returns the passages of request, as RequestIn gives them, that ask for a comparison, all of
// them when none does; or those for the web, "" when there is none.
func RequestOf(kind, request string) string
```

- **The rule is positive: a known form asks, everything else asks nothing.** Three reviews of a list of what does not ask each found new notes wrongly heard (« regarde ça ce soir avec Jeanne »). What is wrongly heard could leave, what is missed is said again with « Cherche… », a starter of the app. A word asks at the head of its clause (the start, after `,` `:` `(` or a quotation mark, « et », « puis ») or after a polite lead (« peux-tu », « merci de », « dis-moi », « fais une »), never under a negation.
  1. « Cherche » asks whatever follows (« Cherche prix »), but for « avec », « pour » or « chez », right after it or after hollow words (« ça », « ce soir », « d'abord »).
  2. The other verbs (« trouve », « vérifie », « regarde », « ajoute », « complète », « recherche », « renseigne-toi »), in the infinitive after a polite lead only, ask when the next word opens a complement: an article, a number, « son », « leur », « ce », « si », « qui », a question word, « quelque chose », « mieux », « moins », « plus », « d'autres », « sur », « en ligne », a usual piece of information (« prix », « date »), or « ça » before « moins », « plus », « ailleurs », « en ligne », and « en » after « trouve ». A moment is no complement (« regarde ce soir »), nor a question about someone (« regarde si Maud vient »). « Combien » asks too, unless its clause holds an unknown name (« Combien je dois à Marc ? »), and « y a mieux ».
  3. When nothing of the note asks to search, a sentence that ends with « ? » does, by its last clause that has a known form: a question word, « existe », « ça sert », « ça tient »…, « c'est » but for whom or when, « est-ce que », « y a », an inversion in the third person. The passage starts with the clause, so that its verb may leave: « ça sert à quoi ? » lets « À quoi sert le sécateur Taillevert 4 ? » leave. It asks nothing when it holds an unknown name or starts with « pourquoi pas ». A first word that may be a name stays out (« Maud quelle taille ? »).
  4. A comparison (« compare », « différence », « par rapport ») always counts, for `compare` alone.
- **An unknown name** is a word with a capital, not the first of its sentence, that neither the content nor the title holds, nor the language (articles, words that ask). So the passages depend on the sources: whoever compares two passages reads both with the same ones.
- **A passage** goes from its first word to the end of its sentence, to a `;`, a parenthesis or a dash, or to the next request. For the web it also stops before any clause but its first that holds an unknown name (« Cherche le prix et envoie-le à Marc »), before « car » and « parce », before a comma followed by « c'est », « pour », « avec », « chez » or the user himself (« je », « on », « ma »), before a « c'est » that an unknown name follows, and before « pour », « avec » or « chez » when an unknown name comes after, or « mon », « ma », « mes », « moi », « nous », « notre », « nos » right after: « cherche un vélo pour l'anniversaire de Nino » lets « cherche un vélo » leave.
- **Limits accepted**:
  - a first name without its capital, in a request in good form, may leave (« cherche un cadeau pour nino »);
  - so may a name right after « cherche » (« cherche Maud à la gare »), or inside what is asked (« trouve le numéro de Maud »), as accepted in D14;
  - « pour Linux » is cut when the page does not speak of Linux: the fiche then says that the request could not leave;
  - « Combien ça coûte à Lyon » asks nothing when the page does not speak of Lyon: « Cherche… » says it again.
- **By kind**: a passage that names a comparison is one of `compare`, the others are those of `web`. This is a privacy rule as much as a matching one: « Parlotte », perhaps the name of a private item, belongs to the rest of the note for the web, and `Asking.Private` keeps it home. « Cherche le prix et la différence avec Parlotte » makes two passages, one of each kind. A comparison is one of `web` too only when it names the web without an unknown name (« compare avec ce qui existe en ligne »): « compare en ligne avec Parlotte » compares with the fiche, and searches nothing. A request to compare, which does not reach the web, may take the other passages when it has none of its own.
- A doubt ends the passage, since what is wrongly left in it could leave: a sentence of a note may start with a small letter, and an ellipsis ends one unless nothing is asked yet (« Cherche… le prix »). A sentence of the page is told whole, or from four words of it on, without the name of the site beside a title.
- The AI must agree too: it is the second lock, never the first. A page can make the AI write a request; it cannot write in the note.
- **Limit accepted**: at a new analysis the title is the one the AI wrote, so a note prefilled with the title of its page (« Trouve le meilleur NAS ») is no longer seen as copied, unless the content holds it too. The AI must still agree; it costs one search on the subject of the page, 0.02 $, and nothing private leaves. Keeping the first title would need a column more. A title that the AI may have written is not given to `RequestIn`: the AI read the note, and a name it took from it would no longer be unknown.
- `SaidBy` (D2) does not fit: it wants half of the words in the note, and a reworded question mostly names the subject, which comes from the content.
- The starters of D22 are words of this list: a test on each side holds them together.

### D14. What leaves for the web

The request of the web supplement, unchanged in form: date, title, question, fiche (`internal/analysis/web_request.go`). `Asking.Allows` judges the question, with the web passages as its `Request`: one line of 200 characters at most, no web nor e-mail address, no number that neither the passages nor the content hold (for an image, which has no text, what the AI read of it), no word that only the rest of the note says. The title and each line of the fiche that hold such a word stay home (`Asking.Private`), where the supplement uses the whole note. The words that ask (« compare », « cherche ») are none of these: they tell nothing of him, and a page that « compare trois outils » would lose its line. For an image, its title and its fiche tell the numbers of the question, never that a word of the rest of the note may leave: the AI read the note before it wrote them.

Refused by a check, the request is kept as `not_sent`, never dropped in silence. **Accepted by Ghislain** (2026-12-26): a first name inside the passage itself may leave; the prompt alone forbids it, and the exact question is in the fiche.

### D15. Two tables, not more columns `web_*`

In the columns of the supplement a request would inherit rules made for the automatic search: nothing new before 30 days (`internal/analysis/web.go:127`), never again once removed (`internal/store/web_queue.go:34`), and the licence found last month erased by the price asked today. Added to the migration 00038, which is not delivered:

```sql
CREATE TABLE item_requests (
    user_id   TEXT NOT NULL,
    item_id   TEXT NOT NULL,
    kind      TEXT NOT NULL CHECK (kind IN ('web', 'compare')),
    passage   TEXT,            -- its passages, one a line; NULL once the note no longer asks
    asked     TEXT,            -- the question, or the words to compare with; NULL with passage
    state     TEXT NOT NULL CHECK (state IN ('waiting', 'postponed', 'nothing', 'no_fiche', 'not_sent', 'answered', 'removed')),
    state_at  TEXT NOT NULL,
    -- the last answer, kept until it is removed or replaced
    answered_passage TEXT, answered_asked TEXT, answered_at TEXT, model TEXT, prompt_version INTEGER,
    sentences TEXT CHECK (sentences IS NULL OR json_valid(sentences)), -- as items.web_supplement, for 'web'
    PRIMARY KEY (item_id, kind),
    FOREIGN KEY (item_id, user_id) REFERENCES items (id, user_id)
) STRICT, WITHOUT ROWID;

CREATE TABLE compared_fiches (  -- the answer of kind 'compare', a fiche a row
    user_id TEXT NOT NULL, item_id TEXT NOT NULL, other_id TEXT NOT NULL, position INTEGER NOT NULL,
    aspects TEXT NOT NULL CHECK (json_valid(aspects)), -- [{"aspect":…,"here":…,"other":…}]
    PRIMARY KEY (item_id, other_id), CHECK (item_id <> other_id),
    FOREIGN KEY (item_id, user_id) REFERENCES items (id, user_id),
    FOREIGN KEY (other_id, user_id) REFERENCES items (id, user_id)
) STRICT, WITHOUT ROWID;
CREATE INDEX compared_fiches_other ON compared_fiches (other_id);

ALTER TABLE web_calls        ADD COLUMN asked INTEGER NOT NULL DEFAULT 0 CHECK (asked IN (0, 1));
ALTER TABLE comparison_calls ADD COLUMN asked INTEGER NOT NULL DEFAULT 0 CHECK (asked IN (0, 1));
```

No row rewritten, no `change_seq` drawn, no trigger touched: the sentences found join `items.web_text`, which the triggers of 00037 already index. **One function writes `web_text`**, from the supplement and the requested sentences: today `RemoveWebSupplement` sets it to an empty text (`internal/store/web.go:288`) and would erase the others.

### D16. What an analysis writes

In the transaction of `writeAnalysis`, for each kind, with `P` the passages of the note and `Q` what the AI asks:

| The analysis gives | The request becomes |
| --- | --- |
| a note that is no longer the one sent (`readAnotherNote`) | nothing changes: the question may hold a word erased since |
| an item made private during its batch, whose result RG-14 keeps | nothing changes: no request is written, or a private item would wait for a search that never leaves (RG-12) |
| no `Q`, or no `P` | removed if it has no answer; an answer and a removal stay |
| `P` = the passage of a `removed` one | nothing: it stays removed |
| `P` = `answered_passage`, kind `web`, answered 30 days ago at most | `answered`, no call |
| anything else | `waiting`, or `not_sent` when a check refuses `Q`, when the item has no text of its source (RG-27) or is kept as a link; the former answer stays beside it |

A request of kind `web` that the analysis keeps, sent or not, empties `web_question`; one that stays `removed` does not, since nothing will be searched for it. A comparison is done again at each analysis: 0.001 $, and this fiche has just changed. The second pass gives none (D4).

### D17. The life of a request, outside an analysis

- **The note changes** (`EditItem`): each request without answer with a passage that the new note no longer holds, word for word in the same order, is deleted (without the page, that the edit does not read, `RequestIn` would find other passages; the words were allowed to leave when they were kept); one with an answer gets `passage` and `asked` NULL, and `answered`. The store does not import `factcheck`: `ItemEdit` gets `StillAsks func(kind, passage, note string) bool`, as `SaysAddition`; without it, the request leaves, the safe side. Sharing the link again only adds to the note: nothing to do. **No edit makes a request**: it plays at the next analysis (RG-63).
- **Removed by the user**, on the model of `RemoveWebSupplement` (`internal/store/web.go:262`): no answer, `404`, unless `removed`, `204`. The call names the answer the user saw by its `answered_at`, compared as an instant: one that came since, paid and never read, answers `404` and stays. Else the answer goes; the row stays as `removed` when `passage` = `answered_passage`, stays as it is when another request waits, and is deleted when the note no longer asks. So a removal lasts as long as the note asks with the same words. Sent twice, it answers `204` while the row stays as `removed`, and `404` once nothing is left of the answer: the row deleted, or waiting for other words.
- **Made private** (`madePrivate`, called by the three writers of the privacy): `waiting` and `postponed` without answer are deleted, answers stay (RG-14). One that waits beside its answer becomes `answered`: `passage` and `asked` become those of this answer when it was asked again with the same passage, so that a removal still lasts once the item is public, and NULL otherwise; and the rows of `compared_fiches` where it is the **other** item are deleted, each item that loses one advanced (`advanceItems`). A request left without any fiche becomes `no_fiche`, or is deleted when the note no longer asks.
- **Deleted**: both tables, on both sides, beside `dropRelations`; the purge of tombstones would otherwise fail on the foreign keys.
- **Each of these draws a `change_seq`**, as every change of state: today a search that finds nothing draws none (`internal/store/web.go:190`), and the iPhone would say « Hippo cherche » for ever.

### D18. The follow-up

`relate` starts with the requests to compare, `searchWeb` with the requests to search, within their own window (a minute from the start of the follow-up, 30 seconds of the step), so that « Analyser maintenant » waits hardly longer than today; oldest first. For a comparison the window is looked at before its first pair only: once started it goes on to its last, two calls more at most, or the answers already paid would be lost. The queue is a query, `state IN ('waiting', 'postponed')`: a restart loses nothing. An outage pauses requests and automatic calls together, for 6 hours: it is the same service.

- `ReserveWebSearch` and `ReserveComparison` get `Asked`. Asked, the last reading also checks that the request is still the one of the call and still waits; a `web` one accepts an image; the bounds of the day are not looked at, and the bounds per analysis (two searches; two calls for each of the three pairs) count the asked calls alone. Not asked, the counts leave the asked calls out. The 3 $ of the web, the 1 $ kept and the budget count everything.
- **`ReserveComparison` cannot use `readPair` whole**: it refuses a pair whose link the user removed (`internal/store/related.go:228`). Its first half, the reading of both items, is taken out and shared.
- Refused for the cap or the budget: `postponed`, written once, and again only when the month changes. Two calls lost: `not_sent`.

### D19. The requested search

The same request, the same reading, the same checks, the same highest cost: `NewWebRequest` already takes its prompt as a parameter. **Its own prompt**, `docs/prompt/asked/`, because the one of the supplement forbids what is asked here: « Vérifie que la page parle de la même chose que la fiche », « ni comparaison, ni avis » (`docs/prompt/web/prompt.md:31`, `:49`). It would answer « RIEN » to « cherche s'il y a mieux ». The delivered prompt is not touched, nor paid again. `sentence()` (`internal/analysis/web_answer.go`) already accepts a name that the cited page holds, so a sentence on another product passes.

**Trial of 2026-12-26** ([report](../../../../backend/testdata/asked/reports/2026-12-26-asked-v1.md)): 0.1247 $, 0.4099 $ in all. One threshold missed, 3 useful cases of 6 instead of 4. The single correction is of the reading, shared with the supplement: a whole French sentence that cites its page, after one that cites nothing on the same line, is kept alone (`restated`). Both must start by the same name, which the page writes with a capital and which one of a closed list of verbs follows at once (a French noun would have an article, but for « Version », « Plan Pro » or « Personne », refused by name): without it, « Désormais, il coûte 12 € » or « Le prix est de 12 € » would be read of another product, and a condition written before the citation would be lost. Replayed for free on the eighteen raw answers on record (the report of 2026-12-23 holds none), it brings two sentences, both true to their pages, and changes nothing of the answers of the supplement: 4 of 6, held without a margin. What the prompt loses is written in `docs/prompt/eval-set.md`.

### D20. The requested comparison

The comparison of RG-144 says whether two fiches speak of the same thing, and answers « faux » for two tools (`docs/prompt/related/prompt.md:33`): asked « compare avec Parlotte », it would never say anything. So a call of its own, `docs/prompt/compare/`, one tool, `compare_fiches`, one pair a call:

- **Candidates**, in the store: `note_compare` split at its commas; for each name, `item_subjects.normalized_name`, then the phrase in `{title tags}`, then all its words in the index of the search (`ftsString`, `internal/store/reading.go:266`), with `mayLeave`, a fiche, and `user_id`. One for each name, then the others, three in all. None of the filters of RG-144 on subjects too common: the user chose the word. That index also holds what the web says of an item, which no comparison reads: a match by words of an item that has such a text is read again on its title, tags and fiche.
- **Rows** `{aspect, here, other}`, flat texts. Each side is checked against **its own** fiche, its figures with `factcheck.Invented` and half of its telling words with `SaidBy`: one check on both would let two swapped prices through. Half is not enough when both fiches word a point alike (« Hébergement en Suisse », « Hébergement en Irlande »), so `factcheck.OfTheOther` also refuses a side that holds a telling word its own fiche does not say and the other does, or that denies when its own fiche denies nothing and the other does. The price is a right row lost for a linking word that only the other fiche has; the paid trial counts them. No verdict, no sentence. Without one row that has both sides, no comparison. The whole list is in `docs/prompt/compare/README.md`.
- **Never cut**: « Ne le dit pas » would be false. Over 16 000 characters for one fiche, its title included, the pair is left out.
- The answers of a request, three at most, are written together: a restart in between pays them again, 0.003 $ at most; the end of the window does not (D18).
- **Two calls, never one**: the call that has the web never sees another fiche, the one that sees two fiches has no tool. A trapped fiche cannot send another one out.

**Trial of 2026-12-26** ([report](../../../../backend/testdata/compare/reports/2026-12-26-compare-v1.md)): 0.0126 $, 0.4225 $ in all. One threshold missed, one value in the wrong column of 118 rows, « sans levure » for a recipe that does not speak of yeast; the checks refused the row (`OfTheOther`), and the threshold counts it all the same. The single correction is of the prompt, version 2: an absence is written only when the fiche writes it. **Played again the same day** ([report](../../../../backend/testdata/compare/reports/2026-12-26-compare-v2.md)): 0.0128 $, 0.4353 $ in all. Every threshold holds: no value in the wrong column, no row refused of 118, 53 expected rows of 54; every row read against its two fiches.

### D21. The capture note is changed from the app

- **The sheet « Ma note »** (`features/fiche/NoteSheet`, route `note/[id]`) is the annotations sheet with another text, and reads by `useOpenedItem`. What the two share is taken out, not copied.
- **The queue** gets the field `user_note`. `writes.kind` has a `CHECK` (`features/offline/queue/queueSchema.ts:21`), so entry 7 builds the table again: new table, copy with `seq`, drop, rename, in the transaction of `migrate`. **The risk is in what follows a failure**: `openQueue` drops every table of the file (`:109-116`), captures not sent included. Hence the test on a full queue of version 6, and on each older version (`__fixtures__/olderQueue.ts`). Entry 7 is the first that copies rows, so a full disk can stop it: `openQueue` no longer empties a queue of this build that holds something the server has not accepted, readings and marks of the editions apart, it throws, the file unchanged, and the app says « Copie locale indisponible. Ferme puis rouvre l'appli. » A file that cannot be read is emptied as before. **Limit accepted**: while the migration fails, the copy stays unavailable at each opening; on a full phone, room must be made first. That a rename keeps the sequence of an `AUTOINCREMENT` is unverified: the test reads the `seq` of the next write.
- **`user_note_bases`**: `PATCH` writes the whole note, so an entry that the share extension added meanwhile (RG-04) would be lost without a word. The app sends every note its change may have started from: the one of its sheet, and that of each change sent before whose answer it did not get, since it cannot know which one arrived. With the first base alone, a link without note, « B » accepted then « C » sent from none gave « C » followed by « B », and a note cleared came back. The server chooses, one pure function beside the merge of duplicates in `internal/capture`: the longest base that the stored note is, or continues with dated entries; else none, when the list holds null. The order of the list counts for nothing. The queue bounds the list: 20 notes as the contract, and 200,000 characters in all, since over 1 MiB the server would answer `413` and the change would be lost; the first always, then the latest that fit. **Limit accepted**: after more than 20 changes without an answer, or fewer long ones, if one of the first is the one that had arrived, an entry shared afterwards can be lost. Then, in the same function: the stored note is the new one, nothing; it is the base, the new one; it is the base followed by dated entries, the new one followed by them; it is already the new one followed by them, nothing. Without a note then, any one stored since is kept after, dated that day: undated, it would pass for a part of the note that the user wrote, and leave with it at the next change. A note that comes from no base was changed elsewhere: the new one replaces it (RG-102), but a clearing leaves it, a text that the user did not see. A change sent twice applies once.
- **An analysis waits for its note.** `useFicheActions` sends at once today (`useFicheActions.ts:76-79`): the analysis would be paid with the former note. Before `retry` and `analyze`, the replay is asked and the pending writes of the item, its reading apart, must be gone within 10 seconds, none refused: a refused note would leave the paid analysis without it. So that images do not use up these 10 seconds, a change made while captures leave goes before the next one; during a sync it waits for its end. The corrections of RG-60 gain from it too.
- « Relancer l'analyse avec cette note ? » is asked with the network only, where the server would accept it. Its button says the price and its text what is lost, so the confirmation of the menu is not asked again.

### D22. The display and the starters

- Order under the template: « Laissé de côté », « Lu ✓ », « Cherché à ta demande », « Comparé à ta demande », « Trouvé sur le web », « Dans tes autres fiches ». Under « Lu ✓ », outside the view whose layout gives the end of the reading, as every block added after the analysis (D9). Built on `AddedBlock`, `RemoveFoot` and `useRemoval`. Green and violet from the theme, in contrast on both; the heading says the origin, never the colour alone.
- **The state is a sentence computed from `state` and `state_at`** (`requests.ts`, pure): « dans le quart d'heure » holds 30 minutes, since a copy read offline may hold `waiting` for days; « le 1er … » is the first of the month after `state_at`.
- **The copy** gets version 14, as version 13 did for the supplement: an app older than the requests stored them without indexing their sentences, and no sync brings these items again. They are indexed again from the item held; nothing else changes.
- **The table** has three equal columns, every text as a caption, from 400 points of width at the standard text size: below, « automatiquement » would be cut in two, so the rows are stacked, on a small iPhone as at a large text size.
- **An answer removed** is remembered with its date until the app is closed: a later one, asked with other words, shows.
- **The starters**: a pure function on each side, `starterAdded(note, starter)`, tested in `targets/share/Core` by `swift test` and in the app by jest. They hide with « Privé »: they would promise what RG-12 forbids. The place of the cursor after the addition is unverified on SwiftUI for iOS 18: without it the text is added all the same.
- The mockup was shown to Ghislain on 2026-12-26 without reserve nor explicit yes; « Retirer » came after it. The pull request says both.

### D23. The contract of the requests

To write in `api/openapi.yaml` once the first part is committed, in the same 0.28.0.

- `Item.requests`, required, `[]` without any, at most one of each kind; not in `ItemSummary`. An older server gives none: the app reads an absent member as empty.
- `ItemPatch.user_note_bases`, an array of 1 to 20 `[string, "null"]`, optional, refused without `user_note` (`400`).
- `DELETE /api/items/{item_id}/requests/{kind}`, `removeRequestAnswer`, with the required query parameter `answered_at` (`date-time`), that of the answer shown: `204`, `400` without it, `401`, `404`, also when the answer kept has another date.

```yaml
NoteRequest:
  required: [kind, state, state_at, asked, answer]
  properties:
    kind: { type: string, enum: [web, compare] }
    state: { type: string, enum: [waiting, postponed, nothing, no_fiche, not_sent, answered] }
    state_at: { type: string, format: date-time }
    asked: { type: [string, "null"] }        # null once the note no longer asks
    answer: { anyOf: [{ $ref: NoteRequestAnswer }, { type: "null" }] }
NoteRequestAnswer:
  required: [asked, answered_at, sentences, compared]
  properties:
    asked: { type: string }                  # the question that left, or the words looked for
    answered_at: { type: string, format: date-time }
    sentences: { type: array, maxItems: 6, items: { $ref: WebSentence } }   # [] for compare
    compared: { type: array, maxItems: 3, items: { $ref: ComparedFiche } }  # [] for web
ComparedFiche:
  required: [item_id, rows]                  # no title: the app reads it in its copy, as for `related`
  properties:
    item_id: { $ref: Ulid }
    rows: { type: array, minItems: 1, maxItems: 5, items: { $ref: ComparedRow } }
ComparedRow:
  required: [aspect, here, other]            # an empty side: its fiche says nothing of it
```

`answer` follows the form that `web_supplement` already has in the contract for a member that may be null.

## What the adversarial pass changed in the framing

| Framing | Here | Why |
| --- | --- | --- |
| Migration 00038 reserved | The next free number at the merge, in order | goose stops the server on a lower number that comes later |
| Only `note_changed` keeps the line left out | Any request that held a note | A note is also cleared during a direct call |
| The addition checked against « the note » | The note at the moment of the write | It must not say what was just erased |
| No bound on the addition | 300 characters, cut | A long note would come before the whole fiche |
| The second pass is told, nothing more | And a second fiche that names the subject is refused | The check would take it for a completed fact |
| Tags replaced in the content and the transcript | In every part but the note, second pass included | The title, the site and the text of a note come from pages too |
| — | Undone in the answer | Otherwise the code of a fiche is altered (RG-41) |
| — | A mark that names the page, and a line that says there is no note (first step of the trial) | The sign alone did not stop a false note |
| « La transcription garde tout » everywhere | Not in the export | The export never holds the transcript |

And for the requests of the note (2026-12-26):

| Attack | What it changed |
| --- | --- |
| The comparison of the links used as it is | Answers « faux » for two tools: a call of its own (D20) |
| The prompt of the supplement used as it is | Refuses every alternative: a prompt of its own (D19) |
| A hostile page asks for a search, without note or with a harmless one | The code finds no passage, nothing leaves (D13) |
| A page title that asks, prefilled by the share sheet (RG-01) | A sentence copied from the content is no passage |
| « Compare avec Parlotte. Cherche le prix. », Parlotte being private | The passages are by kind: its name does not reach the web (D13) |
| Two prices swapped in the comparison | Each side checked against its own fiche (D20) |
| A compared fiche made private afterwards | Its rows leave every other item (D17) |
| A search that finds nothing | Draws a `change_seq`, or the app waits for ever (D17) |
| « Modifier », then « Maintenant » | The analysis waits for the note (D21) |
| A note shared while the sheet is open | `user_note_bases` keeps it (D21) |
| The migration of the queue fails | The queue is kept as it was when it holds something not sent: tests on a full queue (D21) |

Checked, and holding: the answer rejected then asked again (RG-35) builds its request with the note of that moment and keeps it as the note sent; a new analysis of an old item; the web and the comparison; the voice, the pictures and the screen of a reel; the deletion once both columns are listed; an installed app; the search.

## Risks / Trade-offs

- **A subject lost by a misread note.** → The line always says what is missing, even when Hippo cannot relate it to the note; the original keeps everything; a new analysis with another note writes the fiche again.
- **The AI drops a subject and says nothing.** No code can see it. → Blocking cases in the eval set, and the figures of the subject, still « missing », are counted in the report.
- **« Seulement la recette »**: the line may name what stays, « tout sauf la recette », and D4 has no word to look for. → The prompt line of the second pass remains; to read in the trial.
- **A negation turned over** (« pas encore testé » told « déjà testé ») passes the check on words. → One line of the prompt, the whole note below; to read in the trial.
- **A text of the page prefilled in the note by the share sheet** (RG-01) counts as an instruction: he saw it before sending. A sentence copied from the content is neither an instruction, a rule of the prompt and one case, nor an addition or a request, which the code checks. When the content could not be read, only the title tells it apart: accepted.
- **The text under « Noté par toi » is worded by the AI** from his note. → Validated on the mockup; his own words are below, whole, under « Note de capture ».
- **The prompt grows**: every analysis reads it. → Cost of each step of the trial against prompt 13.

- **A request without a word of the list** (« et chez les concurrents ») is not followed, and nothing says so. → The starters give the words; the list grows with use.
- **A page turns the question of a true request aside.** → One search lost, its question in sight; a case of the eval set.
- **A request on an old item needs a new analysis**: its fiche is written again and its reading starts over (RG-62). → Said before; one more call only to reword the question would be a third path to the AI.
- **A fiche kept after the comparison is not in it.** → The next analysis compares again.
- **The change is large.** → The first part is committed alone, green, before the contract grows; the groups 10 to 17 of the tasks each leave the build green.

## Alternatives not kept

- **For a request: the AI alone decides that the note asks**: a hostile page would be enough.
- **A question confirmed in the app before it leaves**: nothing ready in the morning (Ghislain, 2026-12-26).
- **The answer leaves with the passage**: proposed, refused by Ghislain: a paid answer stays until he removes it.
- **One call that searches and compares**: a trapped fiche could send another one out.
- **`409` when the note changed since the sheet was opened**: a write of the queue refused is dropped, and his text with it.

- **Two members in each fiche**: eight schemas, eight templates, eight exports, and what he adds inside what the source says.
- **One text for both**: the app could not put one at the top and the other at the end.
- **Lists**: an empty list has already made the model go astray, and one line was asked.
- **Showing the note itself at the top, without AI**: it is often an instruction, « sans le bootcamp », that means nothing in a fiche.
- **Rejecting an answer whose addition is not in the note**: a complete, paid fiche lost for a complement (RG-35).
- **Escaping every `<`**: alters the code of every technical page.
- **Dropping the messages' tags from the page instead of replacing them**: a loss of information.
- **Taking the subject out of the content before the AI**: no code knows where a subject starts and ends.
- **No second pass when something was left out**: the other missing facts would be lost.

## Packages and folders

- `docs/prompt/` (prompt 14, envelope 3), `backend/testdata/eval/`.
- `api/openapi.yaml`: schema `Item`.
- `backend/internal/store` (migration, `results.go`, `completion.go`, `delete.go`, `export.go`, the reads of an item), `internal/analysis` (`message.go`, `screen_answer.go`, `results.go`, `links.go`, `second_pass.go`), `internal/analysis/factcheck`, `internal/httpapi`, `internal/export`, `internal/promptev`.
- `app/src/features/fiche`, and the fixtures of `app/src/features/offline`.
- For the requests: `docs/prompt/asked/`, `docs/prompt/compare/`; `api/openapi.yaml`: `Item`, `ItemPatch`, the four schemas and the operation of D23; `internal/store` (`requests.go`, `compared.go`, `web_calls.go`, `comparison_calls.go`, `related.go`, `edit.go`, `delete.go`, `web.go`), `internal/analysis` (`requests.go`, `asked_web.go`, `asked_compare.go`, `web.go`, `relate.go`), `internal/analysis/factcheck` (`request.go`), `internal/capture`, `internal/editing`, `internal/httpapi`, `internal/export`, `cmd/tryweb`, a new `cmd/trycompare`; `app/src/features/fiche`, `features/offline` (queue, overlay, index), `features/capture`, `app/src/app/note/`, `app/targets/share`.

Conventions: `docs/dev/conventions-backend.md`, `docs/dev/conventions-app.md` (« Fiches et templates », « Interface »). No new dependency, no change of `infra/`.

## Vocabulary

To add to `docs/glossary.md`:

- **Note de capture** (`user_note`), amended: an instruction (RG-155), no longer « un indice précieux sur l'intention » only.
- **Laissé de côté** (`note_left_out`): the subject of the content that the note asked to leave out, in one line. Never « exclu », « ignoré » nor « supprimé »; not to be confused with « Pas pour moi » (an event of the edition) nor with an item in « À trier ».
- **Ajout de la note** (`note_added`), shown « Noté par toi : »: what the user already knows, taken from his note by the AI. Not to be confused with **Annotations**, which he writes after the capture.

Added with the requests, in the glossary since 2026-12-26: **Demande** (`note_request`), **Passage qui demande** (`passage`), **Réponse à une demande** (`answer`), **Comparaison demandée** (`compared_fiches`), **Amorce** (`starter`), **Feuille Ma note** (`NoteSheet`). « Question pour le web » stays the one drawn from the content.

## Open Questions

Asked on 2026-12-26.

- **Q1. A note changed after the analysis.** Answered: the addition leaves at once when the note no longer says it (D7, RG-155). Nothing is analysed again by itself.
- **Q2. A note that asks something else.** Answered twice. On 2026-12-26 Ghislain first wanted the note to put the AI to work, then decided that the search, the comparison and the sheet that changes the note are **in this change** (D13 to D23). What stays as written before: the fiche keeps its form and what the source says; a change he wants (« de l'huile à la place du beurre ») goes to « Noté par toi »; a request on the form (« fais court ») changes nothing.
- **Q3 to Q7, the requests.** Answered on 2026-12-26. What leaves for the web: the question reworded from the asking passage alone, shown in the fiche. Limits: before the automatic ones, outside the 10 a day, even after the supplement was removed, always under 3 $ a month and RG-81. Images: yes. A request erased from the note: **the answer stays, dated, with « Retirer »**; one that waits is cancelled. Trials: 1.50 $ at most in all.
- **Q9, the « Sommaire ».** Answered on 2026-12-26: « Cherché à ta demande » and « Comparé à ta demande » have their line, while the block is shown. RG-149 says so.

To confirm with Ghislain in the pull request, decided without him: a removed answer does not come back while the note asks with the same words; the look of the blocks, shown without an explicit yes; the sentences found on request are searched (RG-95), the rows are not.
