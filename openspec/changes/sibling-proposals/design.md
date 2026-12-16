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

## Alternatives

- **Leave the rule as it was**: the broader categories grow, and the user creates the others. Ghislain refused it.
- **Propose after several items**: the request would have to carry the content of a category. More code, and a first item filed again later.

## Risks

- Too many proposals. Cases 26 to 28 watch it; a proposal is refused in one gesture.
- The eval set is small and invented. What real items give is seen in the review (RG-72).
