# Proposal

Backlog story: **E9-08 — Créer, décrire, fusionner et supprimer un type de contenu** (epic E9 — Organiser la bibliothèque; to add to `docs/backlog.md`). Point B2 of the scoping of 22 December 2026, accepted by Ghislain that day with its rules, with a GO to carry the change to the merge.

Rules: RG-09, RG-12, RG-52, RG-54, RG-56, RG-60, RG-79, RG-90 · **RG-57 and RG-72 completed** (exact text in `design.md`) · ADRs: ADR-0009, ADR-0011, ADR-0017, ADR-0022, ADR-0032, ADR-0035. No new ADR: a created type is what ADR-0011 already calls a type without its own schema.

## Why

Today only the AI can bring a new content type, and the user can only accept, rename or merge it. Ghislain wants to create « Podcast » himself, say in one sentence when to use it, and get rid of a type he no longer wants, without a development.

## What Changes

- **Create a type**: a name and an optional sentence « Quand l'utiliser » (`description`). It is active at once; its fiches take the generic format.
- **Describe any type**, a starting one included. The sentence reaches the AI in the référentiel, next to the name. Nothing else does: neither an item, nor the reason of a proposal (RG-12).
- **Merge any type without its own template**, active or proposed; until now, a proposed one only. Items keep their fiche and nothing is queued, as today.
- **Delete an empty type without its own template.** A type that still holds an item of any user is refused, and the app offers the merge: an item never loses its type by a deletion.
- **The key of a deleted type is free at once**, for the user and for a proposal of the AI. Without this, each new proposal of that key would be rejected for 30 days and its item would end up failed.
- **In the app**: « Nouveau type » last in the types of the library; one sheet to create and edit; « Fusionner dans… » and « Supprimer » in the long-press menu.

## Non-goals

- A dedicated fiche format for a created type: that stays a development (`/new-content-type`).
- Rewriting the fiches of merged or corrected items (E3-10, then the change `analysis-prompt-13`).
- Writing descriptions for the starting types, and any change to the fixed text of the prompt: `analysis-prompt-13`.
- Private types of one user: types stay shared (ADR-0022).
- Creating or deleting a type offline: like every management gesture, it needs the network.

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `content-type-management`: creation, key, description, deletion; merge open to every type without its own template.
- `classification`: the référentiel carries the description of a described type; a proposal can take the key of a type deleted by hand.
- `offline-sync`: a created, described or deleted type comes with the next sync.
- `classification-actions`: the gestures of a type, its sheet, its deletion; the native prompt is for tags only.
- `library-shelves`: « Nouveau type », last of the types.

## Impact

- **AI cost**: none added by the change. A described type adds about 60 tokens to the cached part of each request.
- **Prompt and fiche schemas**: no fixed text, no `prompt_version`, no schema changes. The variable part (référentiel) gains the description of the types that have one; without any, its bytes are those of today, which a test proves, so the measures of the eval set still hold. No paid run (design D6).
- **Private items**: none read or sent (RG-12). One scenario proves that a private item of a created type stays out of the request.
- **Persisted data**: migration `00032_type_description.sql`, one nullable column. No row rewritten, nothing synced again.
- **API contract**: 0.23.0. `createContentType`, `deleteContentType`; `description` on `ContentType` and `ContentTypePatch`; problem types `type-has-template` and `type-not-empty`; `type-not-proposed` is no longer answered. The app shows the server's sentence for a problem type it does not know, so an older app keeps working.
- **App copy**: unchanged (version 9): a type is stored as answered.
- **User QA: yes** (visible in the app); by daily use, as Ghislain decided.
