# Design

## Decisions

### D1. The kind is read from the sub-categories that exist

The rule looks at the categories directly under the broader one: one of the same kind as the subject is enough. The user's own way of filing is the model, and no list of kinds is kept anywhere. Under « Dev », « Java & Spring » is a technology and « Architecture & pratiques » is not: an article about Go asks for « Go », an article about code reviews goes to « Architecture & pratiques ». A kind is a sort of thing with a proper name: a city, a language, a tool. A theme is not one, or every new theme would be proposed.

### D2. Two cases where the broader category is right

- The content is not about one subject of that kind: advice for any trip is not about a city.
- The new category would go below the third level. The backend would correct its parent (RG-55) and put it beside the broader category, where it makes no sense: « Quarkus » under « Dev », beside « Java & Spring ». The prompt must therefore not ask for it.

### D3. The examples of the prompt are not those of the eval set

The prompt names other cities and technologies than the cases. Otherwise the run would measure a copy, not the rule.

### D4. What the run must show, written before it is played

Every case three times, each criterion read in the fiches of the report:

- No blocking failure on any case.
- Case 16 (a place in Bruges): « Bruges » proposed under « Voyages & sorties », in two runs of three at least. Another name is a failure of the criterion.
- Case 24 (an article about Go): « Go » or « Golang » proposed under « Dev », in two runs of three at least. The expectation of the case changes because the rule does, before any answer is seen.
- Cases 26 (a Java framework beside « Spring Boot », on the fourth level), 27 (advice for any train trip) and 28 (a subject whose broader category holds themes only): filed, never proposed, in the nine plays.
- The other cases accept no proposal: none in any run. A single one, there or in cases 26 to 28, means the wording goes back to work, and Ghislain is asked before another run.

The former cases say little about too many proposals: nearly all of them have a precise category that fits. Cases 26 to 28 are the real watch.

**Result, 2026-12-17.** Version 8 does not meet D4: « Bruges » in one play of three, and in one of six more. « Go » passes with two of three; nothing is proposed in cases 26 to 28 nor in the others. Reports: `2026-12-17-prompt-v8.md`, `-v8-2.md`.

Version 9 meets it: « Bruges » in two plays of three, « Go » in three of three, nothing proposed in cases 26 to 28 nor in the other cases that accept no proposal, no blocking failure in 102 plays. Reports: `-v9.md`, `-v9-2.md` (the third play), `-v9-3.md` (cases 40 to 47).

### D5. Version 9: a sequence of decisions

Version 8 listed the conditions; the broader category « fits », so the model stopped there. Version 9 says in which order to decide, and that filing in the broader category is an error when a sub-category is of the same kind. Alone, this step gave « Bruges » in seven plays of eight and « Go » in seven of eight (`-v9-4.md`).

The three exceptions stay after the rule. A reviewer found that order illogical, since the rule is read first. Moving them before it, with other examples of themes, was played: « Bruges » in three plays of six, too few to say that it is worse, but no better, and case 13 wrong in six of six (`-v9-5.md`). With the order kept, no exception was broken in any play of cases 26 to 28 and 46, so the measured text stays.

Known cost: case 13 (a range hood) goes to « Astuces pratiques » instead of « Ménage » in three plays of three, against two of nine with version 8. Not blocking: both exist and the item is moved in one gesture. Part of it comes from step 2, which alone gives four wrong plays of eight. Naming « Ménage » among the themes is not the cause: without it, the case stays wrong (`-v9-5.md`). Case 15 (a place in Lille) is also filed one level too high in one play of three, never in three with version 8, and right in six of six with the variant.

Not tested: the reuse of a category that is itself proposed. No tree of the eval set holds one.

### D6. Version 9: a fact once, a measure per line

Two rules of writing, from defects read in the fiches of version 8: the summary, the key points and the details said the same thing, and measures ran on in one paragraph. Same cases, versions 8 and 9: repeated sentences (70 % of their words, or more, in another sentence of the fiche) 17 % and 11 %, lines of text over 450 characters 0.40 and 0.17 per fiche, cost 0.0015 and 0.0017 $ per fiche.

Nineteen real public pages, kept out of the repository, were played once on each version: long paragraphs 3.8 and 1.0 per fiche, facts still missing 148 and 169, of which 17 on one page where the second pass was refused. Played three more times, that page lost none of them, but one answer of version 9 was cut at the output cap. A reader who did not know the versions preferred version 9 ten times of sixteen; its fidelity was judged level at best (4.2 against 4.4 of 5). Version 9 is easier to read, not more faithful. The raw answers on real pages and the notes of that reader are kept outside the repository, which is public: the figures of this paragraph cannot be checked from it, nor can those of the next one.

Left out after a measure: a last re-reading step (no gain), a low effort of thinking (28 wrong categories instead of 6), a high one (4 answers cut of 14 real pages).

## Alternatives

- **Leave the rule as it was**: the broader categories grow, and the user creates the others. Ghislain refused it.
- **Propose after several items**: the request would have to carry the content of a category. More code, and a first item filed again later.

## Risks

- Too many proposals. Cases 26 to 28 watch it; a proposal is refused in one gesture.
- The eval set is small and invented. What real items give is seen in the review (RG-72).
