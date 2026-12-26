# item-covers

## ADDED Requirements

### Requirement: The page of a post of Reddit is never asked for a cover
Neither the extraction nor the night SHALL ask Reddit for the cover of a post, nor follow a link to one: the item has none, and shows its pattern (RG-147, RG-154).

#### Scenario: A night asks nothing of Reddit
- **GIVEN** posts of Reddit extracted before the update, and one by a short address whose requests met a network outage until it fell back
- **WHEN** a night passes
- **THEN** nothing was asked of Reddit, and `cover` is null for each

#### Scenario: A night stops before a post
- **GIVEN** a link of before the update that redirects to a post of Reddit
- **WHEN** a night passes
- **THEN** the link was asked and the post was not, and `cover` is null
