# Design

## Context

`items.title` is written by the capture, the extraction, the analysis and a changed note, and read everywhere: lists, search index, sync, export, links between fiches, and what leaves for the AI. See ADR-0060 for the principle.

## Decisions

### D1. `items.given_title`, null without a title of one's own

Migration `00040_item_title.sql` adds `given_title TEXT`, null. `items.title` stays the title shown: no reader of the app, of the search index nor of the export changes. The invariant is `given_title IS NOT NULL` if and only if `user_edited` holds `title`; both are written by the same statements. No row is rewritten and no sequence advances.

### D2. Who writes what

- **`PATCH title`** (`planEdit`): cleaned by `internal/editing` (each run of whitespace, line breaks included, becomes one space; edges trimmed). A title equal to the current one changes nothing. A title equal to Hippo's, or `null`, puts Hippo's back: `title = given_title`, `given_title = NULL`, `title` leaves `user_edited`. Any other: `given_title = COALESCE(given_title, title)`, `title` = the new one, `title` joins `user_edited`. `null` without a correction changes nothing.
- **The analysis, the extraction and a changed note** write Hippo's title: to `given_title` when it is not null, to `title` otherwise. One SQL fragment, `setHippoTitle`, does it for the three.
- **`delete`** clears `given_title` with the rest.

### D3. What leaves for the AI reads Hippo's title

One SQL constant, `hippoTitle` (`COALESCE(given_title, title)`), is used by each read that prepares something to leave or judges it: the analysis queue and the immediate analysis, the extraction (which compares with the provisional title), the web searches, and both sides of a comparison, asked or not. The local search for candidates reads the shown title: nothing of it leaves, and « compare avec X » finds the item by the name its user gave.

A canary word in the user's title is looked for in every byte received by the fake AI service, for each path: night batch, immediate analysis, second pass, web search, link between fiches, requested search and comparison.

### D4. The contract

`ItemPatch.title: string | null`, 1,000 characters at most once cleaned (`extraction.MaxTitleLength`). Blank or longer answers `400 about:blank`. `Item.given_title: string | null`; the app reads it as null when an older server does not send it. `CorrectedField` gains `title`.

### D5. The queue

`FieldKind` gains `title`; the `CHECK` of the queue is widened by the way the note took (`queueSchema.ts`), the waiting writes kept. The overlay does what the server does (D2), so that « Modifié par toi » and « Remettre » are right before the sync. A kept news item with a title of one's own is not undone silently: `isUndoable` counts it as something of the user.

### D6. A layer over the fiche, not an editor inside it

Touching the title measures it, then a layer over the scroll view draws the same text at the same place, on a raised card, while a veil of the colour of the page fades what is around it. The title under it is hidden meanwhile. So the fiche is neither laid out nor drawn again while one writes, the veil is one opacity, and any passage of any template will be lifted by the same layer in the next change. The components take a text, its style and its actions, and know nothing of the title.

- `editing/LiftedPassage`: the card. It lifts (scale 1.02, shadow) in the time of `enter`, and slides only if it would be under the bar at the top or the keyboard.
- `editing/PassageActions`: the pill of glass, under the card or above it when there is no room, growing from the side of the card.
- `editing/EditBar`: « Annuler » and « C'est bon », in the place of the reading bar, above the keyboard.
- `editing/useLift`: idle, lifted, writing. Leaving goes back to the place of the title, measured again.

The keyboard, the bar and the card move together, by `transform`, with the duration and the curve iOS gives for its keyboard.

### D7. What says that it is yours

A thin stroke of ink in the margin of the title and « Modifié par toi » under it; touched, it unfolds « Hippo avait écrit », his title and « Remettre ». « Hippo », not « l'IA »: before the analysis the title comes from the page. The stroke is drawn from top to bottom once, when « C'est bon » is pressed, and is simply there afterwards.

### D8. The mascot

`MascotPeek` comes up behind « C'est bon » while one writes and jumps for joy with its bubbles once it is kept, as at the end of a fiche. The two are never there at once.

### D9. Without motion, with VoiceOver, at the largest sizes

- Reduced motion: the card is at its place at once, the veil fades, neither mascot nor drawn stroke.
- VoiceOver: « Modifier le titre » is an action of the title, and opens the field directly; the layer is modal; the field has a label; the end is announced.
- Accessibility text sizes: the card is at most the room between the bar and the keyboard, and its field scrolls.
- With unsaved words, going back asks « Abandonner les changements ? », as the sheets do.

## Risks

- **A read that forgets `hippoTitle`** would let a word of the user leave. Mitigation: the canary of D3 on every path, and `code-reviewer` asked to look for others.
- **Selecting by a long press and touching the same text**: to be seen on the simulator.
- **The place measured is wrong after a rotation or a change of text size**: the layer closes on both.
