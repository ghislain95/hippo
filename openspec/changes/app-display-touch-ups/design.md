# Design

## Context

Three display touch-ups of the app, no server, contract, copy or queue change. The library lists and Aujourd'hui use the native header of `react-native-screens` with a large title and insets adjusted by iOS (`contentInsetAdjustmentBehavior="automatic"`); the swipe of a line of the edition is `features/edition/useSwipe.ts` (edition-redesign D8), React Native alone.

## D1. The library goes back to its top with its title unfolded

`library/BackToTop` brings a list back to its top when what it lists changes. It sent `-useHeaderHeight()`, the height of the header **now**: on a list scrolled far enough, the title is folded, the header is short, and iOS stops at minus the folded height, the title left in the bar. Aujourd'hui had the same flaw, solved in `news-today` (16-17 December 2026) by `ui/ScrollToTop`: the top is minus the **tallest** height told at this text size, then, after a jump, once more when iOS has unfolded the title and pushed the content down by as much.

`BackToTop` takes the same rule. The tallest height moves to one hook, `ui/useUnfoldedHeader`, read by both, so that the two never drift. `BackToTop` keeps what is its own: a `FlatList` (`scrollToOffset` with `scrollToOverflowEnabled`), nothing sent to a list already at its top, the trigger by what is listed.

One exception, raised by the review: while a search is typed, iOS moves the search into the bar and drops the large title, so the bar is shorter for another reason than a fold, and the tallest height would open a void above the results. `ItemList` tells `BackToTop` that a search is typed (`searching`, the text not empty), and the top is then the height of now, as before this change. Whether the list is already at its top is told by the height of now, as before this change; the unfolded height is only where a list scrolled down goes. When the text of a search is erased while its field stays open, the bar is still short: `searching` follows the text of the list shown, which keeps the former text until the copy answers, so that change also goes under the short bar, without a void (second review; the test erases the text of a scrolled search). Seen on the simulator after the fix: the results of a typed search sit right under the bar, without a void; the test « A search goes back to the top of the bar iOS shows while it is typed » holds the rule.

Seen before and after on the simulator: see « Simulator check » below.

## D2. The envelope in the bar of an event

The item becomes an icon of the native bar through `ui/headerIcon`, the kind of item of « Capturer » and « Filtrer », built from the read or unread action of `storyActions`: its icon (`envelope.badge` to make unread, `envelope.open` to make read) and its title (« Marquer non lue », « Marquer lue »), named with the event for VoiceOver (`controlLabel`). The words, icons and order can then never differ from the menu of the line. The hints « Marque l'événement lu. » / « non lu. » go: the label says the action. Still without a message (`run(…, { quiet: true })`): the icon changes.

## D3. A haptic tap at the third

`useSwipe.follow` knows, at each move, whether a release would do the action (`|dx| ≥ width / 3`, the very test of the release). When that changes, it calls `ui/haptics.tick()`: `expo-haptics` `impactAsync(ImpactFeedbackStyle.Light)`, a failure ignored. Both ways, as Mail: the tap marks a change of what the release would do. Reset at the release and the interruption, so a swipe never starts « beyond ». A side that does nothing does not move, so it never ticks.

In `useSwipe`, not `SwipeRow`: the rows of « À lire » (change `reading-gestures`, in progress) reuse the hook and get the tap.

`expo-haptics` is the Expo SDK's module (`~58.0.8`, `npx expo install`); `jest-expo` mocks its native module, and the tests spy on `impactAsync`. Accepted by Ghislain on 19 December 2026. As the workflow asks of a pull request that changes the app's dependencies (« Dépendances »), `make doctor-app-versions` ran and asked three patch releases of the SDK, taken by `npx expo install --fix`: `expo` 58.1.4, `expo-router` 58.1.1, `jest-expo` 58.0.17.

## Risks

- [The tap cannot be felt on the simulator] → the tests prove when it is asked; Ghislain feels it on the iPhone.
- [A new native module] → the app must be built and installed again; nothing else in the build changes.

## Simulator check (2026-12-19, iPhone 18 Pro, local backend with fictional notes and one fictional edition)

- **Before the fix**: « Tous les éléments » scrolled until its title folded, then « Épinglés » chosen in « Filtrer »: the list came back to its first row, the title « Tous les éléments » left small in the bar, the search hidden.
- **After the fix**, same gestures: the list comes back with the large title and the search unfolded, no void above « À jour ».
- **The envelope**: on the screen of an event just opened, the envelope with its dot, read by VoiceOver « Marquer non lue, <titre> »; touched, the open envelope, « Marquer lue, <titre> », and no message.
- **The swipe**: a line swiped to the right is read, « Lue. » with « Annuler ». The haptic tap cannot be felt on the simulator: the tests prove when it is asked.
- **A search, after the review's fix**: « fictive », then « fictive 1 » typed in « Tous les éléments »: the search in the bar, no large title, the results right under it; closed, the large title and the search unfolded again.
