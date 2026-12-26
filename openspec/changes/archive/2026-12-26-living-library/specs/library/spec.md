# Delta: library

## ADDED Requirements

### Requirement: The header of a category's page moves with the scroll
While the page of a category scrolls, the curves of its header SHALL leave slower than it, by three tenths of the scroll, always covering what is seen of it, and be at their place when the page is at its top or pulled below it. Its number SHALL roll from 0 when the page opens, and from its last value when what is listed changes. Neither SHALL move with reduced motion (RG-131, ADR-0051).

#### Scenario: The curves of the header leave slower than it
- **GIVEN** the page of a category at its top
- **WHEN** it is scrolled by 100 points, then past its header, then pulled below its top
- **THEN** its curves are 30 points below their place, then do not move any more, then are at their place

#### Scenario: The curves cover the header all along
- **GIVEN** the page of any category, on the narrowest and the widest iPhone
- **WHEN** it is scrolled until its header is out of sight
- **THEN** its curves cover all that is seen of it at each moment

#### Scenario: The number of a page rolls
- **GIVEN** Tech with 12 items, 3 of them in Dev
- **WHEN** its page is opened, then narrowed to Dev
- **THEN** its number rolls from 0 to 12, then to 3, and VoiceOver reads « 12 éléments », then the one of the page narrowed, at once

#### Scenario: The header is still with reduced motion
- **GIVEN** iOS set to reduce motion
- **WHEN** the page is opened, then scrolled by 100 points
- **THEN** its number is there from the first image, and its curves keep their place
