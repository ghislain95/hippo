# Design

## Decisions

### D1. The kind is read from the sub-categories that exist

The rule looks at the categories directly under the broader one: one of the same kind as the subject is enough. The user's own way of filing is the model, and no list of kinds is kept anywhere. Under « Dev », « Java & Spring » is a technology and « Architecture & pratiques » is not: an article about Go asks for « Go », an article about code reviews goes to « Architecture & pratiques ».

### D2. Two cases where the broader category is right

- The content is not about one subject of that kind: advice for any trip is not about a city.
- The new category would go below the third level. The backend would correct its parent (RG-55) and put it beside the broader category, where it makes no sense: « Quarkus » under « Dev », beside « Java & Spring ». The prompt must therefore not ask for it.

### D3. The examples of the prompt are not those of the eval set

The prompt names other cities and technologies than the cases. Otherwise the run would measure a copy, not the rule.

### D4. What the run must show, written before it is played

Every case three times. « Proposed » means a new category under the expected parent.

- No blocking failure on any case.
- Case 16 (a place in Bruges): proposed in two runs of three at least.
- Case 24 (an article about Go): proposed in two runs of three at least. Its expectation changes because the rule does, before any answer is seen.
- Case 26 (a Java framework beside « Spring Boot », on the fourth level): filed in « Java & Spring », never proposed.
- Case 27 (advice for any train trip): filed in « Voyages & sorties », never proposed.
- The cases that accept no proposal: none in any run. More than one, and the wording goes back to work.

## Alternatives

- **Leave the rule as it was**: the broader categories grow, and the user creates the others. Ghislain refused it.
- **Propose after several items**: the request would have to carry the content of a category. More code, and a first item filed again later.

## Risks

- Too many proposals. Cases 26 and 27 and the former cases watch it; a proposal is refused in one gesture.
- The eval set is small and invented. What real items give is seen in the review (RG-72).
