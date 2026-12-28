# Design

## Context

`items.title` is written by the capture, the extraction, the analysis and a changed note, and read everywhere: lists, search index, sync, export, links between fiches, and what leaves for the AI. See ADR-0060 for the principle.

## Decisions

### D1. `items.given_title`, null without a title of one's own

Migration `00040_item_title.sql` adds `given_title TEXT`, null. `items.title` stays the title shown: no reader of the app, of the search index nor of the export changes. The invariant is `given_title IS NOT NULL` if and only if `user_edited` holds `title`; both are written in the same transaction. No row is rewritten and no sequence advances.

### D2. Who writes what

- **`PATCH title`** (`planEdit`): cleaned by `internal/editing` (each run of whitespace, line breaks included, becomes one space; edges trimmed). A title equal to the current one changes nothing. A title equal to Hippo's, or `null`, puts Hippo's back: `title = given_title`, `given_title = NULL`, `title` leaves `user_edited`. Titles are compared word for word, whatever the spaces between them: one of Hippo may hold several in a row. A note and a title in one body: the note first. Any other: `given_title = COALESCE(given_title, title)`, `title` = the new one, `title` joins `user_edited`. `null` without a correction changes nothing.
- **The analysis, the extraction and a changed note** write Hippo's title: to `given_title` when it is not null, to `title` otherwise. One SQL fragment, `setHippoTitle`, does it for the three.
- **`delete`** clears `given_title` with the rest.

### D3. What leaves for the AI reads Hippo's title

One SQL constant, `hippoTitle` (`COALESCE(given_title, title)`), is used by each read that prepares something to leave or judges it: the analysis queue and the immediate analysis, the titles that the list of categories shows as examples in every analysis (`filed_items.go`), the extraction (which compares with the provisional title and writes it back when a page cannot be read), the check of the links after an analysis, the web searches, and both sides of a comparison, asked or not. The local search for candidates reads the shown title: nothing of it leaves, and « compare avec X » finds the item by the name its user gave.

A canary word in the user's title is looked for in every byte received by the fake AI service, for each path: night batch, immediate analysis, second pass, web search, link between fiches, requested search and comparison.

### D4. The contract

`ItemPatch.title: string | null`, 1,000 characters at most once cleaned (`extraction.MaxTitleLength`). Blank or longer answers `400 about:blank`. `Item.given_title: string | null`; the app reads it as null when an older server does not send it. `CorrectedField` gains `title`.

### D5. The queue

`FieldKind` gains `title`; the `CHECK` of the queue is widened by the way the note took (`queueSchema.ts`), the waiting writes kept. The overlay does what the server does (D2), so that « Modifié par toi » and « Remettre » are right before the sync. One thing is left to the sync, as it already was for a title of Hippo: the title drawn from the text of a note never analysed (RG-26) is not computed again on the iPhone, so that « Remettre » shows the former one until the server answers. A kept news item with a title of one's own is not undone silently: `isUndoable` counts it as something of the user.

### D6. A layer over the fiche, not an editor inside it

Touching the title measures it, then a layer over the scroll view draws the same text at the same place, on a raised card, while a veil of the colour of the page fades what is around it. The title under it is hidden meanwhile. So the fiche is neither laid out nor drawn again while one writes, the veil is one opacity, and any passage of any template will be lifted by the same layer in the next change. The components take a text, its style and its actions, and know nothing of the title.

- `editing/PassageLayer`: puts the pieces below together, and holds the words until they are kept.
- `editing/LiftedPassage`: the card. It lifts (scale 1.02, but by two points on each side at most: one of the width of the page would touch the edges of the screen; and a shadow) in the time of `enter`, and slides only if it would be under the bar at the top or the keyboard.
- `editing/PassageActions`: one piece of glass, under the card or above it when there is no room, growing from the side of the card. For words of the user it holds what Hippo had written too (D7), and lies over the bottom of a card that leaves no room on either side.
- `editing/EditBar`: « Annuler » and « C'est bon », in the place of the reading bar, above the keyboard.
- `editing/useLift`: idle, lifted, writing. Leaving goes back to the place of the title, measured again.

The keyboard, the bar and the card move together, by `transform`, with the duration and the curve iOS gives for its keyboard.

Three things seen on the simulator:

- **The card goes back once the fiche shows the words kept**, or after half a second: what a longer title pushes moves under the veil, not in front of the eyes.
- **It starts two frames later** (`afterDrawn`): iOS holds the screen for a tenth of a second while a keyboard goes, and the start of a movement was lost in it.
- **The words typed outlive the item.** The layer keeps the last item it was given: a read of the copy that fails for a moment, or the item deleted from the other iPhone, does not take the field away. « C'est bon » then says that nothing was kept, and the words stay to be copied. The return key keeps the text iOS gives with it, whose last correction may not have been drawn yet.

### D7. What says that it is yours

A thin stroke of ink in the margin of the title and « Modifié par toi » under it; touched, it lifts the title, as touching the title itself does, with « Hippo avait écrit », his title and « Remettre » in the glass beside it. It first unfolded in the fiche: all that is under the title jumped by a hundred points. « Hippo », not « l'IA »: before the analysis the title comes from the page. The stroke is drawn from top to bottom once, when « C'est bon » is pressed, and is simply there afterwards.

### D8. The mascot

`MascotPeek` comes up behind « C'est bon » while one writes and jumps for joy with its bubbles once it is kept, as at the end of a fiche. The two are never there at once. A title too long to leave room for its eyes over the bar has none.

### D9. Without motion, with VoiceOver, at the largest sizes

- Reduced motion: the card is at its place at once, the veil fades, neither mascot nor drawn stroke.
- VoiceOver: « Modifier le titre » is an action of the title, and opens the field directly; the layer is modal; the field has a label; the end is announced.
- Accessibility text sizes: the card is at most the room between the bar and the keyboard, and its field scrolls; « Annuler » and « C'est bon » are their icons alone, their words left to VoiceOver: side by side, they were cut in two and took the room of the text.
- With unsaved words, going back asks « Abandonner tes changements ? », as the sheets do, one question at a time.

## Risks

- **A read that forgets `hippoTitle`** would let a word of the user leave. Mitigation: the canary of D3 on every path, and `code-reviewer` asked to look for others.
- **Selecting by a long press and touching the same text**: to be seen on the simulator.
- **The place measured is wrong after a rotation or a change of text size**: the layer closes on both, and with words not kept it takes its new place and asks first.
