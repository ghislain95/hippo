# ADR-0056 — Les dessins de l'appli sont des images préparées à l'avance

- **Statut** : Accepté — complète l'[ADR-0051](0051-reanimated-et-gesture-handler.md), qui laissait le dessin décoratif à la direction artistique
- **Date** : 2026-12-24

## Contexte

La direction artistique donne à l'appli une mascotte en quatre poses, une ligne d'encre qui termine une surface de couleur, et des courbes propres à chaque élément sans image. Les écrans suivants y ajoutent une mer teintée par l'heure, une plongée au défilement et un fil qui se dessine.

Ghislain a accepté Skia le 22 décembre 2026 : une permission, pas une obligation. Il demande une appli qui épargne la batterie. Un dessin peut être présent des dizaines de fois dans une liste, et tout doit marcher hors ligne.

Trois voies conviennent au SDK 58 d'Expo : Skia, `react-native-svg`, ou des images faites à l'avance à partir des tracés.

## Décision

- Les dessins sont **des images PNG faites une fois, à partir de tracés vectoriels gardés dans le dépôt**, et embarquées dans l'appli.
- Un dessin d'une seule couleur est un **masque**, teinté à l'affichage par une couleur du thème ou d'une catégorie. La mascotte garde ses couleurs.
- Ce qui bouge est **un déplacement, une échelle, une rotation ou une opacité**, par Reanimated. Aucun dessin n'est recalculé pendant qu'il bouge.
- Les sources et le script vivent dans `app/art/`, les images dans `app/assets/`. `make art` refait les images, à la main, sur un Mac. Un test vérifie que les images et leurs sources vont ensemble.
- Les dégradés viennent de React Native, sans paquet.
- **Skia n'est pas installé.** Il reste accepté : un dessin que cette voie ne sait pas faire (une forme qui change sous le doigt, un trait qui se dessine le long d'une boucle, un effet de lumière) rouvre la question par un nouvel ADR, avec ce dessin comme raison.

## Conséquences

- Aucune dépendance ni partie native de plus, et des tests qui voient une image comme une autre.
- Le poids reste sous 2 Mo, contre environ 6 Mo pour Skia seul.
- Dans une liste, toutes les lignes partagent les mêmes images ; l'iPhone n'a qu'à les poser et les teinter.
- **La netteté se choisit d'avance** : montrer un dessin plus grand que prévu demande de le refaire.
- **Changer une couleur de la mascotte** demande de refaire ses images. Les masques, eux, suivent le thème.
- Refaire les images demande un Mac ; la CI vérifie seulement qu'elles correspondent à leurs sources.
- Les motifs des éléments sont des fenêtres sur quatre grands dessins, pas des courbes calculées pour chacun : deux éléments peuvent se ressembler.
- Changer de mascotte se fait en un seul endroit : ses tracés et le fichier qui décrit ses poses.

## Alternatives écartées

- **Skia** (`@shopify/react-native-skia` 2.14.0, la version du SDK 58) : sait tout faire. Mais une surface de dessin par ligne de liste, un rendu à chaque image tant que quelque chose bouge, environ 6 Mo, un environnement de test à part, et un paquet dont la suite est déjà sortie sous un autre nom, donc une migration à prévoir. Trop pour des dessins qui ne changent pas de forme.
- **`react-native-svg`** : net à toute taille, et des courbes vraiment propres à chaque élément. Mais une dépendance native de plus, un dessin recalculé pour chaque ligne qui apparaît, et tout le dessin refait quand un tracé bouge.
- **Des vues React Native seules** (bordures, rotations) : aucune image, mais ni la mascotte ni une courbe à main levée ne s'y dessinent.
- **Lottie** : déjà écarté par l'ADR-0051 ; ne suit pas un défilement.
