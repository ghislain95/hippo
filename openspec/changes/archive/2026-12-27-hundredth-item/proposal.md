# Proposal

Backlog: E10-17 (epic « Refonte visuelle »), step « un grand moment tous les cent éléments ».

Rules: RG-153 (validated by Ghislain on 25 December 2026, not reworded), RG-71, RG-148, RG-11, RG-12, RG-90, RG-98. No rule is added nor changed · ADRs: ADR-0017, ADR-0018, ADR-0032, ADR-0033, ADR-0035, ADR-0051, ADR-0057. No new ADR expected.

## Why

Hippo files hundreds of things and never says it. On 25 December 2026, Ghislain chose, on the mock-up « Hippo vivant », that every hundredth item filed has its great moment: ink floods the screen for a few seconds and says so. No count to keep up, no reminder.

## What Changes

- **At the end of a review that completes with a new hundred reached, ink floods the screen** from its middle, says « Cent. » (« Deux cents. », and so on) and one sentence, while the mascot dives across. A few seconds later, or at a touch, the review closes as it does today.
- **The server decides, and remembers.** Only it knows what both iPhones did: it counts the live items that have a category when a review is completed, answers the hundred to celebrate, if any, and records it in the same write as the review date. A hundred is answered to one completion only, whatever the iPhone.
- **A hundred whose answer was not shown is answered again.** The app names its completion and keeps that name until it has shown the hundred answered, or was told there is none; the server gives the same hundred to the same name. So neither an answer lost on the way nor a review left before its answer loses the moment, as long as the app runs. Quit before the next completion, it does: the one loss accepted, rather than one more thing kept on the iPhone (design D3).
- **The hundreds reached before the update are recorded as celebrated by the migration**, so that the first review after it is silent.
- **An app that does not name its completion** (not updated yet) completes its review as today: no hundred is answered nor recorded, it waits for the next completion that can show it. **A server not updated yet** answers no hundred, and the review of a newer app still completes.

**What stays alive**: the night, its stars and its mascot at the end of the review; the moment comes over them, after « Terminer la revue ».

## Capabilities

### New Capabilities

- `hundredth-item`: which hundred a completed review celebrates, how a completion is named, who remembers it, and what the iPhone shows.

### Modified Capabilities

- `review`: a completion whose name is outside the contract is refused, as one whose body is.
- `review-screen`: the review closes after the moment, when there is one.
- `ink-drawings`: the mascot has one more place, for the time it crosses the ink.

## Non-goals

- The number of items shown elsewhere, a history of the hundreds, a notification, a setting to turn it off: RG-153 wants neither count nor reminder.
- A celebration out of the end of a review, or for anything else than filed items.
- The sea that rises from Aujourd'hui to the review: `rising-sea`, next.
- Sharing the moment, a sound.

## Impact

- **AI cost, prompt, fiche schemas**: none.
- **Private items**: counted (RG-11, RG-153). The count is made by SQLite on the NAS and only a hundred goes to the iPhone: nothing goes to the AI (RG-12), and a test holds it.
- **Persisted data**: what was celebrated, per user, in `settings`. Migration `00039` seeds it from the items already filed; no item is rewritten and nothing is synced again.
- **API contract**: `completeReview` takes an optional header, `Completion-Id`, and answers one more member, `hundred`. A header and not a member of the body: a server not updated yet refuses a member it does not know, and the review could no longer be completed. Both ways compatible: an older app and an older server go on working.
- **Backups (RG-98)**: a restored backup brings back what was celebrated at that date, with the items and the review date of that date: a hundred celebrated since is celebrated again once it is reached again.
- **Dependencies**: none.
- **User QA: yes**, by daily use, after the mother session has looked at it on the simulator.

## Open questions

None for Ghislain. Settled in `design.md`: how a completion is named without an older server refusing it (D2, D3), where the moment is drawn over the native bar (D6), what differs from the mock-up (D11), and what the text says past a thousand (D9).
