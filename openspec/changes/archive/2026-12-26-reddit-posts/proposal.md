# Proposal

## Why

Ghislain shared a post of Reddit on 26 December 2026 and got nothing from it. Reddit answers Hippo with a page that checks for robots, and its `robots.txt` refuses every robot. The change `verification-page` made the item honest; it still says nothing of the post.

Ghislain's words, 26 December 2026, relayed by the session that coordinates: take as much as can be had without danger, the title at least, and not all of the content if that is too risky.

The address already says a lot, without reading any page. `/r/<community>/comments/<id>/<short title>/` holds the community and the title in lower case, without accents nor punctuation, sometimes cut. The short address the app of Reddit makes, `/r/<community>/s/<code>`, holds the community, and redirects to the long one.

## What Changes

- **A post of Reddit is never opened.** From a long address, the community and the title are read in the address, and nothing is asked. From a short one, a single request is made to `www.reddit.com`, which stops at its first answer; the target of the redirect is read, never loaded, and no body is ever read. If that fails, or if the target is not a post, the community of the short address remains.
- **A link that leads to a post stops before it**: a shortener is asked as any link, never the post. `redd.it/<id>` is treated as a short address.
- **The item is named at once.** Its provisional title is the title of its address (« Tuning sqlite on a small nas »), else « Publication dans r/<community> », in place of `www.reddit.com`. Its site is « Reddit · r/<community> ». It falls back (RG-23), without content.
- **The AI is not misled.** What the captured address gave is never sent as an original title.
- **The fiche says what it was written from**, the address of the post and not « the preview of the page », and advises to share a screenshot, which gives a real fiche.

## Capabilities

### Modified Capabilities
- `item-capture`: the provisional title of a post of Reddit.
- `item-extraction`: a post of Reddit is read from its address.
- `item-covers`: its page is never asked for a cover.
- `item-analysis`: the title Hippo wrote is not an original title.
- `item-fiche`: the origin and the advice of the fiche of a post of Reddit.
- `news-keeping`: the title of a kept page that no edition holds.

## Impact

- **Story**: E7-07, first half. **Rules**: RG-154, new; RG-112, RG-26 and RG-92 completed. Ghislain agreed on 26 December 2026 that a post of Reddit is never opened. RG-12, RG-23, RG-27, RG-37, RG-125, RG-145 and RG-147 unchanged. **ADR**: none.
- **AI cost**: none added. **Private items**: no new path to the AI.
- **Network**: less than today: nothing for a long address, one request for a short one, under the name of Hippo.
- **Persisted data**: none, no migration. An item already captured keeps what it has (RG-63).
- **API contract**: no change of form; it says what the provisional title and the site name of such a post hold. **Prompt or fiche schemas**: unchanged.
- **Code**: `api/openapi.yaml`, `backend/internal/capture/`, `backend/internal/extraction/`, `backend/internal/analysis/message.go`, `app/src/features/fiche/`.

User QA: by daily use; the words of the fiche are seen in the grouped pass on the simulator.

## Traps already seen in the code

- `fetch.go` follows redirects and reads the page of a 200: stopping at the first answer and giving back its target is a new mode. The first address goes through the checks of RG-27; the target is never called.
- A short address whose request fails for want of network leaves its cover to look for again, and the night would then open the page: these posts must be left out of it.
- A kept news item (RG-125) keeps its own checks first: a site that refuses the AI is never sent to it, Reddit or not.
- The advice shows only when the AI judged the content poor: never before the analysis, nor for a private item.

## Non-goals

- Reading the text, the images or the comments of a post, by its page, its embed page, its API or a feed.
- The preview made by the iPhone, which also gives a title: change `link-preview`.
- Carrying in the capture the title the share sheet may give. What the app of Reddit gives has not been seen, a server older than the app would refuse the capture, and the preview should give the same title.
- Recognising the same post shared twice: a short address changes at each share (RG-05).
- The other addresses of Reddit: a community, a profile, a search. They are read as any page. The address of a comment names its post.
- Attaching a screenshot to the item already there: it makes a second item, as today.
