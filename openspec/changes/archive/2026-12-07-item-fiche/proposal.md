# Proposal

Backlog stories: **E5-04 — Fiche and templates** (foundation: the fiche screen, the `generic`, `tech_article` and `tutorial` templates, every action) and the end of **E5-09 — Offline** (the writes queued offline and replayed, except the capture, which comes with E5-05). Split decided by Ghislain on 2026-12-05 (« Q1 : A · Un socle d'abord »): the other templates (`tip`, `recipe`, `place`, `resource`, `note`) come in the next change; until then they are shown by the `generic` template's fallback.

Rules: RG-02, RG-03, RG-11, RG-12, RG-14, RG-23, RG-24, RG-33, RG-35, RG-36, RG-37, RG-40, RG-41, RG-43, RG-44, RG-45, RG-58, RG-60, RG-61, RG-62, RG-63, RG-73, RG-75, RG-76, RG-77, RG-78, RG-79, RG-90, RG-92, RG-97, RG-102 (new) · ADRs: ADR-0007, ADR-0011, ADR-0012, ADR-0016, ADR-0017, ADR-0018, ADR-0027, ADR-0033, ADR-0035.

## Why

The app lists and finds items but cannot read them: a card opens a temporary screen that says « La fiche arrive avec la prochaine version. ». Nothing the user does is recorded, so « Reprendre la lecture » stays empty and « À lire » never shrinks. The fiche is what Hippo is for; with it, the app becomes usable every day, in the metro included.

## What Changes

- **Fiche screen** in place of the temporary item screen (`library` D3): header (category path, title, site · type · reading time, tags, pin and lock), notices, the template of the fiche's type, the user's annotations, the capture note, « Ouvrir l'original » (link URL, image, or the text of a note, RG-45), and an actions menu.
- **Templates** (decided by Ghislain on 2026-12-07): `generic` (summary, sections with code, key points), `tech_article` (TL;DR, what changes, versions as badges, details with code, pitfalls, links) and `tutorial` (goal, prerequisites, numbered steps with code, expected result, troubleshooting). Any other template, and any fiche the app cannot read, falls back to a readable `generic`-like rendering of its texts: nothing is ever hidden (RG-41).
- **Code blocks**: monospace, kept verbatim (RG-41), scrolled sideways, selectable, with a « Copier » button. No syntax colouring in this change (decided on 2026-12-07); it comes with the next templates.
- **Reading** (RG-76 made precise with Ghislain on 2026-12-07): a progress bar; opening a fiche « À lire » records position 0 (« En cours »); the position is saved every few seconds while reading and when leaving; reaching 95 % makes it « Lu » on the server (RG-75, RG-76); reopening a fiche « En cours » offers « Reprendre à N % »; « Marquer comme lu » / « Marquer comme non lu ». The position is only recorded for an item that has a fiche, measured on the template only; after a forced « Non lu » nothing is recorded until the fiche is opened again; a fiche whose end shows without scrolling becomes « Lu » when it is left.
- **Notices**: « Contenu partiel » with the AI's reason when `content_ok` is false (RG-37), « Contenu tronqué » (RG-24), « Réanalyse prévue cette nuit » for a queued reanalysis (RG-36), « Privé » (RG-12), and, without a fiche, why: waiting for tonight, being analysed, private, or failed with its reason and « Relancer » / « Analyser maintenant » (RG-33, RG-35, RG-36).
- **Actions**, from the fiche's native « ⋯ » menu: pin (RG-77), annotate (RG-78), « Corriger… » (one « Corriger » sheet for the category or À trier, the type and the tags, RG-58, RG-60, RG-73; label decided by Ghislain on 2026-12-07, the same sheet the review will open), reanalyse tonight (`retry`) or now at full price after a confirmation (`analyze`, RG-33, RG-63), delete after a confirmation (RG-79).
- **Offline writes** (ADR-0018, new rule RG-102 accepted by Ghislain on 2026-12-07): the pin, the annotations, the reading position, « Lu » / « Non lu », the type, the category and the tags are written to a local queue, shown at once, and replayed in order when the network comes back; the last write wins, field by field. Deleting, reanalysing and « Relancer » need the network (an `analyze` is billed and never replayed, a deletion cannot be undone). A queued write the server refuses (a category or type merged meanwhile) is dropped and said once; one for an item deleted meanwhile is dropped silently; a position measured on a fiche replaced meanwhile is dropped (RG-62). Pending writes can be lost if iOS empties its caches or the app is rebuilt with another token (accepted in RG-102).
- **The queue** lives in its own SQLite file in `Library/Caches`, next to the copy and bound to the same server fingerprint: out of the iPhone's backups like the copy (RG-92), no migration of the copy (decided on 2026-12-07).
- **Images**: an image item shows its image, loaded on demand from `/api/assets/{id}` with the token, kept by the system's URL cache in `Library/Caches` (ADR-0018: images cached on demand); without network and not cached, « Image disponible avec le réseau ».
- **New dependency `expo-clipboard`** (the SDK's version), for « Copier »; accepted by Ghislain on 2026-12-07.

Mockups: `mockups.md` and the HTML mockups, validated by Ghislain on 2026-12-07.

## Capabilities

### New Capabilities
- `item-fiche`: the fiche screen: header, notices, templates and their fallback, code blocks, the original, the images, and every action with its confirmation and offline behaviour.
- `offline-writes`: the local queue of writes: what is queued, how it shows at once, how and when it is replayed, what a refusal does, where it lives and what it never logs.

### Modified Capabilities
- `library`: « An item opens on what is known of it » is replaced: a card opens the fiche, which writes the reading (RG-75).
- `offline-cache`: a write accepted by the server comes back through the sync like any change; the copy shows the queued writes until then.

## Non-goals

- The `tip`, `recipe`, `place`, `resource` and `note` templates (next change), syntax colouring, recipe step mode, « Ouvrir dans Plans ».
- A long press on the cards of the library and of Aujourd'hui (not decided); the capture in the app and its queue (E5-05); the review (E5-06); the full Réglages with its list of failures (E5-08); animations and haptics (E5-10).
- Editing the capture note, the text of a note or the private flag from the fiche (not in E5-04; the API already allows them).
- Any change to the backend, to `api/openapi.yaml`, to the prompt or to the fiche schemas.

## Impact

- **AI cost**: none by itself; « Analyser maintenant » calls the existing `analyze` route at full price, only after a confirmation that says so, never retried nor queued (RG-33, RG-81 checked by the server).
- **Private items**: read like the others (RG-11); « Analyser maintenant » and « Relancer » are absent for them, and the server refuses them anyway (RG-12, RG-14). Their annotations and position are queued like the others, stored only on the iPhone's caches and sent only to the NAS.
- **Persisted data**: a new local file, the write queue, in `Library/Caches`; no change of the copy's schema; nothing on the server.
- **API contract**: none (all routes exist: `PATCH`, `PUT /progress`, `DELETE`, `analyze`, `retry`, `/api/assets/{id}`).
- **Prompt and fiche schemas**: none.
- **Dependencies**: `expo-clipboard` (native module): `make build-ios-sim` and a run on the iPhone 18 Pro simulator before the pull request.
- **Code**: `app/src/app/(tabs)/(today,library)/item/[id].tsx`, `app/src/features/fiche/` (new), `app/src/features/offline/` (queue, overlay, replay), `app/src/features/library/` (item screen removed). **Docs**: `metier.md` (RG-102 added, RG-76 made precise, both accepted by Ghislain on 2026-12-07), glossary (pending write), `spec-v1.md` (Fiche, Hors ligne), `conventions-app.md`, backlog.

User QA: yes, deferred to the grouped QA session decided by Ghislain (it does not hold the merge).
