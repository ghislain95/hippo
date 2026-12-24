# Proposal

Backlog: E10-11 (epic « Refonte visuelle »).

Rules: RG-147, made precise (text below); RG-02, RG-12, RG-20, RG-38, RG-63, RG-79, RG-90, RG-91, RG-92, RG-97, RG-98, none of which changes · ADRs: ADR-0004, ADR-0018, ADR-0035, ADR-0038, ADR-0054. No new ADR.

## Why

A captured image is the one item that has a picture of its own, and the lists show an ink pattern for it. RG-147 says that a captured image « est déjà l'image de son élément », but the summary of an item only carries `cover`, which Hippo makes for links alone. A screenshot or a photo is thus known by its title in the lists, and by its picture only once opened.

## What Changes

- **Hippo makes a small copy of a captured image** and gives it as the `cover` of its item: 800 pixels at most, upright, without metadata, the copy a link already has. It is made on the NAS just after the capture, which neither waits for it nor fails by it.
- **The lists show it by themselves**: the rows and the cards of Aujourd'hui and of the review already draw the `cover` of an item, through one component, and so do those of « Plonger » (`dive`).
- **The fiche does not change**: it shows the captured image itself, once.
- **The images already there get theirs at night**, 20 at most, before the links, without network nor AI.
- **An image Hippo cannot read, or too thin once reduced, keeps its pattern.**

## Capabilities

### New Capabilities

None.

### Modified Capabilities

- `item-covers`: the cover of a captured image, its night, and where the app shows it.

## Non-goals

- The original in the lists: up to 20 MB each, over the mobile network too.
- A second size, or a larger copy for the large cards.
- The small copy shown on the fiche while the original loads.
- Making a copy again when a decoder gets better.
- Reading the orientation of a PNG or a WebP, which the copy sent to the AI does not read either.

## Impact

- **AI cost**: none, no call. **Private items**: a private image has its copy, on the NAS and for its owner; the analysis never reads the table that holds it, and tests prove it (RG-12).
- **Persisted data**: rows in `item_covers`, files beside the images, 300 KiB at most each and 32 to 88 KiB as measured for links. **Migration**: none. The captured images are only read.
- **API contract**: descriptions only (`Cover`, `cover`); no operation, field nor version changes. **Prompt and fiche schemas**: none.
- **Dependencies**: none. **App**: no code, tests only; no build is needed for the images to appear.
- **Memory of the NAS**: a photo needs the large child process of the analysis (256 MiB). One shared turn keeps two of them from running together, so that this change adds nothing to the worst sum on paper (design D4).
- **Order of merges**: free. `dive` draws covers with the same component.
- **User QA: no.**

## Text for docs/metier.md

A precision of RG-147, not read by Ghislain yet: it follows from his answer of 22 December 2026 (the pattern when there is no image to show) and from his go-ahead for the whole redesign; the figures and the limits are choices made alone. He is asked to confirm it once delivered, and going back loses nothing: the captured images are only read. **He agreed to it on 24 December 2026, once delivered.** The sentence « Une image capturée est déjà l'image de son élément. » stays, followed by:

> Dans les listes, l'appli en montre une petite copie faite par Hippo, sa couverture, sous les mêmes limites (800 pixels au plus, redressée, sans métadonnées) ; la fiche montre l'image elle-même, une seule fois. Hippo fait cette copie juste après la capture, sans la retarder, sans réseau et sans IA ; l'image capturée ne change pas, et l'export ne contient qu'elle (RG-91). Une image qu'il ne sait pas lire, ou trop fine une fois réduite, garde le motif dans les listes. Les images capturées avant cette précision reçoivent leur copie la nuit, 20 par nuit au plus, en plus des liens, les plus récentes d'abord, une seule fois chacune, ou trois si le NAS a une panne. *(Précision du 24 décembre 2026.)*

## Open questions

None. Two consequences of RG-147 as it is written are worth telling him: a very tall screenshot (over four times as tall as wide) is « trop fine » once reduced and keeps its pattern, and a portrait screenshot is a little soft on the largest cards.
