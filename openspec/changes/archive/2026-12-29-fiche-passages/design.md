# Design

## Context

`items.fiche_json` is written by an analysis (`WriteAnalysis`) and by its second pass (`CompleteFiche`), and by nothing else. Seven reads prepare a send to an AI service from it, or from `search_text`, its flat text. The app draws it with eight templates and a fallback. The layer that lifts a title (`features/fiche/editing/`) knows nothing of the title. ADR-0060 says that what the user writes is kept beside `fiche_json`, never in it; ADR-0062 says how.

Packages touched: a new leaf `internal/fiche`, `internal/{store,editing,httpapi,export,analysis,promptev}` (the last two for a moved function). App: `features/offline/`, `features/fiche/{editing,templates}/`, `features/{review,shopping}/` for one read each.

## Vocabulary

To write in `docs/glossary.md` with the code:

| Term | In the code | Meaning |
| --- | --- | --- |
| **Passage de l'utilisateur** | `Passage`, `Item.passages` | One thing the user did to one passage of a fiche |
| **Changement** (of a passage) | `Passage.change`: `changed`, `annotated`, `added`, `removed` | Which one. Not `note`, the capture note, nor `annotations`, the text at the bottom of the fiche |
| **Texte de Hippo** (of a passage) | `hippo_text`, `hippo_quantity` | What Hippo had written there; for `added`, the passage it comes after |
| **Fiche montrée** | `fiche.Show` (Go), `shownFiche` (app), `items.shown_text` | The fiche of Hippo with the passages of the user laid on it. Computed, never stored as a fiche nor sent |

« Passage » alone stays ambiguous with the « passage qui demande » of a capture note and the « passage manquant » of a second pass: both entries already say so.

## Decisions

### D1. One list of small records, laid on the fiche when it is read

`items.passages` is a JSON array, `NULL` without any. One record is one thing the user did:

```
{ id, change, analyzed_at, path, hippo_text, hippo_quantity, text, quantity }
```

- `id`: a ULID chosen by the iPhone. It makes a write sent twice one write.
- `analyzed_at` and `path` (`steps/3`, `details/0/body`, `tldr`): the analysis and the place it was written on.
- `hippo_text`, `hippo_quantity`: the words of Hippo there. They are what « Noté par toi » quotes once the fiche is gone, and what proves that the place is still the right one.
- `text`, `quantity`: the words of the user, null for `removed`. For an ingredient, `text` is its name.

`fiche_json` and `search_text` are never touched, so « keeping the text of Hippo » and « putting it back » need no code: putting back is deleting the record. A passage can be changed, annotated and removed at once: three records, that three writes on two iPhones do not mix.

*Set aside.* **A table `item_passages`**: no query filters or joins on a passage; it would need its own `user_id`, its deletion, its read in the sync, the detail and the export. A JSON column of the item has the precedent of `web_supplement`, and its `user_id` is the one of its row (RG-90). **Storing the fiche of the user whole**: a second pass or a reanalysis would have to be merged in it, and two iPhones would overwrite each other. **One record per passage** with its three fields: the write of an annotation would carry, and overwrite, the text changed on the other iPhone.

### D2. What is a passage

A value of prose, whole. The bodies of the examples and of the eval cases are 234 characters long at the median, 881 at most, and 3 in 87 hold two paragraphs: cutting them would cost an address for nothing.

| Template | Passages |
| --- | --- |
| `tech_article` | `tldr`, `key_changes/n`, `details/n/body`, `pitfalls/n` |
| `tutorial` | `goal`, `prerequisites/n`, `steps/n/body`, `expected_result`, `troubleshooting/n` |
| `tip` | `tip`, `steps/n`, `materials/n`, `warnings/n` |
| `recipe` | `ingredients/n` (name and quantity), `steps/n`, `tips/n` |
| `place` | `what_to_do`, `practical_info/n`, `best_time` |
| `resource` | `what_it_is`, `use_cases/n`, `when_to_use`, `alternatives/n/note` |
| `note` | `idea`, `key_points/n`, `leads/n` |
| `generic` | `summary`, `key_points/n`, `sections/n/body` |
| all but `tech_article` and `generic` | `extra_sections/n/body` |

Not passages: headings and titles of steps, code, links, versions, the facts in rows and tiles (name, kind, town, address, price, times, portions), the search for « Plans », the group and the note of an ingredient. Nor anything that is not the fiche: « Noté par toi : … » of the capture note, what it left out, « Trouvé sur le web », « Cherché » and « Comparé à ta demande », « Dans tes autres fiches », the transcript.

The table follows `fiche.template`, never the content type of the item: a fiche in the format of a former type (RG-63) and a generic one are changed as any other. A fiche shown by the fallback has no passage: what the user wrote on it is under « Noté par toi ».

### D3. One function by language lays the passages on the fiche

`fiche.Show(fiche, analyzedAt, passages)` in Go and `shownFiche(item)` in TypeScript are the only places that know how. Both answer the fiche shown, in the shape of the same schema, and the records that have no place in it. They follow the same cases, `backend/internal/fiche/testdata/passages.json`, read by a Go test and by a jest test, as `shopping-changes.json` is.

1. A record has a place when its `analyzed_at` is the one of the item, its path is a passage of the template (D2), and the words of Hippo are at that path; else at the first entry of the same list that holds exactly these words. Otherwise it has none.
2. Two `changed`, or two `annotated`, at one place: the last of the list has it, the other has none. An annotation on a removed passage has none either: it is read under « Noté par toi » until the passage is put back.
3. A place gives the text of `changed`, or else the one of Hippo, unless it is `removed`; then each `added`, by `id`. In a list, an added one is an entry of its own; an ingredient takes the group of the one above it. Beside a single text, it is a paragraph more, after an empty line.
4. A single text of which nothing is left is null when its schema lets it be, else empty.
   The `id` of an added one is its place: the iPhone draws it at random between the ids of its two neighbours, so that it is read right after the line it was asked on. Under a passage of Hippo, it is before the first one already added there; under an added one, between it and the next; at the end, the `id` of the moment. It is a valid ULID, but its first characters are no date: nothing reads one there, on the server or in the app. Two iPhones at the same place draw two ids, and both lines stay, in either order. When no `id` is left between two neighbours, which takes some eighty additions in a row on the very same line, the new one takes the `id` of the moment: it comes last under this passage, and is kept.
5. The records without a place, but for the `removed` ones, are those of « Noté par toi », by `id`.

An annotation is not in the fiche shown: it is beside it, given with its place. `Show` answers the place of each record by `id` (`places`, a path in the fiche of Hippo) beside the fiche and the records left: the shared cases check the three, and a passage changed then removed keeps its place for « Remettre ». The Go function keeps the members in their order (`readMembers`, `joinObject` of `analysis/schema`, moved to the leaf), since the flat text follows it.

**A reanalysis and a second pass move nothing.** A new analysis has a new `analyzed_at`: every record of the former one is without a place, by rule 1, which is what Ghislain decided. A second pass keeps `analyzed_at` (RG-39) and may insert lines: the words are found again by rule 1, and those that it rewrote go down. No race is left between a write and either of them.

*Set aside.* **The path and the date alone**: a second pass that inserts a step would put the words of the user on the wrong one. **The words alone, without the date**: a reanalysis would leave some passages in place and move others, which is not what was decided. **Moving the records when a reanalysis is written**: a write that waits on an iPhone would still name the former fiche, so rule 1 would be needed anyway.

### D4. The contract

```yaml
Item.passages: Passage[]            # empty without any, in the order of their last write
ItemPatch.passage: PassageChange    # written whole
ItemPatch.removed_passage: Ulid     # « Remettre », or a removal
```

`Passage` is the record of D1. `PassageChange` has the same members, all required.

- `text` is trimmed at its edges (RG-09), its line breaks kept; blank or longer than 10,000 characters, `400 about:blank`. `quantity` is on one line, 200 characters at most, blank is null. `hippo_text` and `hippo_quantity` hold 50,000 characters at most. The values of `change` are a named schema, `PassageChangeKind`: inline, the Go generator would give them the name of `PassageChange`. `path` is `^[a-z_]+(/[0-9]{1,4}(/(body|note))?)?$`. 500 records an item: a bound against an absurd body.
- `removed` has neither `text` nor `quantity`; `quantity` and `hippo_quantity` go with a path of `ingredients` only.
- A record of the same `id` is replaced and goes last. The same one again changes nothing: a replay does not take the place back from what came since.
- `changed` that says what Hippo says removes this record: writing the text of Hippo is « Remettre », as for the title.
- `removed` of another analysis than the one of the item is accepted and not kept.
- **A record is never refused for its place.** Written on a fiche replaced meanwhile, on a path this server does not know, or on an item without a fiche, it is kept, and read under « Noté par toi ».
- `removed_passage` of an unknown `id` changes nothing: `200`.
- In one body with `passage`, `removed_passage` is first. A write advances `change_seq` once; `user_edited`, the reading position and status do not move, and no analysis is queued.

*Set aside.* **`PUT` and `DELETE /api/items/{item_id}/passages/{passage_id}`**: an older server answers `404`, which the queue reads as « item deleted » and drops in silence, words included. An unknown member of `PATCH` answers `400`, which is said. It is also the path the queue, its overlay and its bounds already have.

### D5. The server

- **Migration `00041_fiche_passages.sql`**, a new file: `items.passages TEXT CHECK (passages IS NULL OR json_valid(passages))` and `items.shown_text TEXT`, both null; the six triggers of `00037` written again, with `COALESCE(shown_text, search_text)` for `search_text`. No row is rewritten, no sequence advances, the index is not rebuilt.
- `shown_text` is null without passages. Else: the flat text of the fiche shown, then the annotations, then the words of « Noté par toi ». The words of Hippo that these lines quote are not in it.
- **One writer**, `writePassages(tx, …)`, computes `shown_text` and writes both columns. Three callers, each in the transaction that is already theirs: `EditItem`; `WriteAnalysis`, which first drops the `removed` records, for a removed passage may come back; `CompleteFiche`. Without passages, the last two do nothing more than read the column.
- **`DeleteItem`** clears both columns (RG-79).
- `analysis.SearchText` and its walk move to `internal/fiche` unchanged, so that the store can use them without importing `analysis`, which imports it.
- Every statement keeps its `user_id` (RG-90). The logs hold the id of the item and no word of a passage.

### D6. What leaves for the AI

The reads that leave are left as they are: they read `fiche_json` and `search_text`, where no word of the user ever is.

| Path | What of a fiche leaves | Read by |
| --- | --- | --- |
| Analysis of the night, first or again | none (content and note) | `AnalysisQueue` |
| Immediate analysis | none | the same |
| Second pass, after either (RG-39) | the whole fiche | `completion.go`, `fiche_json` |
| Comparison Hippo makes of itself, both sides (RG-144) | both fiches | `related_candidates.go`, `fiche_json` |
| Comparison a note asks for, both sides (RG-158) | both fiches | `request_fiches.go`, `fiche_json` |
| Web search Hippo makes of itself (RG-143) | its flat text | `web_queue.go`, `search_text` |
| Web search a note asks for (RG-158) | its flat text | `request_queue.go`, the same columns |

Two more reads judge without sending, and stay on the text of Hippo: the check of the links after an analysis (`relating.go`), and the check that a note names a fiche (`saysWords`). The examples of the categories hold titles only. The voice and the screen of a reel, the extraction and the editions of the morning read no fiche.

**One read has to change**: `namedFiches` looks for the fiches a note names in the search index, which now holds the words of the user. A fiche that only an annotation names would be compared. The doubt that exists for the words of the web is widened to an item with a `shown_text`, and `saysWords` then reads `search_text`. The index no longer holds what the user changed or removed either, which must still name the fiche: every item with a `shown_text` is read again, whether the index brings it or not. No index finds these: the query goes through the items of the user. The automatic comparison looks in titles and tags only.

**Proof**: a canary word in a changed passage, an added one, an annotation and a line of « Noté par toi » is looked for in every byte the fake services receive, one test for each row of the table. Each test also checks that the text of Hippo did leave, else it would prove nothing. For a private item nothing leaves, as today. The budget check is not touched: nothing new is sent.

### D7. The export

It renders the fiche shown, so the renderers of the eight templates do not change. A variant of `Show` for the export ends a changed text with « (modifié par toi) », an added one with « (ajouté par toi) », and follows an annotated one with « — Noté par toi : … »: RG-145 asks the export to keep the origins apart. What has no place is under « ## Noté par toi », before « ## Annotations », each with « À la place de : », « À propos de : » or « Ajouté par toi ». The words of the user go through the escape of the texts of a fiche: they can break neither a list nor a heading. A removed passage is not exported, and a section or a step of a tutorial left with neither text nor code goes with its heading, the next steps closing up. An annotation and an added paragraph are escaped apart from the text of Hippo beside them: a `**` or a backtick they leave alone takes nothing from it. The note of an ingredient is written before the marks: after them, it would read as words of the user.

### D8. The app: the queue and the copy

- **Queue version 9**: `writes` built again, the way of entries 7 and 8, with the kind `passage` and a column `part` (`''` for the others), `UNIQUE (item_id, kind, part)`. `part` is the `id` of the record: two passages are two rows, two writes of one are one. The rows that wait are kept, with their `seq`.
- `ItemWrites.setPassage(itemId, passage)` and `removePassage(itemId, id)`. The replay needs no branch: both are a `PATCH`. An analysis asked by hand already waits for them (`changesToSend`).
- **The overlay** puts or removes the record in `shown.passages`, as D4. An item an older server answered has no `passages`: `passagesOf(item)` reads `[]`.
- `shownFiche(item)` is kept for each `Item` object (`WeakMap`), so that its readers compute it once. **Its readers are all those of `item.fiche` that show or count something**: `FicheTemplate`, `contentsOf`, `ReviewCard`, `RecipeSheet`, `indexedFiche`. `hasFiche` and the origin keep reading `item.fiche`.
- **Copy version 15**: `indexedFiche` holds what `shown_text` does. An older app may have stored passages without indexing them: the entry writes the index of these items again, as entries 13 and 14.
- `isUndoable`: an item with a passage holds something of its user.

There is no reading time computed from the fiche: `reading_minutes` is the one of the content. The reading position is a share of the height of the template: it stays valid when a line is added, and no passage moves it nor the status.

### D9. The app: the templates give a place, not a behaviour

A context, `PassagesContext`, holds for the open fiche the rows of each field and what a touch does. A template says only which field it draws:

- `FicheText`, `Lead`, `TextList`, `NumberedList` and `WarningList` take `at` (`tldr`, `key_changes`, `details/0/body`). With `at` and the context, they draw the rows of this field; without either, what they draw today. « Pas à pas » and the review card give none: they show the version of the user, and nothing is touched there.
- `useRows(at)` gives the rows, in order: `{ key, change, text, annotation, … }`, those removed included. `key` is the path for a passage of Hippo, the `id` for an added one: it does not change when a line comes above.
- `PassageRow` is the only new thing drawn in a fiche: a `Pressable` of React Native without effect around the text, a ref, and when there is something to say, the stroke, « Modifié par toi », the annotation, or the thin line of a removed one. Its texts are those of the template: marks, box of a warning and number stay outside.
- A section shows while it has a row, a removed one included: « Remettre » must stay at hand. « Sommaire » and « Pas à pas » follow the fiche shown: a section of which nothing is left leaves them. A removed step has no number, and the next ones close up.
- **An ingredient**: the circle ticks, the words lift (Q1). Two targets, 44 points high each. For VoiceOver the row stays one checkbox, whose actions are those of the passage.
- **What a recipe keeps while it is open** follows the fiche of Hippo, not the one shown: ticks (by `key`), portions and page of « Pas à pas » were lost when the text of an ingredient changed, which was only possible by a reanalysis. The page is kept by what it is, as a tick is, not by its rank: once it is removed, the next one takes its place, else the last one.

**Cost.** No field and no shared value by passage, and no animation until something happens to it. Each one adds two views to its template: the line that makes way (`MakesWay`, an `Animated.View`) and the `Pressable` of its text, with its ref. An ingredient has the same line in place of the plain view of its row, and one `Pressable` and one view more, for its two targets. It listens four times: to `hidden`, `moved` and `ways` through selectors, and to the reduced motion of iOS, that `MakesWay` reads. `useLive` would draw the hundred others again at each lift. `MakesWay` stays mounted: put there when a line has to move, it would mount this line again, with its ref and its texts. `redraws.test.tsx` counts them. The first drawing of the longest example (forty sections) was timed on 29 December 2026, in production mode on the simulator, ten openings each, as the time JavaScript is held: 133 ms at the longest and 235 ms in all before this change, 146 and 275 with it (medians). It was accepted.

### D10. The layer, made general

`useLift`, `PassageLayer` and `PassageActions` keep their phases, their movements and their tests; `TitleLayer` keeps its behaviour. What changes:

- `PassageLayer` takes `draw(text)` rather than a style alone, for bold, code and recalculated quantities; its `fields`, one or two; its `actions`; and whether the return key keeps (the title) or breaks the line (a passage). « C'est bon » keeps in both.
- `useLift.write(key, from?)`: what does not exist yet leaves from a place given to it. « Ajouter » and « Annoter » open an empty card right under the passage, as wide as it is; kept, it goes to the place the fiche gives it; cancelled, it fades. The card of an annotation says « À propos de : » with the first line of its passage, which is under the veil.
- `PassageActions` holds up to four actions, on two rows at the accessibility text sizes. Of a passage of Hippo: Modifier, Annoter, Ajouter, Retirer. Changed: the same four, and over them « Hippo avait écrit », with « Remettre » beside these words, not in the bar; at other portions, for how many Hippo wrote. The title keeps « Remettre » in its bar. Added: Modifier, Ajouter, Retirer. Annotated: « Annoter » opens the annotation, that touching the annotation lifts too. In « Noté par toi »: Modifier, Supprimer.
- **An ingredient**: two fields, « Quantité » and « Ingrédient ». They hold the quantity as written, for the portions of the recipe; when others are shown, the card says for how many it is (« Pour 4 personnes »). Dividing what is typed would write « 133,33 g ».
- **The words outlive the fiche.** The layer keeps the record it was opened on, with its `analyzed_at` and the words of Hippo. When a sync brings another fiche meanwhile, « C'est bon » keeps them, and they are read under « Noté par toi ».
- **Another iPhone meanwhile.** The layer also keeps the record that the field was opened on. When the one of now has another `id` or other words, « C'est bon » writes under a new `id`, that the layer follows to go back to it: both versions are kept (D3). When the passage was removed meanwhile, the words that are kept win: « C'est bon » first takes the removal away, then writes them. In this order, a write that fails is tried again without a second record.
- **The keyboard comes last** (`useOpening`). iOS holds the screen while it loads its first keyboard, and whatever still moves stops there. No field has `autoFocus`: the form comes as the words fade and as the actions go back, 140 ms on the UI thread; its end, told by the animation, takes the words away and focuses the first field. A timer of React would run out during the hold. With reduced motion, after the next frame. Closed before then, no keyboard comes.
- **An addition says after what it comes**: « Après : » and the first line of what is above it, cut at one line, over « Pour 2 personnes » when it is needed.
- **The form never goes past its room**, over the keyboard: beyond, it scrolls in the card, and the field written in is brought into view.
- **What comes back pushes the lines under it**: those of the same list go to their new place by `transform` (`MakesWay`). A title, a block of code or a section below is at its new place at once: moving them would take a view that listens around each block of every template.
- A keyboard, a card and a bar move by `transform`, a veil and what comes by `opacity` (ADR-0051). The page is laid out again under the veil, before the card goes back. Reduced motion, VoiceOver and the largest sizes follow D9 of `item-title`.

### D11. What the fiche says

- **Changed**: the stroke in the margin, drawn once when it is kept, and « Modifié par toi ». **Added**: the same, « Ajouté par toi ».
- **Annotated**: under the passage, on ochre as what the capture note adds (`notedGround`), « Noté par toi » and its text, with the small wave of the art direction above it, drawn once.
- **Removed**: a hairline, « Passage retiré » and « Remettre », as high as a target.
- **« Noté par toi »**, at the bottom, keeps « Mes annotations » and the note where they are. The lines that went down come after them, one card each: the quote, in grey, on three lines at most, then the words of the user. « Sommaire » needs no line of its own for them: they follow « Mes annotations ».
- **The top**: « Écrit par l'IA d'après la page · 3 passages de toi ». The lines gone down do not count: they are not in the fiche. The question before a new analysis counts one more kind, a passage changed then removed: its words go down too.
- **Menu**: « Modifier un passage » after « Modifier le titre », on a fiche that has one.
- **Removals of words that nothing keeps** (added, annotation, line of « Noté par toi ») show the message of the app with « Annuler », which writes the same record again; when it cannot, « Enregistrement impossible » says so, then the message comes back.
- The mascot looks over the bar and jumps, as for a title; never with the one of the end of the fiche.

### D12. One pull request, three commits

Neither half is usable alone, and the archive is one. Each commit leaves `make check` green and is reviewed on its own: the server; the data of the app, which shows nothing new; the gestures, all of them, since each is a case of the same layer and its files hold them together. The NAS updates itself in the night after the merge, before the app is installed.

## Risks

- **A new read that sends `shown_text` or `passages`.** Mitigation: the two columns are read by the search triggers, the item, the export and `writePassages` alone; `code-reviewer` is asked to check it; one canary by path.
- **The two functions of D3 drift apart.** Mitigation: the shared cases; a rule added in one language fails in the other.
- **A write sent twice around another one.** iPhone A writes, its answer is lost, iPhone B removes the record, A sends again: the record is back. RG-102 accepts it for every field; words come back, none are lost. The reverse, a removal sent again after B wrote the same record, loses B's words: it needs a lost answer and the same record on both iPhones within one sync. Accepted.
- **After a conflict on one passage, « Remettre »** removes the version shown, and the one that was under « Noté par toi » takes its place. A second « Remettre » brings back the text of Hippo. Rare; nothing is lost.
- **With two versions of one passage, the one under « Noté par toi » may take its place back.** Written again, by « Modifier » or by « Annuler » after « Supprimer », it becomes the last of the list, and rule 2 of D3 gives it the place; the other one goes down. Nothing is lost.
- **Touching to scroll lifts by mistake**: the whole page becomes a target. A `Pressable` gives the touch up to the scroll; to be seen on the simulator, then by use.
- **A long body with a large text** fills the card and the keyboard. The field scrolls, as for a title of 1,000 characters.
- **Six triggers written again** in a migration: the tests of the index run again on the new schema, and a test compares the search before and after on a base of the former version.
- **An older app writes nothing wrong**: it sends no passage, and shows the fiche of Hippo.
