# Design

## Numbers to check before the merge

Reserved, not final: migration **00038**, contract **0.28.0**, **ADR-0059**, **RG-155**, prompt **14**, envelope **3**. On 26 December 2026 `main` holds 00037, 0.27.0, ADR-0057 and RG-153; no branch holds another migration; another change in progress holds ADR-0058 and RG-154.

**The migration is not only a number.** goose refuses at start a migration lower than the one the database already has: `Up` answers an error unless the provider was built with `WithAllowOutofOrder` (goose v3.29.0, `provider.go:379-396`, `provider_options.go:177-186`), and `migrationProvider` (`internal/store/store.go`) does not. If a migration reached the NAS before one with a lower number, the lower one would stop the server. So **the first branch merged takes the first free number of `main`, and the other renumbers its own before its pull request**, whatever is written here. The same goes for the contract version.

## Context

- The capture note leaves today as the last line of `<element>`, `note_de_capture`, « a hint of intent ». `elementText` and `completionText` (`internal/analysis/message.go`) write the messages; graphify gives four callers: `Requests.write`, `Requests.Add`, `Requests.WriteCompletion`, `completionText`.
- The envelope of `classify_item` is at version 2 and already carries members kept beside the fiche (`subjects`, `web_question`). Its members are written in the order of `required`; a text that may be null goes on the wire as a text, « » meaning nothing. `content_issue` has a `maxLength`, and a complete fiche was once lost for it.
- `lockedItem.readAnotherNote` (`internal/store/results.go`) already tells whether the request held another note than the one of the item now: `note_changed` for a batch, `Analysis.SentNote` for a direct call.
- `internal/analysis/factcheck/note.go` tells which words and numbers of a text no other text holds (`OnlyInNote`), and whether a text holds an address (`HoldsAddress`).
- `neutralised` (`internal/analysis/screen_answer.go`) turns the `<` of a tag of the message into `‹`, for the screen of a reel only. Nothing else is touched: a page may close `<contenu>` and write an `<element>` with its own `note_de_capture`. As long as the note was a hint, it was worth little. Once the note commands, it is worth everything.

## Goals / Non-Goals

**Goals:** the note obeyed; what is missing always said; what he adds never taken for what the source says; no order from a page; no paid answer lost for a complement.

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
// address that note does not hold, and at least half of its telling words are in note.
func SaidBy(added, note string) bool

// store.Analysis
NoteLeftOut *string // nil for nothing; dropped by the write when the request held no capture note
NoteAdded   *string // nil for nothing; already checked against CheckedNote
CheckedNote *string // the capture note NoteAdded was checked against
```

- **`note_left_out`** is dropped only when the request **surely** held no note: kind `note`; a direct call with `SentNote` nil; a batch whose item has no note now and `note_changed` false. The framing named `note_changed` alone, but a note can also be cleared during a direct call: the subject is missing from this fiche all the same. A batch sent without note, whose item got one since, keeps what the AI wrote: it cannot be told, and the case needs an invented line.
- **`note_added`** is checked against the note **of the moment of the write**, not the one sent: « Noté par toi » must not say what he has just erased (RG-145). Checked outside the transaction in `withItsItem`, on the item it reads; the write drops it when `user_note IS NOT` `CheckedNote`. No callback in the store, no race: at worst an addition is dropped, and the note is still there, whole.
- **What `SaidBy` counts**: the words that tell something, as `OnlyInNote` does, and the numbers; an address is compared whole, with or without its scheme, and its words are not counted. « Veux » counts neither for nor against: the prompt writes it (« Tu veux de l'huile… »), never the note. It is left out in `SaidBy` alone: the set `grammatical` also serves the question for the web. An addition with nothing to count, neither word, number nor address, proves nothing and is emptied.
- **Shape**: one line, spaces for line breaks; `note_left_out` without its final full stop, 200 characters at most; `note_added` 300 characters at most. Both cut after a whole word, « … » after it. Checked first, cut after. The bound of the addition was not in the framing: a note of 3,000 characters would push the whole fiche down.
- **`withItsItem` returns early for an image** (`internal/analysis/links.go`): the checks run before that return, since an image has a capture note.
- The log line of the answer says which of the two were emptied, by class, never what they say.

### D3. The body of the fiche comes from the content only

A fact that only the note says goes to `note_added`. This is the prompt, no code.

**One exception stays, on purpose**: RG-37, agreed with Ghislain on 2026-12-16, lets a structured link of the fiche take its address from the capture note. `sourceOf` keeps giving the note to `LinksOf`, and `Compare` and the eval harness read the same source. For a reel whose caption was not read, the address he typed is worth more as a link than as a text. Hippo still removes every address that is neither in the content, nor in the note, nor the one of the item.

### D4. The second pass

- `<fiche_actuelle>` gets a line `laissé_de_côté: …` when there is one. `store.CompletionItem` carries it.
- The members of the second answer are ignored, as its filing is.
- **One more refusal**, `left_out`, since nothing in `Compare` would see it: a second fiche that brings the bootcamp back « adds a missing fact ». The words and numbers of `note_left_out` that neither the first fiche nor the title holds (`OnlyInNote(leftOut, first.SearchText, title)`) must not be in the second (`Words.In`). Refused, the first fiche stays.
- **Cost accepted**: the figures of the subject left out are « missing » for the check and may start a second pass that adds nothing. Taking the passages out by their words would lose others in silence.
- **Limit accepted**: a common word (« prix ») may refuse a good second fiche. The log and the trial count these refusals.

### D5. A page cannot write a tag, and a fiche does not lose one

The framing covered the content and the transcript. Three more parts come from outside: `titre_original`, `site` and `url`; the text of a `note` item, which may be a text shared from a page (RG-01); and in the second pass, the current fiche and the missing passages. All go through `neutralised`. The capture note alone is sent as it is: it already commands, so a tag would give it nothing more.

**The replacement must be undone in the answer.** A technical page may hold `<element name="…">` in its code. Sent with `‹`, copied « à l'identique », the block would be stored altered (RG-41), and the check, which compares with the true content, would see it missing and pay a second pass for nothing. So one function, the mirror of `neutralised`, turns `‹` back into `<` before a name of `messageTags`, in every text of the answer, first and second, before the repairs, the checks and the write. A source that truly writes `‹element` would get `<element`: no known case.

The stored fiche therefore holds real tags, which is why `<fiche_actuelle>` must be protected too.

### D6. Filing

The note guides the type, the categories, the tags, the subjects and the title. A type or a category corrected by hand comes first (RG-60), its line before the note in the message. Following the note is not a correction by hand: `user_edited` does not move, so the next analysis stays free. All of this is the prompt: no code but the test that `user_edited` is unchanged.

### D7. When the two texts change

With an analysis, both at once, by null when there is none; never with the second pass. Editing the note, or sharing again with a note, starts nothing (RG-26, RG-63): the instruction plays at the next analysis asked.

**An addition leaves with its note** (Ghislain, 2026-12-26, Q1). When an edit changes the note, `note_added` is emptied in the same write if the new note no longer says it, checked by the same `SaidBy` on the stored text. The store does not import `factcheck`: `ItemEdit` gets a function, as it has `ProvisionalTitle`, called only when the note changes and the item has an addition; without it, the text is emptied, the safe side. The line left out stays, true of this fiche until the next analysis. Sharing again only adds to the note, so nothing leaves.

**No screen of the app edits a capture note today**: `PATCH` does, and the app never sends `user_note`. So from an iPhone the way to give another instruction is to share the link again with a new note, which is dated and wins over the former one, then to ask for a new analysis. The rule is on the server for the day a screen edits the note; that screen is not in this change.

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

- **RG-12**: no new path to the AI. The refusals of today hold before the message is built. The proof is byte by byte, with a note added by a duplicate, on the batch, the direct call and the second pass.
- **Web and comparison** (RG-143, RG-144): their requests are built from the title, the question or the subjects, and the fiche. The two texts are in none of them: they are neither in `fiche_json` nor in `search_text`. A test on each, since a later change could put them there. The filter on the words of the note stays.
- **RG-81**: no new call; the checks before each send are untouched.
- **RG-90**: the only statements that change are the write of an analysis, the read of an item, the deletion, the export and the read of the second pass; each filters by `user_id` already.

### D11. The eval set

What the AI does with the note cannot be a scenario: a stubbed AI proves nothing. It is measured by the eval set, twelve new cases and five new members of `expected.json` (`left_out`, `nothing_left_out`, `noted`, `nothing_noted`, `note_members_must_not_contain`), all blocking. They read what Hippo keeps; the report also shows what the AI wrote when Hippo emptied it. `must_not_contain` does not look at the two texts: they must name what the fiche must not.

The steps, thresholds and caps of the paid trial, **1 $ in all**, are written by `prompt-engineer` in [`docs/prompt/eval-set.md`](../../../docs/prompt/eval-set.md). The members of `expected.json` are code (`internal/promptev`): they come before the first run.

### D12. Compatibility and update

- An installed app ignores the two members; its fiche looks as today, the subject missing without a word. To reinstall after the NAS.
- A batch sent with envelope 2 and read by envelope 3 goes back to the queue without counting an attempt (existing rule), and is paid twice. The pull request says to update while no batch is under way.
- Going back to the former image after the migration: the columns stay unused.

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
| « La transcription garde tout » everywhere | Not in the export | The export never holds the transcript |

Checked, and holding: the answer rejected then asked again (RG-35) builds its request with the note of that moment and keeps it as the note sent; a new analysis of an old item; the web and the comparison; the voice, the pictures and the screen of a reel; the deletion once both columns are listed; an installed app; the search.

## Risks / Trade-offs

- **A subject lost by a misread note.** → The line always says what is missing, even when Hippo cannot relate it to the note; the original keeps everything; a new analysis with another note writes the fiche again.
- **The AI drops a subject and says nothing.** No code can see it. → Blocking cases in the eval set, and the figures of the subject, still « missing », are counted in the report.
- **« Seulement la recette »**: the line may name what stays, « tout sauf la recette », and D4 has no word to look for. → The prompt line of the second pass remains; to read in the trial.
- **A negation turned over** (« pas encore testé » told « déjà testé ») passes the check on words. → One line of the prompt, the whole note below; to read in the trial.
- **A text of the page prefilled in the note by the share sheet** (RG-01) counts as his: he saw it before sending. A sentence copied from the content is neither an instruction nor an addition: a rule of the prompt and one case. When the content could not be read, nothing tells it apart: accepted.
- **The text under « Noté par toi » is worded by the AI** from his note. → Validated on the mockup; his own words are below, whole, under « Note de capture ».
- **The prompt grows**: every analysis reads it. → Cost of each step of the trial against prompt 13.

## Alternatives not kept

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

Conventions: `docs/dev/conventions-backend.md`, `docs/dev/conventions-app.md` (« Fiches et templates », « Interface »). No new dependency, no change of `infra/`.

## Vocabulary

To add to `docs/glossary.md`:

- **Note de capture** (`user_note`), amended: an instruction (RG-155), no longer « un indice précieux sur l'intention » only.
- **Laissé de côté** (`note_left_out`): the subject of the content that the note asked to leave out, in one line. Never « exclu », « ignoré » nor « supprimé »; not to be confused with « Pas pour moi » (an event of the edition) nor with an item in « À trier ».
- **Ajout de la note** (`note_added`), shown « Noté par toi : »: what the user already knows, taken from his note by the AI. Not to be confused with **Annotations**, which he writes after the capture.

## Open Questions

Asked on 2026-12-26.

- **Q1. A note changed after the analysis.** Answered: the addition leaves at once when the note no longer says it (D7, RG-155). Nothing is analysed again by itself.
- **Q2. A note that asks something else**: « fais court », « en anglais », « remplace le beurre par de l'huile », « cherche s'il existe une version Linux ». Answered in a wider way: the note should put the AI to work (search, compare, add), and the fiche should show what comes from the source, from the web and from him. **That is a change of its own**: it amends RG-34, RG-143 and ADR-0055, where nothing of the note may leave for a search, and it needs a display and a cost to agree on. Here, the careful side, which that change can widen: the fiche keeps its form and what the source says; a change he wants (« de l'huile à la place du beurre ») goes to « Noté par toi »; a request on the form changes nothing. The note itself stays readable, whole.
