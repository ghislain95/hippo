# ADR-0051 — Reanimated et Gesture Handler pour le mouvement et les gestes

- **Statut** : Accepté — précise l'[ADR-0012](0012-appli-expo.md), qui prévoyait Reanimated ; complété par l'[ADR-0056](0056-dessins-en-images-preparees.md) pour le dessin décoratif
- **Date** : 2026-12-22

## Contexte

Ghislain a validé la refonte visuelle de l'appli le 22 décembre 2026 : des contrôles qui répondent au doigt, des écrans qui bougent avec le défilement, des cartes que l'on lance. Il a accepté les dépendances du même coup.

Jusqu'ici, l'appli bougeait avec `Animated` de React Native. Il suffit à une flèche qui tourne ou à un message qui monte. Mais un geste y est suivi par le fil JavaScript, qui peut être occupé (synchronisation, lecture de la copie).

`react-native-reanimated`, `react-native-gesture-handler` et `react-native-worklets` étaient déjà compilés dans l'appli, tirés par `expo-router`, mais interdits d'import : une version suivante d'`expo-router` pouvait les retirer.

## Décision

- Les trois paquets deviennent des **dépendances déclarées**, aux versions que le SDK Expo donne (`npx expo install`).
- **Reanimated** fait bouger ce qui est nouveau : pression, entrée, défilement suivi. **Gesture Handler** suivra les nouveaux gestes. **Worklets** est ce que Reanimated exige ; on ne l'importe que pour revenir du fil de l'interface au JavaScript.
- Les courbes, les durées et les briques vivent dans **`app/src/ui/motion/`**, avec le mouvement réduit dans chacune ; un écran les utilise, il n'invente pas les siennes.
- Les trois paquets sont permis dans `ui/` et les fonctionnalités, refusés dans les routes, `api/` et `features/offline/` (ESLint).
- Ce qui marche avec `Animated` reste : le glissement d'une ligne, « Organiser », la flèche, le message. On ne le réécrit que si un écran refait le demande.
- **Le dessin décoratif est hors de cette décision.** Skia (`@shopify/react-native-skia`) est accepté par Ghislain depuis le 22 décembre 2026 ; son ADR viendra avec la direction artistique, quand on saura quoi dessiner. Il n'est pas installé.

## Conséquences

- Le mouvement tourne sur le fil de l'interface : il reste fluide quand le JavaScript travaille.
- **Partie native et partie JavaScript doivent être de la même version** : changer celle d'un des trois demande de recompiler et de réinstaller l'appli. C'est déjà le cas de ce change (Worklets 0.13.0 → 0.13.3, Gesture Handler 3.4.0 → 3.3.0).
- La taille de l'appli ne devrait pas changer, les modules y étant déjà : à mesurer à la prochaine compilation.
- Deux façons d'animer cohabitent, le temps que les écrans soient refaits.
- Les tests ont besoin des mocks et du résolveur livrés par les paquets ; les briques, elles, se testent sur le vrai moteur ([`testing.md`](../dev/testing.md)).
- Reanimated change vite (une version majeure en 2025) : ses API ne sont utilisées en direct que là où `ui/motion/` ne suffit pas.

## Alternatives écartées

- **`Animated` et le système de répondeurs seuls** : aucune dépendance, mais chaque geste passe par le JavaScript, et une carte lancée avec sa vitesse serait à écrire à la main.
- **Une surcouche (Moti)** : une dépendance de plus au-dessus de Reanimated, pour une syntaxe que ses transitions CSS donnent déjà.
- **Des modules natifs en Swift** : le plus fluide, mais du code natif à maintenir pour chaque écran, que Ghislain ne pourrait pas relire aussi facilement.
- **Lottie** : lit des animations dessinées ailleurs, ne suit ni un doigt ni un défilement.
