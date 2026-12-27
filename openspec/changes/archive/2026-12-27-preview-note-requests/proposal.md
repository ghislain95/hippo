# Proposal

## Why

The change `link-preview` lets the AI read the picture that the iPhone makes of a post of Reddit. A request written in the capture note of such a post (« cherche… », « compare… ») is still refused, for a link without any text of its source asks nothing (RG-27, RG-158). The same request on a photo is followed, though a photo is a picture too.

Decided by Ghislain on 26 December 2026: « Faire comme pour une photo ».

## What Changes

- The requests of the capture note of a post of Reddit whose shared preview the item holds are answered, as those of an image are.
- A number that the AI read in the preview may leave in the question, as one read in an image may.
- Without its preview, a post of Reddit still says that its requests were not sent.

Nothing else changes: the note alone asks, never a text in the preview; what may leave for the web, the private items (RG-12), the month's cap and the budget (RG-81) are as they are. The prompt, the schemas, the contract and the app do not change.

## Capabilities

### Modified Capabilities
- `note-requests`: a post of Reddit with its shared preview is asked about as an image is.

## Impact

- `docs/metier.md`: RG-158 completed. No new decision record: ADR-0058 and ADR-0061 hold.
- `backend/internal/analysis`: the check after an analysis, and the one just before a requested search leaves. `backend/internal/promptev`: the same rule for the eval set.
- **AI cost**: a requested search or comparison, at its usual price, only when the note asks for it and within the month's budget.
- **User QA**: no. Ghislain sees it in daily use.
