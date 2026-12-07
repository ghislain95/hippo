# Proposal

## Why

The fiche screen (change `item-fiche`, E5-04 foundation, 7 December 2026) has dedicated templates for `tech_article`, `tutorial` and `generic` only: a tip, a recipe, a place, a resource or a note is shown by the fallback, whose texts come in the fiche's order without labels (the numbers of a recipe without « Portions » or « Cuisson », a place without « Ouvrir dans Plans »). ADR-0011 promises a template per type, with coloured code; this change finishes E5-04.

## What Changes

- Five dedicated templates, chosen by `templateFor` when a structural guard accepts the fiche as schema version 1 of its template, each replacing the fallback for its type:
  - `tip`: « Astuce », « Étapes » (numbered), « Matériel », « Précautions ».
  - `recipe`: « Portions », « Préparation », « Cuisson » (a null value is left out), « Ingrédients » as a checklist grouped as in the Markdown export (« Autres ingrédients »), « Étapes » (numbered), « Conseils »; ticked ingredients last while the fiche is open (Q2 A); a « Pas à pas » button opens a full-screen mode: a first page « Ingrédients » (the same checklist), then one step per page in large text, « Précédente » / « Suivante » (« Terminé » on the last), the screen kept awake while the mode is open (Q3 A).
  - `place`: « Lieu », « Type de lieu », « Ville », « Adresse », the button « Ouvrir dans Plans » on `maps_query`, « À faire », « Infos pratiques », « Meilleur moment », « Site ».
  - `resource`: « Nom », « Lien », « Prix ou licence », « C'est quoi », « Cas d'usage », « Quand l'utiliser », « Alternatives ».
  - `note`: « L'idée », « Points clés », « Pistes ».
- Section labels are those of the Markdown export's « Labels and rendering » table (change `markdown-export`, `docs/spec-v1.md#export-markdown`); an empty list or a null field is left out with its label (RG-42).
- Syntax colouring of code blocks (`tech_article`, `tutorial`, `generic`, and the fallback's code blocks): the code stays verbatim, monospace, scrolled sideways, selectable and copyable; colours follow the block's `language`, an unknown language or `text` stays plain. Library: `prismjs` (Q1 A).
- A proposed type and any fiche the app cannot read keep the fallback (RG-41: nothing hidden).

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `item-fiche`: the requirement « Any other fiche falls back without hiding anything » no longer covers `tip`, `recipe`, `place`, `resource`, `note`; new requirements for the five templates, the recipe checklist and step-by-step mode, « Ouvrir dans Plans », and the syntax colouring of code blocks.

## Story, rules, ADRs

- Story: **E5-04** — Fiche et templates (end of it; the foundation was `item-fiche`).
- Rules: RG-40 (French fiche, code as is), RG-41 (nothing lost or hidden), RG-42 (empty parts left out), RG-43 (structure by content type), RG-44 (fiche not editable: ticking an ingredient is not an edit of the fiche), RG-45 (original one gesture away, unchanged), RG-02 (only `http`/`https` links opened).
- ADRs: ADR-0011 (one template per type, coloured code, ingredients to tick, « Ouvrir dans Plans »), ADR-0012 (Expo development build), ADR-0027 (public repository: no content in logs).

## Impact

- **AI cost**: none. The app never calls the AI.
- **Private items**: none. Templates only show fiches already stored; no new path to the AI.
- **Persisted data**: none on the server; no migration of the local copy nor of the write queue. Ticked ingredients live in memory only, while the fiche is open (Q2 A).
- **API contract**: none. The generated types of the eight fiche schemas already exist (`components['schemas']`).
- **Prompt and fiche schemas**: none; the templates read schema version 1 of `tip`, `recipe`, `place`, `resource`, `note`. No eval set run.
- **Dependencies** (stop case 3, agreed by Ghislain on 7 December 2026): `prismjs` 1.30.0 (MIT, pure JavaScript) and `@types/prismjs` (dev) for the colouring (Q1 A); `expo-keep-awake` declared in `app/package.json` (already installed by `expo`, version 58.0.4, MIT; no new native code) for the step-by-step mode (Q3 A).
- **Code**: `app/src/features/fiche/templates/` (five templates, guards in `templateFor`), `CodeBlock.tsx` (colouring), a new step-by-step route for the recipe, theme colours for code, `texts.ts`. No backend change.
- **Docs**: `docs/spec-v1.md` (« Fiche »: templates, colouring), `docs/dev/conventions-app.md` (« Fiches et templates »), `docs/backlog.md` (E5-04 done), `docs/glossary.md` if « Pas à pas » becomes a term.
- **User QA: yes** (new screens; grouped QA later, as decided).

## Non-goals

- No change to any fiche schema, to the prompt or to the Markdown export.
- No new content type, no template for a proposed type (they stay on `generic` or the fallback).
- No persistence of ticked ingredients on the server, nor sync between devices.
- No timer, unit conversion or serving scaling in the recipe.
- No in-app map: « Ouvrir dans Plans » hands over to Apple Plans.
- No editing of the fiche (RG-44).

## Decisions (Ghislain, 7 December 2026)

- **Q1 A** — Syntax colouring by `prismjs` 1.30.0 (`Prism.tokenize`), with `@types/prismjs` as a dev dependency; only the languages the fiches use are loaded.
- **Q2 A** — Ticked ingredients last while the fiche is open (memory only, kept while the app is in the background, lost when the fiche is left or the app is closed by iOS).
- **Q3 A** — « Pas à pas » opens a full-screen mode: « Ingrédients » first, then one step per page; the screen stays awake while it is open (`expo-keep-awake` declared).
- Mockups H1 to J2: `fiche-templates-mockups.html` (session notes), built on these options; validated by Ghislain on 7 December 2026, texts included.
