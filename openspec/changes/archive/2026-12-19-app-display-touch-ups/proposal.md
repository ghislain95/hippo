# Proposal

Backlog: E5-10 (haptic part only); the Library large title set aside on 17 December 2026.

Rules: RG-95, RG-96, RG-123, RG-134 · ADRs: ADR-0012.

## Why

Three small display points Ghislain asked for, in one pass:

1. After a change of the filters on a scrolled list of the library, the list goes back to its top, but its large title stays folded. Set aside on 17 December 2026 « pour plus tard ».
2. On the screen of an event, the item at the right of the bar says the state (« Lue » / « Non lue ») and toggles it: a button that names a state reads as a status, not as an action. Ghislain chose on 19 December 2026 an envelope icon, as in Mail, with the menu's words for VoiceOver (« Marquer lue » / « Marquer non lue »).
3. A swipe of a line of the edition gives no feel of the point where a release does the action; Mail gives a light haptic tap there (E5-10).

## What Changes

- **Library**: `BackToTop` goes back to minus the tallest header height told at this text size, title unfolded, as `ui/ScrollToTop` already does for Aujourd'hui, then once more after iOS unfolds the title.
- **Screen of an event**: the bar item becomes an icon of the native bar (`ui/headerIcon`): `envelope.badge` « Marquer non lue » on a read event, `envelope.open` « Marquer lue » on an unread one, the same action, icon and words as the menu of its line; still without a message.
- **Swipe**: `useSwipe` gives a light haptic tap (`expo-haptics`, `ImpactFeedbackStyle.Light`) each time the finger crosses the third, either way. In `useSwipe`, so that every row that swipes through it (« À lire » next) gets it.
- **Dependency**: `expo-haptics` ~58.0.8, from the Expo SDK, accepted by Ghislain on 19 December 2026 (workflow stop case 3); with it, the patch releases `make doctor-app-versions` asks (`expo`, `expo-router`, `jest-expo`).
- **Backlog**: the line « Garder l'édition de la veille affichée… », done by `edition-redesign`, leaves « Après la V1 ».

## Capabilities

### New Capabilities
- none

### Modified Capabilities
- `library`: the top a change of what is listed goes back to has its large title unfolded.
- `story-screen`: the envelope replaces « Lue » / « Non lue » in the bar.
- `edition-gestures`: crossing the third gives a haptic tap.

## Non-goals

- The other haptics of E5-10 (actions of the fiche, captures), and the transition from the card to the fiche.
- Changing which action a swipe or the menu does.

## Impact

- **AI cost, private items, data, API, server**: none.
- **App**: a new native module: the app must be built and installed again.
- **User QA: no** (Ghislain checks by daily use).
