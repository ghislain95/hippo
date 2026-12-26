# Design

## Context

A link is named by its host at capture (`capture.ProvisionalTitle`), then `Worker.extract` loads its page and writes its mode, title, site and content. YouTube and Instagram already have their own way there, chosen from the address. `originalTitle` (`analysis/message.go`) sends a title to the AI only when it is no longer the provisional one. The night looks again for the covers that are missing (`lookAgain`), which loads the page.

Touched: `internal/capture`, `internal/extraction`, `internal/analysis/message.go`, and the fiche of the app. No operation of `api/openapi.yaml`, no migration, no prompt nor schema, no new query, no new path to the AI.

## Decisions

### D1. One judge of the address, in `internal/capture`

`RedditPostOf(host, path)` returns the community, the short title, and the code of a short address, beside `InstagramPostOf`. It takes `reddit.com` and its subdomains, `/r/<community>/comments/<id>[/<short title>[/…]]` and `/r/<community>/s/<code>`. The address of a comment names its post; the form `/comments/<id>/comment/<comment>` has no short title. Anything else (a community, a profile, a search, the posts of a profile) is a page as any other.

The short title comes from an address anyone can write: control characters and invalid bytes go, underscores and spaces become one space, the first letter takes a capital, and it is cut at 200 characters. A name without any letter or digit is none.

The app needs the same judge for the words of the fiche. Both read the same cases, `testdata/reddit.json`, as for Instagram.

### D2. The item is named at capture

`ProvisionalTitle` gives the name of the post in place of the host. The extraction of a long address then changes nothing of the title, and an item that falls back for any other reason keeps a name that says something. The title of the edition still wins for a kept news item.

The name is not the exact title: it has no accents nor punctuation and may be cut. The fiche says it was written « d'après l'adresse », and the analysis replaces the title as for any item.

### D3. A long address asks nothing; a short one asks for its redirect only

In `extract`, once the attempt has started and after the checks of a kept news item:

- long address: `fallback`, reason `reddit_post`, no request. It does not count as a site that answered, and `downloadHost` gives none, so it neither probes nor hides an outage;
- short address: `fetch` in a new mode, `modeRedirect`. `CheckRedirect` returns `http.ErrUseLastResponse`, so the client gives back the first answer; `fetch` returns before any read of the body, whatever the status, with the target in `response.Location`. The address asked is rebuilt from the community and the code: `share_id` and the rest never leave. The dialer checks the address as for any page (RG-27); the target is never dialled.

The target counts only when it is a long address of the same community. Otherwise the reason is `no_redirect`, with the HTTP status. A failure of the site, a timeout or an outage follow the paths of any link.

Rejected: following the redirects, which loads the page; a `HEAD` request, which a site may answer otherwise than a `GET`.

### D4. No look for a cover

`lookAgain` settles a post without cover before any request. It is the one place that covers the links kept before the covers, and a short address that fell back on an outage, which leaves its cover to look for again.

### D5. What the AI gets

`url` and `site` already hold the community and the short title of a long address: a `titre_original` made of the same words would pass for the exact title. So a title that is still what the captured address gave is not sent, nor the host name that items captured before this change may hold. The short title of a redirect is new to the AI, and is sent.

`capture` tells it in one place (`IsProvisionalTitle`), which `originalTitle` asks.

### D6. The fiche

`originOf` says « l'adresse de la publication Reddit » for a post in `fallback`. An item read whole before this change keeps « la page ». The notice « Contenu partiel » keeps its two lines and gains the advice to share a screenshot. Neither needs a new field.

## Risks / Trade-offs

- Reddit may change its addresses: a post is then a page as any other, and gets a page of verification, as before this change.
- A short title can mislead on a version or a price, for want of punctuation (`sqlite_345` for « SQLite 3.45 »). The fiche of a post is partial and says where it comes from; the exact title is for `link-preview`.
- The form of a comment's address and the length of a community's name come from general knowledge, not from a document of Reddit, which could not be read.
