---
name: new-content-type
description: Guide the addition of a content type with its own fiche schema and template (ADR-0011) — schema, prompt, envelope, example, app template, Markdown export, tests, glossary — or the promotion of an AI-proposed type to a dedicated template. Use when Ghislain asks for a new type of fiche, or accepts a proposed type and wants a real template for it.
argument-hint: "<key> [display name]"
---

# /new-content-type — ajouter un type de contenu

Ajouter un type est une opération transverse (ADR-0011) : schéma, prompt, template, export Markdown, tests. Elle se fait **dans un change OpenSpec** (`/opsx:new add-content-type-<key>`), avec Ghislain au cadrage : la structure de la fiche est une décision produit.

## 1. Cadrer (avec Ghislain)

- Clé en anglais `snake_case` (`$ARGUMENTS`), nom affiché en français.
- Quand l'utiliser, et ce que la fiche contient (comme le tableau de `docs/metier.md` §7). Champs obligatoires, champs nullables (« inconnu = null, ne pas inventer »), listes.
- La clé est-elle déjà prise dans `content_types`, où elle est unique, marques de suppression comprises ? Par un type `proposed`, ou par un type `active` créé à la main ou accepté (`has_template` à 0) : ses fiches actuelles sont au format `generic`, prévoir leur réanalyse. Par une **marque de suppression** (type fusionné ou supprimé à la main) : sa ligne sera reprise (étape 6 ci-dessous). Un type créé à la main peut aussi tenir le même nom sous une autre clé (`podcast_2`) : décider avec Ghislain de le fusionner dans le nouveau.
- **Sections libres** (RG-103) : la fiche finit par `extra_sections`, sauf si son format a déjà une liste de sections ouverte, comme `details` de `tech_article` ou `sections` de `generic`. Jamais les deux : l'IA hésiterait entre elles pour chaque fait.
- Coût : un type de plus allonge l'outil `classify_item`, donc chaque requête (tokens en cache).

## 2. Liste des fichiers à toucher (dans cet ordre)

1. `docs/prompt/schemas/fiches/<key>.schema.json` : `template` en `const`, `x-schema-version: 1`, `additionalProperties: false`, descriptions en français qui guident le modèle, définitions communes de `_common.schema.json`. Sections libres : `"extra_sections": { "$ref": "_common.schema.json#/$defs/extraSections" }` en dernier, **hors de `required`** (le schéma d'envoi le rend obligatoire tout seul).
2. `docs/prompt/schemas/classify-item.schema.json` : ajout dans `fiche.anyOf`, `x-schema-version` de l'enveloppe incrémenté.
3. `docs/prompt/schemas/examples/<key>.json` : un exemple complet, fictif.
4. `docs/prompt/system-prompt.md` : ligne du référentiel `<key> | <nom>`, règles du type dans « Règles par type », nom du type dans la liste de « Sections libres » s'il en a, version du prompt et historique.
5. `make generate && make check-schemas`.
6. Migration : le type dans `content_types`, `status = active` et `has_template = 1`. La base de Ghislain peut déjà tenir la clé, vivante ou supprimée : la migration **reprend alors la ligne** (même `id`), elle ne l'insère pas, car la clé est unique. Sur une marque de suppression, remettre le nom et mettre à nul `deleted_at`, `merged_into_id`, `description` et `proposal_reason`. Elle avance `sync_sequence` et le `change_seq` de la ligne écrite. Tester les quatre départs : clé absente, type proposé, type actif créé à la main, marque de suppression.
7. Backend : `search_text` (texte aplati) et export Markdown du type, sections libres comprises (`backend/internal/export/fiche.go`), avec leurs tests sur l'exemple.
8. Appli : template `app/src/templates/<Key>Template.tsx`, enregistrement dans la table des templates, `extra_sections` accepté par la garde de `templateFor` s'il en a (leur affichage est commun à tous les templates), test de rendu sur l'exemple.
9. Doc : `docs/metier.md` §7 (tableau), `docs/glossary.md` (clé ajoutée à la liste des types), `docs/spec-v1.md` si les templates y sont décrits, ADR-0011 n'est pas réécrit.
10. Jeu de test : au moins un cas du type dans `docs/prompt/eval-set.md` et `backend/testdata/eval/`, puis `/eval-prompt` (avec l'accord de Ghislain).

## 3. Vérifier

`make check` vert, `/eval-prompt` sans échec bloquant, `/dod-check`.
