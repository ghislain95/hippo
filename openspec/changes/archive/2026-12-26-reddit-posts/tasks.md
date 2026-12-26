# Tasks

Before starting: read RG-154, RG-112, RG-26, proposal.md and design.md. Every scenario gets one test named after its title. Nothing asks Reddit, in a test or by hand: fictional addresses and a fake web only.

## 1. Backend

- [x] 1.1 `testdata/reddit.json` and `RedditPostOf` (D1), tests first.
- [x] 1.2 `ProvisionalTitle` and `IsProvisionalTitle` (D2, D5); the scenarios of `item-capture` and `item-analysis`.
- [x] 1.3 `modeRedirect` in `fetch` (D3): no body read, target never asked, address policy kept.
- [x] 1.4 The two ways in `extract`, `downloadHost`, the reasons `reddit_post` and `no_redirect`; the scenarios of `item-extraction`. « Verification page without text » moves to a community of Reddit: a post is no longer opened.
- [x] 1.5 `lookAgain` (D4); the scenario of `item-covers`.
- [x] 1.6 After the review: no redirect is followed to a post, by day nor by night (D3); posts of a profile, and posts named by their id alone (D1); the `robots.txt` of Reddit for a kept news item that leads there (D3); a post does not hide an outage of the night (D4); invisible characters go.

## 2. App

- [x] 2.1 A post never opened is known by its site name (D1).
- [x] 2.2 The origin and the advice (D6); the scenarios of `item-fiche`.

## 3. Docs

- [x] 3.1 RG-154, RG-26, RG-92 and RG-112 in `docs/metier.md`; the story E7-07 in `docs/backlog.md`.
- [x] 3.2 The reasons in `docs/glossary.md`; the extraction table and the provisional title in `docs/spec-v1.md`; what `titre_original` leaves out in `docs/prompt/system-prompt.md`, outside the prompt itself.

## 4. Integration

- [x] 4.1 `code-reviewer`, three times: the first pass saw a shortened link open the post, the second that a kept news item skipped the `robots.txt` of Reddit; both fixed, the third pass is clean. `/opsx:verify`: each of the 45 scenarios has its test. The targets of `make check` run one by one.
- [x] 4.2 `/dod-check`, with `ci-ok` green on the pull request before the merge.
