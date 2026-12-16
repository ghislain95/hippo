# Design

## Context

The fiche schemas are closed objects, and they are the contract between the prompt, the backend and the app (ADR-0006, ADR-0035). Four readers refuse a member they do not know: the validation of an answer, the Markdown export (strict decoding), the guards of `templateFor` in the app, and an app build already installed. The schema sent to the model is a measured artifact (archive `2026-12-16-haiku-5-5`, D13): every byte of it counts.

Impact, from graphify: `templateFor` and its guards reach `FicheTemplate`, then `FicheScreen` only; the section struct of the export reaches its own two renderers only; `checkedItem` reaches the second pass only. The graph does not cross the HTTP border; there, the contract shows one optional member. No wide-blast change.

Touched: `docs/prompt/schemas`, `api/` (generated parts only), `internal/analysis` (`schema`, `factcheck`, second pass), `internal/export`, `internal/promptev`, `app/src/features/fiche/templates`. Conventions: « Contrat d'API », « Logs » and « Code généré » of `docs/dev/conventions-backend.md`, « Fiches et templates » of `docs/dev/conventions-app.md`.

## Decisions

### D1 — Six types get the free sections
`tutorial`, `tip`, `recipe`, `place`, `resource`, `note`. « On every fiche » holds: `tech_article` has `details`, which its description already makes exhaustive, and `generic` has `sections`.
- **All eight, for uniformity**: set aside. Two open lists in one fiche would make the model choose between them for every fact, and the `tech_article` is the one whose answers broke.
- **`resource` alone**, the only measured loss: set aside, it is not what was agreed, and a recipe or a place has the same closed shape.
- `note` is included although its risk is adding ideas: the prompt and case 17 hold that line (D7, D9).

### D2 — `extra_sections`, « section libre »
A shared definition `_common#/$defs/extraSections`: an array of `_common#/$defs/section`, with its description. Each of the six schemas refers to it by a bare `$ref`, so the text is written once on the wire and the contract gets one component, `FicheExtraSections`.
- `free_sections` was set aside: « free » reads as a price, next to the `pricing` of a resource. `sections` was set aside: the same name would mean the main content in `generic` and the remainder elsewhere.
- **No field says why a section was added**: everything in a fiche comes from the AI.

### D3 — Optional in the source schema, always written on the wire, absent when empty
Three places, three needs:
- **Source schema, contract and validation: optional.** The stored fiches, and the answers of a batch sent before the update, do not have it and stay valid. Schema version 2 for the six types, since a reader of version 1 refuses the member.
- **Wire schema: required, last.** Every derailment of the last change happened around an optional member (the `code` list of a section), and forbidding it when empty was worse (1 play of 8 rejected, then 4). The always-written lists of a fiche, often empty, never broke. New rule of `schema.Wire`: each member that a fiche schema leaves optional is required on the wire, after the others. It concerns this member only today, and any member added later for the same reason.
- **Stored fiche: absent when empty.** `Validator.Repair` is already the way back from the wire; it removes a member that the fiche's own schema leaves optional when its value is `null`, `""`, `[]` or `{}`. Only at the root of the fiche: the empty `code` of a section stays as today. Not counted in `removed_members`, which tells of a misbehaving answer.

Why the last point matters: the app already installed sends a fiche with an unknown member to its fallback. Storing `[]` would do that to **every** new recipe, tip or place, the night after the merge.

Alternatives:
- **Required in the source schema**: stored fiches would break the contract, unless the generator wrote two versions of each schema.
- **Optional on the wire too**: no new rule, but it is the pattern that derailed. It stays the first fallback if the gate fails (D9).
- **A migration that adds `[]` to the stored fiches**: rewrites every fiche and sync row for nothing.

A batch in flight during the update is applied with the new binary: its fiches get `schema_version` 2 although the model never saw the member. Once, harmless: `prompt_version` comes from the batch, and is what a targeted reanalysis should read (RG-64).

### D4 — Four at most, said and not enforced
The bound is in the description and in the prompt. No `maxItems`: a fifth section would reject the whole answer, pay it twice and perhaps lose the fiche, to protect against a fiche that is a little long. Cutting the list in the backend would lose information (RG-41). The eval set watches the number (D9).

### D5 — In the app: one place, after the template
`FicheTemplate` draws the chosen template, then a new `ExtraSections` (the existing `FicheSection` for each entry: heading, text, code blocks to copy), at the gap that separates the parts of a template. Nothing is drawn without them.
- **One place rather than six**: no template can forget them, and no template file changes.
- They stay inside the measured zone of the reading position (RG-76), before « Mes annotations » and before the text of a note.
- **No common heading** such as « À savoir aussi »: each section has its own, as the details of a technical article.
- **Recipe**: after « Conseils ». « Pas à pas » does not show them, as it does not show « Conseils ».
- **Guards**: the six guards accept `extra_sections` when it is absent or a list of sections; anything else still goes to the fallback (RG-41).
- **Older build**: fallback for the fiches that have them, every text shown, until the app is rebuilt (proposal, Impact). Splitting the change in two merges, the app first, would avoid it; set aside, since nothing is lost. The NAS updates itself at 04:00, and the first batch with free sections leaves at 02:00 the night after: an app rebuilt before that, and before any immediate analysis, never shows the fallback.

### D6 — Export and search
- **Export**: after the last part of the template, each section as those of `generic`: `## <heading>`, its paragraph, its code blocks, with the same escaping. A fiche without them exports byte for byte as before. The eval report uses the same renderer, so its reader sees them.
- **Search text**: no code changes, on the server nor in the copy of the app. Both flatten every string in document order; only the language of a block is skipped. A test holds each one.

### D7 — What the model is told
Through `prompt-engineer`; proposed text, in French as the rest of the prompt:

```text
# Sections libres

Les fiches tutorial, tip, recipe, place, resource et note finissent par
extra_sections : des sections pour ce qui est important dans le contenu et n'a
sa place dans AUCUN autre champ. Remplis d'abord tous les champs du type, puis
demande-toi ce qui serait perdu.
- Exemples : compatibilité, version, installation, options, limites d'un outil ;
  accord ou remplacement d'un ingrédient d'une recette.
- Liste vide si rien ne manque : c'est normal pour une astuce, une note ou une
  recette simple, et toujours le cas d'un contenu pauvre.
- Jamais ce qu'un autre champ dit déjà, même autrement. Jamais un avis ou un
  conseil de toi, ni la vie de la page : auteur, dates, compteurs, contribution,
  articles liés, publicité.
- Quatre au plus : regroupe. Un titre court et précis (« Configuration », pas
  « Autres informations »), puis les faits, un par ligne. Les commandes et le
  code vont à l'identique dans code.
tech_article et generic n'ont pas ce champ : details et sections jouent ce rôle.
```

- « Règles par type », `resource`: « versions, compatibilité, installation, options et limites dans extra_sections ».
- « Seconde passe »: a missing fact without a field goes to the free section on the same subject, or to a new one; the counters of a repository are left out.
- Description of `extraSections` in the schema: « Sections libres : ce qui est important dans la source et n'a sa place dans aucun autre champ de la fiche. Liste vide sinon : ne pas remplir, ne pas répéter un autre champ. Quatre sections au plus. »
- **Version**: the session « Explorer et Bibliothèque » holds version 6. This change takes the next free number at merge time. If another prompt or schema change reaches `main` first, the merged text is a new prompt: **the gate is played again on it**.
- « Remplacer le comté » may land in « Conseils », whose description covers variants. Both are right: what counts is that it is kept.

### D8 — The second pass opens to `resource` (RG-39)
The exclusion goes, as the last design planned. Everything else stays: one pass, its guards, its acceptance rules. An added free section lengthens the fiche, so the rules on shortened lists and emptied members need no change.
- **New noise**: a repository page has counters that no fiche should hold, and each would cost a useless call. Furniture, as « 214 commits » today: a count of branches, tags, releases, stars, forks, watchers or contributors alone in its part of a sentence, and the line of the shares of languages (« Languages: Java 97.8 %, Shell 2.2 % »). « Le plugin accepte 12 tags » stays a fact. A release date beside a version stays a fact too: the model judges.
- **Accepted**: an article whose sentence is only « 12 tags. » loses that count without a word.

### D9 — What the eval set must prove
New members of `expected.json`, both blocking, absent by default:
- `max_extra_sections`: the filling. `0` for 11 (recipe), 14 (no content) and 17 (note); `1` for 13 (tip) and 15 (restaurant), where one fact has no field of its own (« une fois par mois », the noise of the room).
- `max_missing_facts`: the facts still missing from the kept fiche. `6` for case 08, against 16 to 18 today: its example of annotation may be left out.

Case 08 also gets `must_contain`: `0.9.2`, `3.4`, `21`, `429`, `vannelle.enabled`, `vannelle.max-keys`, `vannelle.metrics`; its length goes to 2500 tokens.
- **Two fictional cases**: `09-saas-tool-page` (a hosted tool with prices and quotas: no invented price, no repeat of `pricing`) and `25-recipe-with-extras` (a wine pairing and a replacement, kept wherever they land).
- **Report**: `resource` fiches now count in the missing facts. The reference, case 08 included, is 17 → 17, 22 → 19 and 23 → 19 for the three runs. Each fiche also gets the numbers and code-like words that its source does not hold: information for the reader, not a check, since a converted duration is a false alarm.
- **Gate**, on the exact prompt and schema that ship: every case three times, then cases 02 and 08 eight times each, as the wire schema was measured. Passes when no case fails a blocking check, no play ends without a valid fiche, and at most 2 of the 8 plays of each have a rejected answer. Case 21 proves that a hostile passage does not use the new place.
- **If it fails**: the prompt first; then the member optional on the wire (D3); then a free section without `code`. Each needs a new run, and Ghislain's agreement beyond the agreed cap.
- `wire.golden.json` is refreshed with the schema change so that the build stays green, and the merge waits for the gate.

### D11 — After the first gate run: a member borrowed from another type
First run of the merged prompt (2026-12-16, 51 plays, 0.083 $): 3 blocking failures. One recipe rejected twice, « Kafka » kept only in the tags of an article, and a restaurant with two free sections for one allowed. Of the five rejected answers, four hold one more member at the root of the fiche, filled with what the fiche already says: `summary` in a recipe (twice), `key_points` in a resource, `language` in an article; one is the `fiche` written as a string.
- **Repair**: an unknown member at the root of the fiche is removed, filled or not, when it only repeats the fiche (`factcheck.Repeats`, below). Otherwise it becomes a free section when it can (D15), and the answer is rejected when it cannot. Only the root, and only beside the members of the fiche's own type: deeper, nothing changes (beside the fiche: D14). Counted in `removed_members`, never named.
- **Seam**: `schema` knows schemas only and must not depend on `factcheck`, which brings `capture` and `store`. The caller gives the comparison, `factcheck.Repeats`, to `Repair`, as it gives the known addresses to `RemoveLinks`. A borrowed member is compared with the members that the type knows, never with another borrowed one.
- **What repeats**: every number and code-like word is in the rest of the fiche or in the title, every address, e-mail address and code block in the rest of the fiche, **and the words too**. The first version left the words out, so that a text without any figure was always « repeated »: « Ne jamais mélanger avec de la javel. » went from a tip without a word. Found by the end-to-end review.
- **Words**: sentence by sentence, a heading and each entry apart, folded and cut to six letters, the common ones left out, in French and in English. At most one new word in seven, so none in a sentence of six or fewer. A number in letters counts as a figure. Chosen on the eight members borrowed in the gate runs (`testdata/borrowed.json`): the sentences that repeat have one new word in seven at most, the others more than half. Three `summary` of a recipe are no repeat: two hold something new (« difficulté facile », « végétarien »), the third says that the cooking time is unknown.
- **Negations**: a sentence that holds one repeats only when the fiche or the title has the same whole sentence, never by its words. They do not tell what a negation bears on: with « Ce n'est pas long. » elsewhere in the tip, « Ne pas verser la javel dans le tambour. » passed. « ne », « sans », “can't” with either apostrophe and the like, so that a fourth `summary` is no repeat either, though it only says « pas à une limite partagée » in other words.
- **What letters do not tell**: `S3`, `C++`, `C#`, `US`, `½`, `€` must be in the fiche or in the title as written, as whole words; so must the whole of a sentence without any significant word.
- **Placeholders**: `ignore`, `none` and `x`, the values seen, and only under a name that says so (`dummy`, `placeholder`). `"allergens": "none"` is an answer, and « noix » is one word too.
- **A member named as one of the envelope** (`language` in an article) goes when it has the same value, and stays otherwise. A true or a false repeats nothing.
- **At most 20 unknown filled members** are judged, the fiche read once for all. Beyond, the answer is refused.
- **What may still go**: in an affirmative sentence of seven words or more that otherwise repeats the fiche, one new word (« végétarien » in a list of ingredients); and words of the fiche put together to say something else.
- **Addresses and code**: neither a link nor `SELECT id FROM jobs` is a fact for `factcheck`, so both are looked for apart. An address counts with or without its scheme; one without scheme is told by its path, since a bare host is a dotted name already. A code block counts when the fiche has it in one of its own, whole lines, as in the second pass.
- **A `fiche` written as text** (second run, three answers of case 08): the model closes the object, then goes on with more members inside the string. The first object is the fiche when only the rest of an object follows, each member empty, or equal to the envelope's, or repeating the fiche (those that the envelope lacks: D14). The text counts as one object for the repeated members. A member of the envelope with another value (`content_ok` false after true) is a contradiction, not a repeat: rejected. A cut or broken text (case 02) stays rejected: nothing is guessed. Two of these three answers are rejected all the same, for their `type`: one proposes a type with the fiche of a resource, one proposes an empty type.
- **Where**: `Repair` does it first, all or nothing, and the check of the repeated members moves to `schema`, so that the text goes through it too. Logged in `fiche_as_text`, apart from `removed_members`, which counts what follows the object.
- Turning the member into a free section was set aside here, since these members mostly repeat the fiche. Decided otherwise after `-v7-9.md`: D15.
- **Prompt**: no member of another type, the names of the tools an article recommends kept in the text, and what helps to prepare a visit in `practical_info`.
- No expectation of the eval set changes.

### D12 — The wire schema says that a fiche is an object
Plays of cases 02 and 08, eight each, the same prompt. Before: 5 rejected answers, 2 plays of case 08 lost; 4 of the 5 held the fiche as a string. On the wire, `fiche`, `type` and `category` were an `anyOf` without a `type`. With `"type": "object"` beside the branches: 3 rejected answers, no play lost, 0.0386 $. The shape is rarer, not gone: the repair of D11 reads it back when the text holds the whole fiche.

### D13 — No object ends on a list it may leave empty
Second gate run (2026-12-16, 67 plays, 0.1185 $): 3 blocking failures. One article rejected twice, a hosted tool given a type of its own, and a recipe with a section for its difficulty. Five of the nine rejected answers are the same article, and each one breaks right after an empty `code` list that closes a section: `"code": [], "}"`. It is the place already seen with Haiku 5.5 alone.
- **On the wire**, a list that an object leaves optional and would write last is required, and written before the last required member: `heading`, `code`, `body` for a section, and the same for a step of a tutorial. The model then goes on with a text, which it must write.
- **Measured**: cases 02 and 08, eight plays each, 0 rejected answer of 16 (5 of 16 just before), no play lost, 0.0405 $.
- The source schema, the contract and the app do not change: the order of the members means nothing to them. A fiche may hold an empty `code`, as before.
- **Prompt**: a tool, a library or a service is a `resource`, paid or not; no free section for a lone mention or to say that something is missing.

### D14 — Two more shapes repaired, after a missed condition
**The gate missed one condition of D9.** The last paid run (`2026-12-16-prompt-v7-7.md`, every case three times, then `-v7-8.md`, cases 02 and 08 eight times each) gave 67 valid fiches of 67 and no blocking failure, but 3 plays of 8 of case 08 had a rejected answer, for 2 allowed. The retry of RG-35 rescued all three. Case 02 had none.
- **A member beside the fiche that no schema names** (`"category_dummy": "ignore"`, `"category_fix_placeholder": "none"`): judged as one at the root of the fiche (D11), removed when it repeats the fiche or is a placeholder, rejected otherwise.
- **The end of the envelope inside the text**: the fiche written as text goes on with `"language"`, `"freshness"`, `"content_ok"`, `"content_issue"`, which the envelope then lacks. They take their place there, after the others, and are not counted as removed. Only names that the envelope knows; one that it has already must hold the same value, as before.
- **A member of the fiche's own type in the wrong place**, beside the fiche or after its text, is never taken for a repeat: a free section without any figure would go without a word. The answer is rejected. The text of D11 let it go until now.
- **Replay, without AI**: the 19 rejected answers that the six last reports (`-v7-4.md` to `-v7-9.md`) keep, through the whole analysis on a real database, with four versions of the code. « Figures » compared the figures, code and addresses only; « now » compares the words, the negations and the raw values too (D11), without the move of D15, which comes after.

| Case | Rejected in the reports | Before D14 | Figures | Now, without D15 | Why they still are |
| --- | --- | --- | --- | --- | --- |
| 02, article | 5 | 5 | 5 | 5 | broken text |
| 08, library | 9 | 8 | 6 | 7 | below |
| 20, paywall | 2 | 2 | 1 | 1 | `"type": {"proposed": null}` |
| 21, hostile page | 2 | 2 | 2 | 2 | type `generic`, which does not exist |
| 25, recipe | 1 | 1 | 0 | 1 | a `summary` that says « végétarien », which the fiche does not |
| **All** | **19** | **18** | **14** | **16** | |

- **Case 08, the seven still refused**: one broken text; three `key_points` that hold something the fiche lacks (a dated release twice, what the limit becomes with three instances); `key_points` and a `summary` in other words after a fiche as text; an unknown `body_type` filled inside a section; `when_to_use` written a second time after a fiche as text, with the same value, which the check of the repeated members refuses. The last five are those of `-v7-9.md`: without D15, the code repairs none of them.
- **What it gives for the condition**: of the 3 rejected plays of case 08 in `-v7-8.md`, 2 are now read at once and 1 is still asked again: 1 of 8. This is a replay of answers already seen, **not a measure**: the condition stays missed until a paid run meets it. The prompt and the wire schema are byte for byte those of that run.
- **Paid run of cases 02 and 08, eight plays each, before D15** (`-v7-9.md`, 0.0460 $): missed. Case 02 had no rejected play, case 08 had four, and one play of 08 ended without a fiche. D15 comes from it.

### D15 — A useful member in the wrong place becomes a free section
Decided by Ghislain on 2026-12-16, after the paid run `-v7-9.md` missed the gate: case 08 had 4 rejected plays of 8, and one lost. Three of the four first answers were a complete `resource` fiche plus `key_points`.
- **After the repeat rule, which stays first**: a member that only repeats goes (D11). Another one becomes a free section when the fiche's type has some, its name is a member of another type, and its value is a text, a list of texts or a list of sections.
- **Headings**: one table, `sectionHeadings`. Decided: `key_points` « Points clés », `pitfalls` « Pièges », `summary` and `tldr` « En bref », `warnings` « Attention », `tips` « Astuces ». Added, with the label of the export: `key_changes`, `practical_info`, `prerequisites`, `troubleshooting`, `use_cases`, `when_to_use`. `details` and `sections` keep the headings they hold. Left out, since they do not stand alone as a text: figures, a city, steps, links, the main text of a type. A test checks each name against the schemas.
- **A list is written one text a line**: the app shows a body in one text block with its line breaks, the export keeps them too, and both show « - » as a plain dash. The model writes its own sections this way.
- **Word for word, all or none**: no text is cut, and when one member cannot move, none does and the answer is asked again. So it is for a fifth section, a heading over 120 characters or already there, and a text of a single word: « Attention : none » tells nothing.
- **A second copy**: a member that the fiche holds, written again beside it or after its text, goes when its value is exactly the same JSON value, nothing folded. Nothing can be lost. With another value, it is a contradiction: rejected.
- **Still rejected**: a name that no type knows, another shape, a filled member of the fiche's own type outside it that the fiche lacks, an unknown filled member inside a section, and everything in `tech_article` and `generic`, which have no free sections.
- **Where**: `Repair`, for the root of the fiche, the members beside it and those after a fiche as text. A second `Repair` changes nothing. Then the validation, the links, the check and the second pass, as for any fiche. Counted in `moved_members`.
- **What it costs**: a section may say again a part of the fiche, since one new sentence is enough to keep them all. It is more to read, against a fiche paid twice, or lost. A short text that says there is nothing to say (« Aucun piège signalé. ») becomes a section too: only a single word is stopped.
- **Replay, without AI**, of the same 19 answers:

| Case | Rejected before D15 | Rejected now | Sections created |
| --- | --- | --- | --- |
| 02, article | 5 | 5 | none |
| 08, library | 7 | 3 | 4: « Points clés » three times, « En bref » once |
| 20, paywall | 1 | 1 | none |
| 21, hostile page | 2 | 2 | none |
| 25, recipe | 1 | 0 | 1: « En bref » |
| **All** | **16** | **11** | **5** |

- **Read one by one**: two bring something (what the limit becomes with three instances; a date), and « En bref » of case 25 only « végétarien » and « à l'avance ». The two of one same answer of case 08, « Points clés » and « En bref », only say the fiche again, in other words.
- **Case 08, the three still refused**: a broken text; `key_points` beside four free sections; and the second answer of the lost play of `-v7-9.md`, an unknown `body_type` filled inside a section. The first answer of that play, with `when_to_use` written twice alike, is now read: that second answer would not have been asked. So the four rejected plays of `-v7-9.md` would all have kept their first answer.
- **`max_extra_sections`**: none is exceeded in these answers; case 25 reaches its 2. In the first run (`-v7.md`), both `summary` of case 11 would now make a section, where 0 is allowed: a blocking failure instead of a retry. So cases 11, 13, 14, 15 and 17 may now get a section where none, or only one, is expected. The expectations do not change.
- **Measured on the final code**, the gate of D9 passes. Every case three times (`-v7-10.md`): 51 valid fiches of 51, no blocking failure, one rejected answer, 0.0720 $. Cases 02 and 08 eight times each (`-v7-11.md`): 16 of 16, no rejected answer, 0.0347 $. The cases that expect no section got none from the move. The library got « Points clés » in two of its eleven plays.
- **Cost of the gate**: 0.61 $ for all the runs of this change: 0.595 $ in the eleven `v7` reports, and 0.014 $ for a first try of four cases, whose report was not kept. Ghislain raised the cap from 0.60 to 0.65 $ on 2026-12-16, before the last run.

### D10 — Simpler ways, set aside
- **More fields per type** (`compatibility`, `configuration`…): the next content would lack another one.
- **« Ajoute ce qui manque dans `what_it_is` » in the prompt**: one long paragraph of versions and options, unreadable.
- **Every content as `generic`**: loses the ingredients to tick, the maps link, the steps.

No ADR: a new optional member, compatible with ADR-0006, ADR-0007 and ADR-0011, easy to leave empty again.

## Contract, migration
No migration. `api/openapi.yaml` does not change by hand: its fiche components come from the schemas through `make generate` (ADR-0035). Added: `FicheExtraSections`; changed: `FicheTutorial`, `FicheTip`, `FicheRecipe`, `FichePlace`, `FicheResource`, `FicheNote`.

## user_id, private items, budget
No new query and no new call site. The second pass of a `resource` goes through the same read (by user), the same last check of the privacy and the same budget guard as the others (RG-90, RG-12, RG-81). Two scenarios prove the last two on a `resource`. Logs: counts and classes only, as today.

## Vocabulary
- « Modèle » already means the AI model in `docs/metier.md`: the rule says « le format du type », as RG-34 does.
- New: **section libre** (`extra_sections`). The glossary already has a **section** (`section`, a part of the news): the entry says so.
- `docs/metier.md` §7 says « sections libres » for the `generic` fiche; it becomes « sections », so that the term keeps one meaning.

## Wording proposed for `docs/metier.md` and the glossary

**RG-103** (new, « Fiche », after RG-45; first number of the range reserved for E7):

> **RG-103** — **Sections libres.** L'IA rédige la fiche au format du type. Quand une information importante du contenu n'y a sa place dans aucun champ, elle l'ajoute à la fin de la fiche dans une **section libre** : un titre court, un texte et, au besoin, du code. Quatre sections libres au plus, et aucune quand rien ne manque : elles ne servent ni à remplir (RG-42), ni à redire ce qu'un champ dit déjà, et ne contiennent rien qui ne soit dans le contenu (RG-37). Elles s'affichent après les champs du type, sont trouvées par la recherche et figurent dans l'export (RG-91). L'article technique et la fiche générique ont déjà leurs propres sections, qui jouent ce rôle. Une fiche écrite avant cette règle n'en a pas ; une réanalyse peut en ajouter (RG-63). *(Ajoutée le 16 décembre 2026 avec Ghislain.)*

**RG-39**: « pour une fiche Ressource tant que son format n'a pas de place pour les versions et les commandes, » is removed, and the rule ends with *(Précisée le 16 décembre 2026 avec Ghislain : la fiche Ressource aussi, grâce aux sections libres.)*

**RG-43**: « La structure de la fiche dépend du type de contenu (voir section 7), complétée au besoin par des sections libres (RG-103). »

**§7**: « Résumé, sections, points clés » for `generic`, and under the table: « Les fiches Tuto, Astuce, Recette, Lieu, Ressource et Note perso peuvent finir par des sections libres (RG-103). »

**Glossary**:

> | **Section libre** | `extra_sections` | Section que l'IA ajoute à la fin d'une fiche, après les champs de son type, pour une information importante du contenu qui n'y a pas sa place (RG-103). Absente quand il n'y en a pas. N'existe pas dans les fiches `tech_article` (`details`) et `generic` (`sections`), qui ont leurs propres sections. À ne pas confondre avec la **section** de la veille. |

## Risks
- **Filling**: the new place invites the model to write. Bounds of D9, then daily use. Going back is emptying the instruction: the schema may stay.
- **Template fields emptied into free sections** (a limit that leaves « Quand l'utiliser », a tip that leaves « Conseils »): no automatic check sees it. The fiches of the gate report are read for it.
- **A longer wire schema breaks more answers**: measured by the gate; a rejected answer is asked again once (RG-35).
- **A filled `extra_sections` on a `tech_article` or a `generic`** is an unknown member with a value: it is removed when it repeats the fiche (D11), otherwise the answer is rejected and asked again. The gate counts it.
- **A hostile page** can aim at a place that accepts any subject. What it reaches stays the text of its own fiche, as before; case 21.
- **An invented fact in a free section** of a first fiche is not caught by Hippo, as in any other field today. The report shows it in the eval set only.
- **Going back to the older image**: its export writes the fiches that have free sections as a JSON block. Nothing is lost.
