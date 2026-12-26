# Design

## Context

`readPage` (`backend/internal/extraction/page.go`) reads the metadata of a page with `readMeta`, then its main content with Readability. A text of 200 characters or more makes the item `full`; under that, `pageMeta.fallback` keeps `og:title`, else `<title>`, and `og:description`. Nothing tells a verification page from the page asked.

`readPage` serves a captured link, an article kept from an edition, the search of a cover at night, and the text of an article for the morning edition (`SiteReader.Text`).

Touched: `page.go` and `child.go` of that package. No operation of `api/openapi.yaml`, no migration, no prompt nor schema. No query, no new path to the AI, no budget.

## Decisions

### D1. A verification page is known by one element, never by its words

`readMeta`, which already walks the whole page, looks for one of two elements:

| Tool | Mark | Seen in |
| --- | --- | --- |
| Anubis | `<script id="anubis_version">` | its page template, tags `v1.16.0` and `v1.20.0` and the main branch, for the check and for the refusal |
| Reddit | `<input name="jsc_token">` | the answer to a post, 26 December 2026; absent from its public embed pages |

An article that quotes these marks holds them as text, not as elements: it stays an article.

Rejected: the field `js_challenge`, which the page of Reddit also holds, but which ordinary forms use against robots (`oott123/askme`, found by the review): a real page would have lost its content. Looking for sentences such as « not a bot », which depend on the language of the page and would lose an article about the subject; a lower bound on the length of a text, which would lose short articles and still let a long verification page in.

### D2. It falls back like a page without content, minus its `<title>`

`readPage` returns `meta.fallback` before Readability, after dropping the `<title>`, which names the verification. `og:title`, `og:description` and the image stay: Anubis can pass on those of the page asked, and RG-23 keeps what can be had. Without them the title stays the provisional one, the host, which `originalTitle` does not send to the AI (RG-26).

### D3. Its own reason in the logs

`verification`, a new reason class, beside `short`: a series of them tells that a site has closed itself to Hippo, which `short` would hide. The child may give it for an HTML page in fallback only (`childReasons`).

## Risks / Trade-offs

- A tool that changes its mark, or another tool, goes unnoticed as before: the item is then what it is today. The list is short on purpose; each entry has been seen.
- An `og:description` that a site sets for its verification itself would be kept as content. It is a sentence, in a fallback that the fiche declares as such.
