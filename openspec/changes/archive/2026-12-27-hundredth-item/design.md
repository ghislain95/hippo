# Design

## Context

- `POST /api/review/done` records the review date in one write transaction (`store.UpdateLastReview`, `settings.go:41`), and returns early, writing nothing, when the date is the one stored (`:57`). `settings` holds one text per user and key, is not synced (ADR-0035), and is written by its owners only.
- The app sends the completion, offers it again without an answer, then closes the review at once (`useCompleteReview.ts`, `useCloseSheet`).
- Mock-up accepted on 25 December 2026: « Le centième élément », in `maquette-vivante/app.js` (`great`, `.flood`, `.great`). Its numbers are quoted below as « mock-up ».

**Touched.** Contract: `completeReview` (one header), `ReviewDone` (one member). Backend: `internal/store` (`settings.go`, migration `00039`), `internal/review`, `internal/httpapi` (`review.go`, and the interface `Reviews` of `server.go`). App: `src/features/review/` (`useCompleteReview`, `ReviewScreen`, `ReviewDeck`, `end/Night`, new `hundred/`), `src/ui/motion/` (`movements`, new `InkFlood`, `Words`), `src/ui/art/` (new `Crossing`, `useAmbient`), `src/ui/` (new `useAppActive`), `src/ui/theme/tokens.json` (one title size). **No** prompt, fiche schema, eval run, new dependency nor image.

`user_id`: every statement added filters by it, and the seed groups by it (RG-90). Private items are counted by SQLite, and only a number leaves the store: `internal/review` knows neither HTTP nor the AI (depguard `review-knows-no-http`), no AI call is on this path (RG-12, RG-81), and a test holds it.

Conventions followed: conventions-backend, « Stockage SQLite », « Migrations », « Logs »; conventions-app, « Interface » (Mouvement, Dessins, Titres, L'heure et la batterie); testing, « Mouvement ».

Versions: oapi-codegen 2.9.0 and runtime 1.10.0, openapi-fetch 0.17.0, React Native 0.88.2, Reanimated 4.7.1, react-native-screens 4.31.0. Library paths are under `app/node_modules/`, or the Go module cache.

## Goals / Non-Goals

**Goals:** each hundred seen once, on the iPhone that completed the review; a review that can always be completed.

**Non-Goals:** those of the proposal.

## Decisions

### D1 — The server remembers the last hundred celebrated, in `settings`

One row more per user, `celebrated_hundred`: `300`, or `300 01JB…`, the hundred, then the name of the completion it was answered to (D2). No row is zero, a new user. One row and not two: both change together, in one statement.

The rule is pure, in `internal/review`, beside `NextReviewDate`:

```go
// store
type Celebration struct {
	Hundred    int    // 0 before any
	Completion string // the name it was answered to, "" for none
}

// review: what is remembered after a completion named so, with that many filed items.
// last is nil when it cannot be read.
func nextCelebration(last *store.Celebration, filed int, completion string) store.Celebration
```

1. The hundred reached is `filed / 100 * 100`.
2. `last` is nil: the hundred reached, answered to nobody.
3. Greater than the last one: it, under this name.
4. Else: the last one, unchanged.

**What is answered follows**: the hundred, when what is remembered bears the name of this completion; else null. So there is no second rule for a completion sent again.

`UpdateLastReview` takes one more function, `celebrate`, nil for a completion without a name: nothing is then counted, read nor written. It answers the date and the `Celebration`. Its early return goes: each of the two values is written when it changes, and the transaction commits when one does. « Rien de neuf », then « Terminer », with items filed by hand since, celebrates.

A value that cannot be read (edited by hand) is no error: `last` is nil, and the row is repaired in silence. An error of SQLite fails the whole completion, as today: the date and the hundred are one write, and the app offers to send it again.

**Cost.** `EXPLAIN QUERY PLAN`: `SEARCH items USING INDEX items_user_category (user_id=? AND category_id>?)`. On 5,000 made-up items of 28 KB, 6 ms on the Mac, once per review: no index is added. `deleted_at` is not in that index, so the row of each filed item is read: on the NAS, not measured, a cold cache makes it longer. Should it ever be felt, a partial index on `(user_id) WHERE category_id IS NOT NULL AND deleted_at IS NULL` is enough. A deletion already empties `category_id` (`delete.go:76`); `deleted_at IS NULL` is written all the same, because the rule says it. The count is inside the write transaction, which other writers wait for (`busy_timeout`, 5 s).

*Rejected*: the iPhone counts in its copy (two iPhones, a copy behind, and nothing to say what was celebrated); a table of the hundreds (a history, which RG-153 does not want).

### D2 — A completion is named by a header, `Completion-Id`

A ULID, as every identifier an app draws (ADR-0035), optional.

**Why a header.** A server not updated yet refuses an unknown member of the body (`strictBodies`, `body.go:31`; « An undeclared member is refused »): the review of a newer app could not be completed. It does not see a header: the generated wrapper reads none for this operation (`api.gen.go:4783`), and by hand the server reads `Authorization` and `Content-Type` only (`middleware.go:24`, `body.go:329`, `:487`).

**Generated.** An optional header becomes a pointer in `CompleteReviewParams`; sent twice, it is refused by the wrapper (`server-middleware.tmpl:108-140`), which goes through our `ErrorHandlerFunc`, `400 about:blank`. The pattern of `Ulid` is not checked by the generated code, and an empty value is bound as is (`bindparam.go:112-139`): the handler calls `isULID`, already there for the shopping list. A malformed name is `400`, as the rest of the contract; only a bug of the app could send one. openapi-fetch sends `params.header` (`src/index.js:91`, `:104`).

*Rejected*:
- **`Idempotency-Key`**: the draft of the IETF says that a key must not be reused with another payload, and wants `422` then (`draft-ietf-httpapi-idempotency-key-header-07`). D3 reuses the name with the next review. The header would promise what we do not do.
- **`reviewed_until` as the name**: two iPhones that read the same review send the same one, and both would celebrate; « Rien de neuf » sends it again every day.
- **The app tells that the hundred was shown**, by a second call: that call can be lost too, and the hundred would be celebrated twice, which RG-153 forbids.

### D3 — The app keeps the name until nothing is left to show for it

The name is not that of an opening of the review: it is drawn at the first completion, and dropped when the answer has no hundred, or as the moment starts. Until then every completion bears it, that of the next review too. In memory (`hundred/completionName.ts`), by `ulid` of the write queue; its random part comes from `Math.random`, enough to tell two iPhones apart: nothing is protected by it.

| Case | What happens |
| --- | --- |
| Two iPhones at once | Writers are serialised (`_txlock=immediate`, `store.go:104`): the first is answered, the second reads it under another name, null |
| Lost answer, then « Réessayer », or « Annuler » and « Terminer » | Same name, same hundred |
| Lost answer, or answer that comes once the review is left | Nothing shown over another screen; the next completion has the same name, and the hundred |
| The same, and the app quit since | **Lost**: another name, null. See below |
| Celebrated elsewhere since, a greater one | The greater one replaced it: null here |
| 100, down to 95, up to 101 | Not greater: null |
| 0 to 250 | 200 |
| 100 never shown, and 200 reached since | 200, rule 3 comes first |
| No name (older app) | As today; the hundred waits |
| No `hundred` in the answer (older server) | Read as null |
| `reviewed_until` null | Nothing is sent, as today: no item was ever analysed. The hundred waits |
| Backup restored | The date, the items and the hundred of that day (RG-98); one celebrated since comes again once reached again, as the review date goes back |

**The loss accepted.** It takes the very answer that holds a hundred to be lost, the user to give up, and iOS to end the app before the next review. Keeping the name on disk would close it: a migration of the copy, with its erasure and its older versions to test, or a key in `hippo-settings.db`, which goes into the backups of the iPhone and is not tied to a server. Not worth it; it can be added without the server.

### D4 — The migration `00039_celebrated_hundred.sql`

New file, no table:

```sql
INSERT INTO settings (user_id, key, value)
SELECT user_id, 'celebrated_hundred', CAST(COUNT(*) / 100 * 100 AS TEXT)
  FROM items WHERE category_id IS NOT NULL AND deleted_at IS NULL
 GROUP BY user_id HAVING COUNT(*) >= 100;
```

No item is rewritten, no sequence advances: nothing is synced again. A backup of before, restored, goes through it again with the items of that day.

### D5 — The answer

`ReviewDone.hundred`: `type: [integer, "null"]`, minimum 100, multiple of 100, **required** in the contract. The app reads a missing one as null (older server). Version of the contract: 0.30.0.

### D6 — The moment is a transparent `Modal` of React Native

In `ReviewScreen`, beside its content, as « Pas à pas » and an image do.

- **It covers everything**: `transparent` presents over the full screen (`RCTModalHostViewComponentView.mm`, `presentationConfiguration`), so over the native bar, and the gesture that goes back is under it. `animationType="none"`: the ink brings itself.
- **The alert of « Réessayer » does not prevent it**: React Native shows it in a window of its own (`RCTAlertController.mm:20-51`).
- **The clock is not its own.** iOS asks a presented screen for the colour of the clock only when it is `.fullScreen` (Apple, `modalPresentationCapturesStatusBarAppearance`, false by default, set nowhere in React Native). So `ModalStatusBar` would do nothing here: `ReviewScreen` mounts its `<ScreenStatusBar ground="dark" />` for the moment too, as for the night, once `floods` is over. From the list in the light theme, ivory from the start would be on a light ground until the ink is there, half a second later. With reduced motion the ink is whole from the start, and so is the ivory (`clockOnInk`).
- **VoiceOver**: `accessibilityViewIsModal` on its root, a net under what iOS does.

**Closing.** The moment is taken away, then, in an effect of the drawing without it, `useCloseSheet` closes the review: iOS is told in that order.

**The review is not seen again** (changed after the first look on the simulator, 27 December 2026). As first built, the ink faded off the review: it was there, over, for some 0.4 s, « Terminer la revue » lit again, then went back, and in the light theme the clock was ivory on ivory. So once the ink covers it (`covered`, from `there` until it is gone), the screen itself is ink: `HeldInk`, over all that it draws, and a native bar without a title, a way back nor « Terminer ». At `leaves`, the ink of the moment fades over the same ink: only what is written is seen to go. Then the `Modal` leaves, and a screen of ink goes back, in one movement.

- **Over the content, not instead of it**: a review under another screen when the moment ends is not closed, and is found as it was (`uncover`); and nothing heavy is taken down as the words enter. It takes the touches, and VoiceOver reads nothing under it.
- **The bar is emptied, not hidden**: to hide it as the review leaves, then show the one of Aujourd'hui, is a second movement of iOS. Transparent, for an iPhone without glass, whose bar is opaque.
- *Rejected*: the moment over the whole navigation, the review gone under it without a movement, the ink then fading off Aujourd'hui. The moment would live outside the screen that starts it, over any other one opened meanwhile, and the review would close before it is over.

`useCompleteReview` no longer closes: it answers `{ hundred }`, or null when nothing was completed; the screen forgets the cards at once, then shows the moment, or closes. What is answered is read by `hundred/hundredOf.ts`, pure: anything but a hundred is none, and the review closes as before. While the moment is there both « Terminer » are off, without « Envoi au serveur… »: nothing waits any more (`finished`, beside `pending`). If the screen is no longer the one shown (`useIsShown`), neither happens and the name is kept (D3).

*Rejected*:
- **`FullWindowOverlay`** of react-native-screens: over a screen that does not know it, VoiceOver and the clock would be ours to settle, without a precedent here nor a simulator to see it.
- **A route** (`transparentModal`): an address anyone can open, two screens to close, and `isFocused` false for the review.
- **A view in the screen**: under the native bar.

### D7 — When: a clock with three phases

`useMoment` holds the hundred and the phase, in the screen.

| Phase | Lasts | |
| --- | --- | --- |
| `floods` | 820 ms (`flood`) | The ink spreads. **No touch is taken**: this is the guard against a second tap on « Terminer la revue », as the night takes none while it moves. The whole surface has `pointerEvents` none until `there`, so that a finger laid meanwhile does not count either, even lifted after |
| `there` | 3,900 ms | The words enter, the mascot crosses. A touch goes to the next phase |
| `leaves` | 420 ms (`sheet`) | All fades together, from where it is, over the same ink (D6) |

- **Reduced motion**: the ink and all that is on it are there from the first drawing, in a `fade`; `floods` lasts `RISES_MS`, 520 ms, as on the night, and `leaves` 160 ms.
- **VoiceOver**: `there` at once, without a time: only a double tap or the gesture that goes back (`onAccessibilityEscape`) closes it. Followed while it is shown (`useScreenReader`).
- **A text taller than the screen has no time either** (`stay`, asked by `HundredMoment` from the height that iOS measures): one would still be scrolling it when it goes. By our count, not measured, « Deux mille trois cents. » is taller on the smallest iPhone from the largest standard size on.
- **By `setTimeout`, and only while the app is in front**: the effect depends on `useAppActive`, taken out of `useAmbient`. Back in front, the phase starts its time again: iOS lets the timers of a suspended app all fire as it wakes, and the moment would go unseen. An answer that comes in the background waits the same way.
- A screen opened under it (a notification touched) is found once it ends; the review, no longer shown, is not closed.

### D8 — The ink

`ui/motion/InkFlood`: a disc in the middle of the window, as wide as its diagonal and its own edge, which ends just beyond the corners, that grows from a point (`floodOf`: `transform` alone, 820 ms, the curve of `move`). `INK_GROUND` (#1C232B), the same in both themes.

- **Its edge.** Over the night, ink on ink: 1.0:1 on the horizon, 1.2 to 1.7 on the sea. The mock-up has the same, and one hardly sees it spread. So its front is a line of ivory at 60 %, 4 points once spread, as the crest of the waves (it grows with the disc: 1.7 points as that one reaches the sides of an iPhone 18 Pro, where 3 would leave 1.2, hardly seen): 3.6:1 at least on every colour of the night, 6:1 on the ink. Not 50 %, as first written here: iOS lays the edge of a layer on its own ground, the ink, and not on what is around, and it was 2.8:1 on the furthest sea.
- **Drawn by iOS**: with `overflow: 'hidden'`, React Native gives the edge to the layer; without, it would paint a picture of the disc, 33 MB (`RCTViewComponentView.mm:1112-1122`).
- **Unseen until the engine plays it**, as `InkSpread`: Reanimated sets the first image at the next drawing, and the screen would flash. Once `floods` is over, by the clock, a plain surface takes its place: the ink is there even if nothing played.

### D9 — What is written

`hundred/hundredWords.ts`, pure: `hundredWords(2300)` is « Deux mille trois cents ». Thousands and hundreds of one digit are enough up to 9,900; « cent » takes its s only when multiplied and last, « mille » never. From 10,000 on, figures, « 10 000 », with a no-break space: at ten items a day, in three years. The sentence begins with the same words; « choses » is always plural. Straight apostrophe, as every text of the app.

- **« Cent. »** by `ui/Title`, in a fourth size, `display`, 58 (mock-up: 58). At the accessibility sizes, `subheading`, as the sea of the library: conventions-app measured « Automobile », ten letters, at 364 points there at the largest size, and no word here has more than six.
- **The sentence** by `ThemedText`, `body`, ivory (`ON_PICTURE`), 14:1 on the ink.
- **Word after word** (`ui/motion/Words`): a row that wraps, a view a word, each by `entranceOf` with its own wait: 500 ms for the title, 800 for the sentence, 45 between two (mock-up). Not `Entrance`, whose cascade stops at five. The row is drawn twice in the same turn, unseen at first, as a `Title` that rises: Reanimated lays the first image of a movement over the next drawing, and the words would be seen for an image before they wait for their turn. If nothing plays, they are there. With reduced motion, one text.
- **Lines about as long** (« retenir. » was alone on the last one, seen on the simulator): once iOS has measured the words, `balancedWidth` finds the least width that makes no more lines, and the row leaves the rest as a padding, while the words still wait for their turn. At the standard sizes « retenir. » is then never alone, whatever the hundred; at the accessibility sizes, on three lines and more, it still can be (measured on the Mac with the fonts, not on iOS). With reduced motion, `lineBreakStrategyIOS="push-out"` asks iOS not to leave it alone, which it does on two lines only: from 2,200 on, at the largest standard size, it can be alone on a third.
- **One element for VoiceOver**: the whole surface is the `Pressable`, a button whose label is both texts, and whose hint is « Ferme la revue. »: with VoiceOver, nothing else ends the moment.
- **Never cut**: a `ScrollView`, and in it the `Pressable`, at least as high as the window. The text starts at 58 % of it, under the way of the mascot; at the accessibility sizes it is alone, in the middle.

### D10 — The mascot crosses, and what moves

`ui/art/Crossing`: the diving mascot, 190 points high (its images are sharp up to 200, `mascotCut.ts`), on a dark ground, behind the text.

- **The way** (`crossOf(width)`): straight, from under the left edge to over the right one, 310 points up, 2,700 ms. The three points of the mock-up are on one line, within 5 points: here its middle goes from 174 points beyond an edge to 174 beyond the other, through the middle of the window, at 36.4 % of its height, which is also its place when it is still.
- **The tilt**, in a view of its own: −26°, −14°, −30°. Apart, because Reanimated plays a curve at each step, and the way would stop halfway.
- **The bubbles**: six groups of three along the way, each set off as the tail of the mascot leaves its place (`whenOf('crossing', part + 0.12)`), 90 points up in 800 ms (a third movement, `bubble`, with `bubblesOf`), all gone before it is across. The mock-up lets out 52 bubbles, one view each. `Bubbles` is not reused: it belongs to the edge of a sea, with its rings.
- **Taken away by the clock** once across. Still, it is in the middle, without bubbles; none at the accessibility sizes.

**What it costs**: 18 views at most (way, tilt, ten strips, six groups), as many as Aujourd'hui, for 2.7 s, and ten words for the first 1.4 s. The night underneath rests from the end of `floods` (`covered`, through `ReviewDeck` and `Night`): before, one would see it stop.

### D11 — What differs from the mock-up

| Mock-up | Here | Why |
| --- | --- | --- |
| Ink without an edge | A line of ivory at its front | D8: over the night it is not seen |
| 1.5 s with reduced motion | 3.9 s, as with it | Ten words do not read in 1.5 s, and a touch closes it |
| Bubbles by 4, 13 times | Six groups of three | D10 |
| A button « Le centième élément » opens it | « Terminer la revue » | RG-153 |
| The ink fades off the last page, which stays | The screen is ink, and goes back | D6: the review is over |

The time is that of the mock-up: its 3.9 s start once the ink has spread (`great`, the timer is in `finished.then`), so 5.1 s in all, with the fade.

### D12 — No ADR

Nothing here is hard to undo: a row of `settings`, an optional header, a member an app may ignore. ADR-0017, 0018, 0032, 0035 and 0051 apply as they are.

## Vocabulary

To add to `docs/glossary.md`:

- **Centaine** (fêtée): `hundred`, `celebrated_hundred`, `Celebration`. A multiple of a hundred filed items; celebrated once a completed review was answered it.
- **Centième élément** (le moment): `HundredMoment`, folder `features/review/hundred/`. Not « Moment », the part of the day (`Moment`): in the code, `useMoment` stays in that folder.
- **Nom d'une fin de revue**: `Completion-Id`.

« Rangé » keeps its sense: an item that has a category.

## Risks / Trade-offs

- [Never seen on an iPhone: the `Modal` taken away and the review that goes back, one after the other] → two commits, in that order (D6); first point of the simulator pass. If the pop jumps, close from `onDismiss`, with the clock behind.
- [A hundred lost with its answer, and the app quit] → accepted, D3.
- [A disc of 960 points that grows] → one layer of one colour, no picture (D8); simulator.
- [`UpdateLastReview` changes its signature] → one caller, and eight in tests, which give nil.
- [`completedAs` of the tests wants `last_review_at` alone] → it reads both members; no other expectation changes.

## What to look at on the simulator

1. From the night, both themes: the ink is seen to spread, its edge fine and round, no flash at its start nor at its end.
2. From the list and from « Terminer » of the bar, light theme: the bar and its buttons are under the ink, the clock ivory.
3. The end, from a card in the light theme, then from the night, with then without reduced motion: the words fade, then a screen of ink goes back, in one movement. Neither the review nor « Terminer » is seen again; the clock is read all along.
4. A quick double tap on « Terminer la revue »; a touch as the words enter; a pull from the left edge.
5. The mascot over the text on the smallest iPhone; its bubbles behind it.
6. VoiceOver: read whole, closed by a double tap, then by the two-finger gesture. The focus on Aujourd'hui after is what to look at first: React Native gives it back to « Terminer la revue » as that screen goes.
7. Reduced motion; the largest standard text size, then the largest of all, with « Deux mille trois cents. ».
8. « Pas de réseau », « Réessayer », then the moment.
