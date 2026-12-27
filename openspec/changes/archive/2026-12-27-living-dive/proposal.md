# Proposal

Backlog: E10-17 (epic « Refonte visuelle »), the step « Plonger » of « more alive », the last one of its line but the hundredth item.

Rules: RG-11, RG-122, RG-148, RG-152, none of which changes · ADRs: ADR-0051, ADR-0056, ADR-0057. No new rule, no new ADR: two points where ADR-0057 is read rather than quoted are under « Decided ».

## Why

On 25 December 2026 Ghislain agreed to an interactive mock-up of a livelier app. Its screen « Plonger » is the only one not done yet. Today the water darkens with the months, and that is all that lives in it: no light, nothing that floats, a mascot as stiff as a stamp on its line, and a button to go back up that is only found at the very bottom.

## What Changes

- **Light in the first metres**: five rays come from the surface, leave slower than the page, and fade as one goes down.
- **Dust at three depths**: grains float in the water, carried by the scroll, the nearer the faster.
- **A halo around the mascot**, unseen at the surface, stronger as the water gets darker, still there around the one that sleeps.
- **The mascot undulates** on its line, by the way it makes, and by itself for a minute at most. No new drawing: its strips are cut from the one it has. It leaves **a wake** of small bubbles where it has just passed.
- **« Remonter »** floats at the bottom, as on the mock-up, as soon as the surface is out of sight. From far, the water clears, the dust streams down and the rays come back. The tabs leave « Plonger », as on the mock-up, since one bar only stands at the bottom (ADR-0057).
- The water is a little darker at the surface than today, so that the rays are the green one knows, and what is written stays readable on them.

**What stays alive, unchanged**: the stops, their three items drawn for the day, the cards and their drop of ink, the ink line, the light that falls with the months, the mascot that turns, leaves when the screen is thrown and falls asleep at the bottom, the short movement to a far period. Their tests are kept.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `dive`: the light, the dust, the halo, the body and the wake of the mascot, « Remonter », what a large text and reduced motion keep of them.
- `floating-bars`: the tabs leave « Plonger » too; the glass over dark water is dark in both themes.
- `ink-drawings`: the mascot undulates on the line of « Plonger ».
- `app-motion`: what only floats behind a page may be carried by the way the scroll makes, and is never shaken by a jump.

## Non-goals

- **« Remonter » that closes « Plonger »**, as on the mock-up, where it is a layer over the library. In the app it is a screen with its back button; the surface is its top, as « La surface » of its menu says.
- **Scrolling through every month on the way up**, as on the mock-up: a list of years would show empty stops on the way (`dive`, « A period is one choice away »).
- The sleeping mascot that wakes under the finger (the wake of the one that dives was asked for in its place), the cards that darken away from the halo, the mascot that leans with the slope: on the mock-up, not in this step. In the backlog.
- Sound, haptics.

## Impact

- **App only**: `app/src/features/library/dive/`, `app/src/ui/motion/`, `app/src/ui/art/`, `app/src/ui/glass/`, `app/src/features/navigation/`.
- AI cost: none. Private items: none, nothing here reads an item. Persisted data: none, no migration. API contract: none. Prompt and fiche schemas: none. No new dependency. No new image.
- **User QA: yes.** Nothing blocks the merge but the look of the mother session at the simulator, both themes, reduced motion, largest text.

## Decided

- By Ghislain, 25 December 2026: the mock-up, « y aller à fond » on motion, nothing that lives leaves.
- On the way, to confirm by use: the tabs leave « Plonger »; « Remonter » is not there on the first screen, where there is nowhere to go back up to; it replaces the button of the bottom, but at the accessibility text sizes; the surface is a little darker.
- How ADR-0057 is read here, both shown by the mock-up that Ghislain agreed to. « Plonger » is navigated and read at once: it is counted among the screens where one reads, which « ask for the place of the tabs by one hook ». And « Remonter » has no fade under it: a fade goes to the colour of the page, and the water has none that holds from one depth to the next. Neither is hard to undo, so neither is an ADR of its own.

## Open questions

None that needs a rule.
