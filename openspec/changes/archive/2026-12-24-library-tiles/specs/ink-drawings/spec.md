## ADDED Requirements

### Requirement: A category keeps its own ink pattern
The app SHALL draw for a category a pattern of ink curves that depends on its identifier alone: the same on its tile and on its page, at every start and offline, whatever its name, its colour or its place become. Texts being written over them, the curves SHALL be drawn in the opposite of the colour written on the surface, ink under white and white under ink, so that no text loses contrast on them; they SHALL never end inside the frame (RG-59, RG-131, ADR-0056).

#### Scenario: A category has the same pattern on its tile and on its page
- **GIVEN** the root Cuisine
- **WHEN** its tile and its page are shown, then again once it is renamed, recoloured and moved
- **THEN** each draws the same curves, around the same point

#### Scenario: The curves take nothing from the texts
- **WHEN** the pattern is drawn on each colour of the palette, and on one outside it
- **THEN** the text written on the surface has more contrast on a curve than on the fill

#### Scenario: The pattern of a category fills its frame
- **GIVEN** the highest tile, a tile as wide as the shelves and the header of a page, on the narrowest and the widest iPhone
- **WHEN** the pattern of any category is drawn in it
- **THEN** the curves cover the whole frame
