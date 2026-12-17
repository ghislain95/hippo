# Design

## Context

See `proposal.md` for the why and the decisions of Ghislain. What the code gives on 2026-12-17 (`main` at e823256):

- **Refusal of the AI**: `extraction.SiteReader.Allowed` reads a `robots.txt` for `Claude-User`; only `edition/try.go` calls it. `askSites` writes its answer in `EditionCandidate.LinkOnly`, which `SaveEdition` drops: neither `edition_articles` nor the contract tell it. It marks every article when the network is down.
- **Capture**: `capture.checkSource` accepts `share` and `manual`. `items.source` has no `CHECK`, on purpose (migration 00002). The extraction (`extraction/worker.go`) loads the page of any link and looks at no `robots.txt`.
- **What goes to the AI**: five places decide it besides the item builder: `analysisQueueWhere`, `SubmitBatch`, `WaitingCount`, `Pass.refusal`, and the checks « fail closed » of `Requests.Add` and `WriteCompletion`.
- **App**: `CaptureQueue` keeps the captures, `capturesToSend` tells them, `ToSendBlock` draws them at the top of Aujourd'hui. `EditionArticle` is drawn by `ArticleLink` only. `analysisStateOf` offers no button to a waiting item.

## Goals / Non-Goals

**Goals:** keep in one gesture, offline too, without ever moving the page read; a promise (« avec sa fiche », « sans fiche ») made before the gesture and kept after it; a link-only item that no path can send to the AI.

**Non-Goals:** those of the proposal.

## What it touches

- **Go**: `internal/store` (migration, `editions.go`, `editions_read.go`, `items.go`, `extraction.go`, `analysis.go`, `batches.go`, `review.go`, new `kept_article.go`), `internal/capture`, `internal/extraction` (`worker.go`, `site.go`), `internal/edition/try.go`, `internal/analysis` (`immediate.go`, `requests.go`, `pass.go`), `internal/httpapi` (`items.go`, `editions.go`, `analyze.go`, `problem.go`).
- **`api/openapi.yaml`**: `CaptureSource`, `Item`, `ItemSummary`, `EditionArticle`, the table of the problem types, `analyzeItem`; next minor version.
- **App**: `features/edition` (new `KeepRow`, `keep.ts`, `AiMark`), `features/offline` (`schema.ts`, `captures.ts`, `captureReplay.ts`, `sync.ts`, `apply.ts`, new `kept.ts`, `normalizeUrl.ts`), `features/capture/ToSendBlock`, `features/fiche` (`notices.ts`, `AnalysisState`, `texts.ts`), `features/library/itemText.ts`.
- **Migration**: one new file, `00023_news_keep.sql`; the number is checked again just before the merge.
- **Prompt, fiche schemas, dependencies, configuration, `infra/`**: unchanged.

## Decisions

### D1. Keeping is a capture of source `rss`

`POST /api/items` with `{url, source: "rss", client_id}`: the normalisation, the duplicate, the replay, the queue of the iPhone and its tests already exist. The body carries neither the title nor the refusal: the server finds them in its own tables, and a client that lies changes nothing.

`checkSource` takes the form: `rss` for a link only. The title is the one of the article in the user's latest edition that holds the normalised URL, else the host (RG-26 completed). The page's own title replaces it at the extraction, as for any link.

*Alternative*: `POST /api/editions/{date}/stories/{n}/keep`. A second way to make an item, with its own duplicate and replay rules, that fails once the edition is deleted.

### D2. `link_only` on the item, held by the database

```sql
-- 00023_news_keep.sql
ALTER TABLE edition_articles ADD COLUMN link_only INTEGER NOT NULL DEFAULT 0 CHECK (link_only IN (0, 1));
UPDATE edition_articles SET link_only = 1
  WHERE (user_id, normalized_url) IN (SELECT user_id, normalized_url FROM feed_entries WHERE link_only = 1);
ALTER TABLE items ADD COLUMN link_only INTEGER NOT NULL DEFAULT 0
  CHECK (link_only = 0 OR (link_only = 1 AND content_text IS NULL AND fiche_json IS NULL AND status IN ('queued', 'extracted')));
```

The database itself refuses to hold a content of a link-only item or to submit it, as it already refuses the summary of a link-only source (ADR-0041). A `CHECK` added with a column may name other columns: SQLite applies it to the whole row, and tests it on the existing rows (https://www.sqlite.org/lang_altertable.html, « ALTER TABLE ADD COLUMN »); a test proves it on the pinned driver. Written with `EXISTS`, the update took 5.2 s on a simulated base of 40 000 articles of the watch; with `IN`, 10 ms.

`link_only` is written by `WriteExtraction` alone, in the statement that makes the item `extracted`. Before it, the item is `queued`, which nothing sends. Nothing ever clears it: a capture by hand of the same page answers the existing item (RG-04).

Every place of « What goes to the AI » tests it beside the privacy: the SQL condition is written once, `waitingForAnalysis`, and taken by the three statements that repeat it; `AnalysisQueueItem` and `CompletionItem` carry `LinkOnly`, and the builders refuse it again (`ErrLinkOnlyItem`). `409 link-only-item` comes right after `private-item`: both say « never », the others « not now ».

*Alternative*: `is_private = 1`. Unchecking Privé would send it (RG-14), and the screen would say something false. *Alternative*: a new status. Every place that switches on the five statuses would change, on both sides, for an item that is simply extracted with nothing.

Categories and tags that Ghislain gives to a link-only item keep being named to the AI (RG-52): they are his words, not the medium's.

### D3. The refusal is decided before the page is loaded

In the worker, for an item of source `rss`:

1. `store.KeptArticle(ctx, userID, normalizedURL)`: the medium and title of the latest edition of the user that holds the page, and `LinkOnly`, true when **any** edition article or feed entry of the user with that URL is link-only. True: written at once, no request. So is an item whose attempt a crash cut: where its page led is unknown, its site may refuse the AI, and the fallback of any other link would be sent.
2. Otherwise, once the attempt is recorded (the count of the network outages is on its row), the `robots.txt` of the site that will be asked, through the reader of the edition: `www.youtube.com` for a video, whatever its link. A reel or a post is judged on `www.instagram.com`, on both pages that may be asked, its embed page and its own, before the first one (`reel-caption`). Refused or unreadable: link-only (RG-121: unreadable is a refusal).
3. The page is loaded as for any link. The last address asked, after the redirects, is checked in the same way, whatever it answered and even when it did not (`fetch` gives it along with its error: connection cut, time over, TLS): a refusal there drops what was read, and a fallback of a refusing site would be sent too.

- **The mark of the morning is obeyed even if the site would allow the page now**: the button said « sans fiche », and the item does what the button said.
- **A network outage of the NAS decides nothing**: `SiteReader` gets `verdict(ctx, page) (allowed bool, err error)`, whose error is set only when `classify` says `network` or `stopped`; the worker then does as for the page itself (`networkOutage`, or stop). `Allowed` keeps its answer. At the third counted outage the item becomes link-only, not a fallback: a fallback would be sent.
- The reader shares the fetcher of the worker: address policy, limits, user agent. One reader per item: nothing is remembered between two.
- Reason `link_only` in the log line, mode `fallback`: a link never has the mode `none` (`item-extraction`).
- The extraction does not write the title of a link-only item: the capture took it from the edition.
- `robots.txt` is asked of the site of the page only (RG-92, fourth exception, completed).

*Alternative*: refuse at the capture, synchronously. A capture is answered without network (RG-01). *Alternative*: read `robots.txt` again at each analysis. The edition does not for a text it already has, nor does a share ever; the night follows the extraction by a few hours.

### D4. An edition keeps what it learnt of the AI

`EditionArticle.LinkOnly`, the one field of the mark (an `EditionCandidate` holds its `EditionArticle`, and loses its own), stored, answered as `link_only` (required boolean). The word is the glossary's: « source en lien seul », and RG-121 already treats a refusing page « comme elle ».

`askSites` collects the articles it marked and puts them back when `run` leaves by its first branch (no site readable, or the time over): a NAS without network would otherwise write that everyone refuses the AI. Without the AI for lack of budget, the sites are not asked: the mark is then the sources' one, and the extraction decides (D3).

### D5. The app proposes the article, from the edition alone

`keep.ts`, pure: `proposedArticle(story)` is the article with `link_only === false` that the most sentences name, the first at equality, else the first of the event. « Autre média » is the `ActionSheetIOS` the app already uses in `ToSendLine`, one line per article under the name it has in the event (« Octet (2) »), « : sans fiche » after a refusing one. The reason given is « son site refuse l'IA », never « Hacker News refuse l'IA »: an aggregator announces pages of many sites. The choice lives as long as the row.

`link_only` absent from an article: the server is older than the app and would refuse `rss`. No mark, no meaning, no « Garder »; the rest is as before. The type says `boolean`, the reading tests `=== false` and `=== true`. Neither is an article whose link is not a web one proposed: it opens nowhere either (RG-02).

### D6. What an event says of its keeping is read, never stored

`kept.ts` answers, for the articles of an edition: the capture in the queue with that URL and source `rss`, else the item of the copy with that normalised URL.

| State | Folded | Unfolded |
| --- | --- | --- |
| Nothing | — | « Garder » or « Garder le lien » |
| In the queue, offline, not accepted | Gardée | « Sur cet iPhone. Partira au retour du réseau. », « Annuler » |
| In the queue, online, left without a useful answer | Gardée | « Sur cet iPhone, pas encore envoyée. », « Annuler » |
| In the queue, online | Gardée | « Octet · fiche la nuit prochaine », « Annuler » unless it is being sent or was accepted |
| Refused | — | « Garder »; « À envoyer » says why |
| Item `rss`, waiting | Gardée | « Octet · fiche la nuit prochaine », « Ouvrir », and « Annuler » (D7) |
| Item `rss`, link-only | Gardée | « Le Cap, sans fiche », « Ouvrir », and « Annuler » (D7) |
| Item `rss`, in the batch of the night | Gardée | « Octet · analyse en cours cette nuit », « Ouvrir » |
| Item `rss`, with a fiche | Gardée | « Sa fiche est prête. », « Ouvrir » |
| Item `rss`, failed without a fiche | Gardée | « Analyse en échec », « Ouvrir », and « Annuler » (D7) |
| Item `rss`, private without a fiche | Gardée | « Privé, sans fiche », « Ouvrir » |
| Item of another source | Dans ta bibliothèque | « Déjà dans ta bibliothèque », « Ouvrir » |

The rows are in order of precedence, but for « Nothing »: link-only before private, the fiche before a failure. A page the AI may not read (the mark of the article) is said « sans fiche » before its extraction tells it (D3). When several articles of the event are known, the item of source `rss` is shown, else a capture that waits, else the first item of the event. A capture comes after the item of its own page: one whose answer was lost waits beside its item. It comes before the item of another page: « À envoyer » leaves it out, and its event alone can tell it.

« Left without a useful answer » (no network, `401`, `5xx`) is read on the capture itself: the state of the sync only changes at the next one, and the network may go between the two. « Garder » looks at the queue and the copy again before it captures, so that a second press makes no second capture.

Read and not stored, it is right after a deletion, on the other iPhone and after a restored backup, with nothing to purge with the edition (RG-124).

**The normalised URL on the iPhone**: `normalizeUrl.ts` is RG-05 in TypeScript. The cases of the Go test move to `backend/internal/capture/testdata/normalize.json`, read by both suites: one list of cases, two implementations that cannot drift unseen. A difference would only show « Garder » on a page already there, which the server then answers `200`. *Alternative*: `normalized_url` on `Item`. The items already synchronised would not have it, and giving it to them would send the whole library again.

The links of the copy are read once per change of the copy: `json_extract` of the URL in `summary`, which is small, never in `item`, which holds the fiche; then normalised in memory.

**The page does not move**: `ToSendBlock` is above the edition; a capture that appears there for half a second would push the page being read. A capture of source `rss` is left out of it while an edition of the copy holds its URL, unless it was refused. The alert « Déjà dans Hippo » stays as it is: when the copy knows the item the event offers no « Garder », so the alert tells something new, and no gesture ends without a word.

### D7. « Annuler » without confirmation, while nothing would be lost

RG-79 asks a confirmation because a deletion loses something. Offered only when the item, with its pending writes, is of source `rss`, public, without fiche, capture note, annotation, type, category, tag nor pin (without a fiche, only the user gives a type), and not `submitted` (already paid). Two steps, always in this order: `removeCapture` of the capture that still waits, if any, otherwise its replay would make the item again (RG-08); then, if the copy holds the item, `GET` then `DELETE /api/items/{id}` through the bounded sender of the fiche screen, `forgetItem` and a sync. The `GET` sees what the other iPhone did since the last sync: the conditions are tested again on its answer, and one that fails is told instead of deleting (« Tu as déjà travaillé sur cet élément… »; « L'analyse de cet élément a commencé : supprime-le depuis sa fiche. » when it has a fiche or is in the batch: the user did nothing). `404` is a success. Offline the button is absent, as deleting always needs the network (RG-102).

*Race*: what changes between the `GET` and the `DELETE`, in the same second, is lost. While another action or a management write waits, « Annuler » asks nothing and says « Une autre action est en cours. Réessaie dans un instant. ».

### D8. The mark and the line

- The mark is the SF Symbol `sparkles`, in `textMuted`, after the name of the medium, in `ArticleLink`, hence under each sentence, in « Aussi dans » and in an event without text. Its meaning closes the edition, under « C'est tout pour ce matin », once, and only when a mark was drawn. No colour alone: a shape, a legend and the label of VoiceOver.
- The line of the text says who wrote it, last before « Garder »: the mark speaks of the media, the line of what is being read. It is needed because the two differ on a morning without the AI.

### D9. The fiche screen

`analysisStateOf` gets a `linkOnly` state, before the private one: « Privé · jamais envoyé à l'IA » is true of it too, but the reason that lasts is the medium's. A waiting public item gets the button of a failed one, « Analyser maintenant · plein tarif », with a confirmation of its own (« Analyser maintenant ? », the price, no fiche to replace). A failed item without a fiche gets the same one.

`standingOf`: a link-only item is never pending, and is « À trier » without a category.

### D10. Guarantees on the paths touched

- **RG-90**: `KeptArticle` filters `user_id` on both tables; scenarios with another user's mark and title. The isolation sweep gets the capture of source `rss`.
- **RG-12**: the conditions on the privacy do not change; `link_only` is added beside them.
- **RG-81**: no new sending; the kept items go through the same guards.
- **RG-112**: D2 and D3; `news-keeping` proves it on the batch, the immediate analysis, « Relancer », the second pass builder and the database.
- **RG-124**: nothing of an edition is written elsewhere but the title, medium and link of an article the user keeps.
- **ADR-0027**: one reason in the logs, no host.

### D11. The copy of version 4 asks its editions again

`UPDATE editions SET made_at = ''`: they stay readable without network, and the refresh, which compares `made_at` to the one listed, brings each one again with its marks. *Alternative*: deleting them, which would empty Aujourd'hui until the next sync.

## Adversarial pass (2026-12-17)

`architect` read the design against the code before any of it was written. What broke, and is corrected above: the outages of a `robots.txt` were never counted (D3); a short link to a video, a refusing site after a redirect and an attempt cut by a crash got round the check (D3); undoing left a capture that made the item again (D7); the update of the migration took five seconds (D2); a medium was blamed for the refusal of another site (D5); the editions vanished offline (D11). The review of the code found two more ways round the check, closed in D3: a refusing site, reached by a redirect, that cuts the connection, and the fallback of an attempt cut by a crash. It ran the migration on the pinned driver (SQLite 3.54.1): the `CHECK` is accepted on a filled `STRICT` table and refuses a content, a fiche and `submitted`.

## Rules to write in `docs/metier.md` (French)

- **RG-125 — Garder une nouvelle.** Au bas d'un événement déplié, « Garder » fait d'un de ses articles un élément de la bibliothèque, de source `rss`, public et sans note. L'élément suit le chemin d'une capture : sa fiche arrive la nuit suivante, ou tout de suite par l'analyse immédiate (RG-33), et son coût compte dans le budget du mois (RG-81), pas dans le plafond des éditions (RG-121). Quand plusieurs articles racontent l'événement, Hippo en propose un seul : celui que le texte cite le plus parmi les médias qui acceptent l'IA, le premier à égalité ; son média est nommé avant le geste, et l'utilisateur peut en choisir un autre. Un article dont le média refuse l'IA (RG-112, RG-121) est gardé comme un **élément en lien seul** : le titre, le média et le lien, sans fiche, ce qui est dit avant le geste. Hippo ne charge pas sa page et n'en envoie jamais rien à l'IA, quoi que l'utilisateur change ensuite ; il attend dans À trier et se range à la main. Avant de charger la page de tout autre article gardé, Hippo relit le `robots.txt` de son site ; un refus, ou un site ou une page que Hippo n'a pas pu vérifier, en fait un élément en lien seul. Une page déjà dans la bibliothèque n'est pas gardée une seconde fois (RG-04) : l'événement le dit et ouvre l'élément. Garder se fait aussi sans réseau (RG-06) et pour les 7 derniers matins. « Annuler » retire l'élément sans confirmation tant qu'il n'a ni fiche, ni rien de l'utilisateur (note, annotation, type, catégorie, tag, épingle) ; ensuite, il se supprime comme les autres (RG-79). L'élément reste quand l'édition est supprimée ; le texte de l'édition et les liens des autres médias disparaissent avec elle. *(Ajoutée le 17 décembre 2026 avec Ghislain.)*
- **RG-06**, at its end: Une nouvelle gardée (RG-125) et pas encore envoyée est dite par son événement plutôt que parmi les captures à envoyer, tant que l'iPhone a son édition.
- **RG-14**, at its end: Un élément en lien seul (RG-125) n'entre jamais dans la file, privé ou non.
- **RG-23**, at its end: Exception : une nouvelle gardée dont le site refuse l'IA ne part pas en analyse (RG-125).
- **RG-26**, after its first sentence: Le titre provisoire d'une nouvelle gardée est celui de l'article dans l'édition (RG-125).
- **RG-33**: the list of refusals gains « ou en lien seul (RG-125) ».
- **RG-79**: « après confirmation », sauf « Annuler » juste après avoir gardé une nouvelle (RG-125).
- **RG-92**, fourth exception: « pour l'édition du matin » becomes « pour l'édition du matin et pour une nouvelle gardée (RG-125) ».
- **RG-112**: its last sentence (« Ce qui se passe quand l'utilisateur garde… ») becomes: Un tel article, gardé, devient un élément en lien seul (RG-125). Ce refus ne vaut que pour la veille : une page que l'utilisateur partage ou capture lui-même est lue et analysée comme tout autre lien, quel que soit son média.
- **RG-113**: « (change `news-keep`) » becomes « (RG-125) ».
- **RG-122**, before « Seuls les liens… »: Une pastille marque chaque média qui accepte l'IA, et la fin de l'édition dit ce qu'elle veut dire. Un événement déplié dit si son texte est rédigé par l'IA, ou si ce sont les titres des médias.

- **RG-124**: « il ne reste rien d'elle ni de ses articles » gains « sauf les éléments que l'utilisateur a gardés (RG-125) ».

Each with its date, « avec Ghislain ».

## Vocabulary

- **Garder** (une nouvelle): `keep`, source `rss`. Never « sauvegarder » (RG-98), « favori » nor « épingler ».
- **Élément en lien seul**: `link_only` of `items`. Beside « Source en lien seul », not instead of it.
- **Pastille « accepte l'IA »**: `AiMark`.

## Risks / Trade-offs

- [A site whose `robots.txt` fails for a moment makes a link-only item for good] → the same strictness as RG-121, the morning included, whose mark is obeyed; the item says why. Deleted, then shared by hand, the page gets its fiche.
- [A page kept as a link, then shared by hand, stays without a fiche] → written in D2; the alternative is a share that silently lifts a refusal.
- [The mark says « accepts » for a medium that nothing asked, on a morning without the AI] → the extraction asks before loading.
- [Two implementations of RG-05] → one list of cases, and a harmless difference.
- [The app installed before the NAS is updated] → no « Garder » on the mornings received in between; the copy of version 4 asks its editions again only once.
- [A capture whose answer was lost, undone before a sync brings its item: the iPhone does not know that the server has made it] → only the capture is removed; the item comes at the next sync, its event says « Gardée » again and offers « Annuler ». Nothing hides it: it is in the library.

## Migration Plan

The migration adds two columns and fills one; no item is synchronised again. Going back to an older image needs the backup made before the update, as after any migration (`docs/runbook-nas.md`, section 8): an older backend ignores `link_only` and would try to send these items. The number 00023 is checked against `main` and every open pull request just before the merge; one pull request with a migration merges at a time.

## Open Questions

None.
