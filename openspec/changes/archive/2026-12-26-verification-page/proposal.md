# Proposal

## Why

Some sites answer a client they take for a robot with a verification page, on a success status. Hippo reads it as the page asked:

- **A verification page with a text of its own becomes the article.** The page of Anubis explains itself in several sentences and is sent with the status 200 by default. Rebuilt from its public source and given to the real reader on 26 December 2026, it came out as `full`, titled `Making sure you're not a bot!`, with 485 bytes of its explanation as content. The night would write a fiche about it, and the item would never say that its page was not read (RG-23).
- **A verification page without text gives its name to the item.** Reddit answers a post with a page that holds no text at all. The item falls back, as it should, but takes the title `Reddit`, which goes to the AI as the original title of the post.

RG-26 gives a link the title of its page, and RG-21 keeps the main content of its page: a verification page is neither. The specification says nothing of it, so the fix is a change, not a hotfix (`docs/dev/workflow.md`, « Hotfix »).

No real capture of the first kind has been seen: by default Anubis checks the clients that present themselves as browsers, which Hippo does not. A site can check every client.

## What Changes

- A page that bears the marks of the verification of Anubis or of Reddit falls back (RG-23): no text of it is kept, and its `<title>` is not the title of the item.
- What such a page passes on from the page asked, `og:title`, `og:description` and the image, is kept as in any fallback.
- The log line of the extraction gives the reason `verification`.

## Capabilities

### Modified Capabilities
- `item-extraction`: the requirement « A failed extraction falls back » covers the verification page.

## Impact

- **Story**: none; correction of the change `extract-web-page`. **Rules**: RG-21, RG-23 and RG-26, unchanged. **ADR**: none.
- **AI cost**: none added. The item still goes to the analysis, as RG-23 says, with less text.
- **Private items**: no new path to the AI.
- **Persisted data**: none, no migration. An item already extracted keeps what it has.
- **API contract**: unchanged. **Prompt or fiche schemas**: none.
- **Code**: `backend/internal/extraction/`. The morning edition reads the pages of its articles through the same reader: a verification page no longer counts as the text of an article.

User QA: no.

## Non-goals

- Passing a verification: Hippo never solves nor works around one, and keeps its own name.
- Reading the posts of Reddit, which awaits a decision (change `reddit-posts`).
- The verification pages of other tools: one with a long enough text is still read as an article. A mark is added when such a page is seen.
