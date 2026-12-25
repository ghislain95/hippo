# Dessins de l'appli

Les sources des dessins de Hippo : la mascotte, la ligne d'encre, les vagues, les motifs et l'icône. L'appli n'importe rien d'ici : elle embarque les images de `app/assets/art/` et `app/assets/icon/`, faites à l'avance ([ADR-0056](../../docs/adr/0056-dessins-en-images-preparees.md)).

## Refaire les images

```bash
make art   # sur un Mac : Swift (AppKit) et Node, rien à installer
```

À lancer après tout changement d'un fichier `.svg`, `.mjs` ou `.swift` d'ici, puis committer ensemble les sources, les images et `manifest.json`. Deux passages donnent les mêmes fichiers. La CI ne dessine rien : `manifest.test.js` vérifie que chaque image va avec ses sources, et devient rouge si l'une a changé sans l'autre.

Regarder les images avant de committer : aucun bord coupé, l'œil à sa place, les courbes calmes.

## Ce qu'il y a

| Fichier             | Rôle                                                                                                                                                                                            |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `mascot/<pose>.svg` | Une pose : `awake`, `asleep`, `reading`, `diving`. Un tracé par couleur ; `ink` est la silhouette. L'image de nuit est la même, avec un contour ardoise autour d'`ink`, ajouté par `build.mjs`. |
| `mascot/eyelid.svg` | La paupière, posée sur l'œil le temps d'un clignement                                                                                                                                           |
| `ink-line.svg`      | La ligne d'encre : `stroke`, le trait, `below`, ce qui est dessous, et `above`, ce qui est dessus. Trois images.                                                                                |
| `wave.svg`          | Une vague, pour les trois de la scène d'Aujourd'hui : `water`, l'eau, `edge`, son bord, `lines`, ses lignes fines. Trois images. Elle revient à elle-même tous les 200 points.                  |
| `dive-line.svg`     | La ligne de « Plonger », d'un bord à l'autre de l'écran : la courbe que suit la mascotte (`crossing`, `ui/motion/line.ts`). L'appli l'étire et la retourne.                                     |
| `dive-line-end.svg` | Sa fin : la même courbe jusqu'au milieu du fond, puis ce qui passe sous la mascotte endormie                                                                                                    |
| `patterns.mjs`      | Les courbes des motifs, calculées à partir d'un nombre                                                                                                                                          |
| `icon/*.svg`        | L'icône (claire, sombre, teintée), 1 024 pixels, et le dessin du lancement, large de 440 points comme le plus large iPhone : 1 320 pixels                                                       |
| `render.swift`      | Dessine un SVG en pixels                                                                                                                                                                        |
| `png.mjs`           | Écrit ces pixels en PNG à palette, deux à quatre fois plus léger, sans différence visible                                                                                                       |
| `build.mjs`         | Enchaîne le tout ; la taille de chaque image y est écrite                                                                                                                                       |

Un dessin d'une seule couleur (lignes, vagues, motifs) est un **masque** : sa couleur ne compte pas, l'appli le teinte.

## Changer

- **Une couleur ou une forme de la mascotte** : son SVG, puis `make art`.
- **Un dessin montré plus grand** : sa hauteur en points dans `build.mjs` (trois pixels par point, deux pour les motifs), puis `make art`.
- **D'animal** : les quatre poses dans `mascot/`, `app/src/ui/art/mascotPoses.ts` (proportions, place de l'œil, mouvement) et `mascotCut.ts` (taille des images, découpe du corps), puis `make art`. Rien d'autre ne connaît sa forme.
- **La découpe du corps** : les poses qui ondulent sont onze images, la tête et dix bandes ; `asleep` reste entière. `app/src/ui/art/mascotCut.ts` la dit, à l'appli comme à `build.mjs`. Puis `make art`, qui écrit aussi `mascotPieces.ts` ; enlever à la main les images qui ne servent plus. `mascot.test.js` compare les images à ce que l'appli attend.
- **Une vague** : `wave.svg`, sans toucher à sa période, à sa hauteur ni à sa ligne sans changer `WAVE` dans `app/src/features/today/scene/Wave.tsx`. `sea.test.js` compare les deux.
- **La ligne de « Plonger »** : sa courbe ne change pas sans `crossing`, ni ses proportions sans `DIVE_LINE` (`app/src/features/library/dive/DiveLine.tsx`) ; `dive.test.js` compare les trois. Sous la mascotte endormie, le trait est libre.
- **Un motif** : `SEEDS` dans `patterns.mjs`. Le changer change les courbes d'éléments déjà vus.
