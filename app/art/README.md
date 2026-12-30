# Dessins de l'appli

Les sources des dessins de Hippo : la mascotte, la bouteille, la ligne, le fil et le trait d'encre, les vagues, les motifs et l'icône. L'appli n'importe rien d'ici : elle embarque les images de `app/assets/art/` et `app/assets/icon/`, faites à l'avance ([ADR-0056](../../docs/adr/0056-dessins-en-images-preparees.md)).

## Refaire les images

```bash
make art   # sur un Mac : Swift (AppKit) et Node, rien à installer
```

À lancer après tout changement d'un fichier `.svg`, `.mjs` ou `.swift` d'ici, puis committer ensemble les sources, les images et `manifest.json`. Deux passages donnent les mêmes fichiers. La CI ne dessine rien : `manifest.test.js` vérifie que chaque image va avec ses sources, et devient rouge si l'une a changé sans l'autre.

Regarder les images avant de committer : aucun bord coupé, l'œil à sa place, les courbes calmes.

## Ce qu'il y a

| Fichier                                | Rôle                                                                                                                                                                                                                                 |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `mascot/<pose>.svg`                    | Une pose : `awake`, `asleep`, `reading`, `diving`. Un tracé par couleur ; `ink` est la silhouette. L'image de nuit est la même, avec un contour ardoise autour d'`ink`, ajouté par `build.mjs`.                                      |
| `mascot/eyelid.svg`                    | La paupière, posée sur l'œil le temps d'un clignement                                                                                                                                                                                |
| `bottle.svg`                           | La bouteille des dimanches, sur la mer d'Aujourd'hui, en couleurs. `ink` est sa silhouette : l'image de nuit a le même contour ardoise que la mascotte.                                                                              |
| `ink-line.svg`                         | La ligne d'encre : `stroke`, le trait, `below`, ce qui est dessous, et `above`, ce qui est dessus. Trois images.                                                                                                                     |
| `wave.svg`                             | Une vague, pour les trois de la scène d'Aujourd'hui : `water`, l'eau, `edge`, son bord, `lines`, ses lignes fines. Trois images. Elle revient à elle-même tous les 200 points.                                                       |
| `dive-line.svg`                        | La ligne de « Plonger », d'un bord à l'autre de l'écran : la courbe que suit la mascotte (`crossing`, `ui/motion/line.ts`). L'appli l'étire et la retourne.                                                                          |
| `dive-line-end.svg`                    | Sa fin : la même courbe jusqu'au milieu du fond, puis ce qui passe sous la mascotte endormie                                                                                                                                         |
| `ink-thread.svg`                       | Le fil d'encre, entre deux blocs d'Aujourd'hui : la même courbe (`crossing`), dans un intervalle de 72 points. L'appli l'étire et la retourne un bloc sur deux.                                                                      |
| `ink-stroke.svg`                       | Le trait d'encre, sous le titre d'un bloc : des vaguelettes régulières, 70 points sur 9. Son point est posé par l'appli                                                                                                              |
| `wait-wave.svg`, `wait-wave-small.svg` | La houle du signe d'attente, sur un écran entier puis dans une ligne ou un bouton. L'appli y fait courir l'encre (`WaitWave`)                                                                                                        |
| `margin-stroke.svg`                    | Le trait dans la marge de ce que l'utilisateur a écrit, de haut en bas. L'appli l'étire à la hauteur du texte (`MarginStroke`).                                                                                                      |
| `story-thread.svg`                     | Le fil des matins d'une nouvelle suivie : 14 pas de 24 points, un par jour. Il croise son milieu à chaque pas, là où l'appli pose un point (`StoryThread`).                                                                          |
| `patterns.mjs`                         | Les courbes des motifs, calculées à partir d'un nombre                                                                                                                                                                               |
| `icon/*.svg`                           | L'icône (claire, sombre, teintée), 1 024 pixels, et le dessin du lancement, large de 440 points comme le plus large iPhone : 1 320 pixels                                                                                            |
| `render.swift`                         | Dessine un SVG en pixels                                                                                                                                                                                                             |
| `png.mjs`                              | Écrit ces pixels en PNG à palette, deux à quatre fois plus léger, sans différence visible                                                                                                                                            |
| `*.test.js`                            | Comparent les images à l'appli : `manifest` (les sources), `mascot` (la découpe), `eye` (la paupière), `bottle` (les proportions, le tiers sous l'eau), `sea`, `dive`, `thread` et `storyThread` (les courbes), `stroke` (la taille) |
| `build.mjs`                            | Enchaîne le tout ; la taille de chaque image y est écrite, sauf celle des poses qui ondulent (`mascotCut.ts`)                                                                                                                        |

Un dessin d'une seule couleur (lignes, vagues, motifs) est un **masque** : sa couleur ne compte pas, l'appli le teinte.

## Changer

- **Une couleur ou une forme de la mascotte** : son SVG, puis `make art`.
- **Un dessin montré plus grand** : sa hauteur en points dans `build.mjs` (trois pixels par point, deux pour les motifs), ou sa taille dans `mascotCut.ts` pour une pose qui ondule, puis `make art`.
- **D'animal** : les quatre poses dans `mascot/`, `app/src/ui/art/mascotPoses.ts` (proportions, place de l'œil, mouvement) et `mascotCut.ts` (taille des images, découpe du corps), puis `make art`. Rien d'autre ne connaît sa forme.
- **La découpe du corps** : les poses qui ondulent sont onze images, la tête et dix bandes ; `asleep` reste entière. `app/src/ui/art/mascotCut.ts` la dit, à l'appli comme à `build.mjs`. Puis `make art`, qui écrit aussi `mascotPieces.ts` ; enlever à la main les images qui ne servent plus. `mascot.test.js` compare les images à ce que l'appli attend. Découpées, ces poses pèsent 245 Ko au lieu de 184 (25 décembre 2026).
- **La bouteille** : ni ses proportions ni sa taille ne changent sans `BOTTLE` (`app/src/features/today/scene/sceneSizes.ts`). `bottle.test.js` les compare, et vérifie qu'un tiers d'elle est sous l'eau et que rien n'est coupé.
- **Une vague** : `wave.svg`, sans toucher à sa période, à sa hauteur ni à sa ligne sans changer `WAVE` dans `app/src/ui/art/Wave.tsx`. `sea.test.js` compare les deux.
- **La ligne de « Plonger »** : sa courbe ne change pas sans `crossing`, ni ses proportions sans `DIVE_LINE` (`app/src/features/library/dive/DiveLine.tsx`) ; `dive.test.js` compare les trois. Sous la mascotte endormie, le trait est libre.
- **Le fil d'encre** : sa courbe ne change pas sans `crossing`, ni sa taille, son trait et ses deux bouts sans `THREAD` (`app/src/ui/motion/thread.ts`). `thread.test.js` les compare, et vérifie que le petit hippocampe sort tout entier de l'intervalle avant de passer derrière un bloc : à revoir si `SWIMMER` (`app/src/ui/art/ThreadMascot.tsx`) change.
- **Le fil des matins** : ni son nombre de pas ni sa hauteur ne changent sans `STORY_THREAD` (`app/src/ui/art/StoryThread.tsx`). `storyThread.test.js` vérifie que l'encre passe sous chaque point, sans trou ni bord coupé.
- **Le trait d'encre** : sa taille ne change pas sans `STROKE` (`app/src/ui/motion/stroke.ts`). `stroke.test.js` les compare, et vérifie que rien n'est coupé.
- **Le trait de la marge** : sa largeur ne change pas sans `MARGIN_STROKE` (`app/src/ui/motion/stroke.ts`). `stroke.test.js` les compare, et vérifie qu'il n'a ni trou ni bord coupé.
- **Le signe d'attente** : ses deux tailles ne changent pas sans `WAIT_WAVES` (`app/src/ui/art/WaitWave.tsx`). `stroke.test.js` et `WaitWave.test.tsx` les comparent.
- **Un motif** : `SEEDS` dans `patterns.mjs`. Le changer change les courbes d'éléments déjà vus.
