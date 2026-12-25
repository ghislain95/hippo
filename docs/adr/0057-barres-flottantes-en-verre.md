# ADR-0057 — Une seule barre en bas, en verre, et les onglets s'effacent pour lire ou trier

- **Statut** : Accepté
- **Date** : 2026-12-25

## Contexte

Depuis iOS 26, la barre d'onglets est un verre qui flotte : le contenu passe dessous et sur ses côtés. Hippo posait au-dessus d'elle des bandes opaques, avec ses propres boutons. Le contenu disparaissait sous la bande, puis réapparaissait à côté du verre. Deux barres s'empilaient.

Apple réserve la barre d'onglets à la navigation, et déconseille de poser du verre sur du verre.

## Décision

- **La barre d'onglets n'est montrée que là où l'on navigue.** Une fiche, la revue et un événement de l'édition la cachent, par la propriété `hidden` de `NativeTabs`, qui ne remonte pas les écrans.
- **Une seule barre flotte à sa place**, avec les actions de l'écran, sur un fondu vers la couleur de la page. Plus aucune bande opaque.
- **Elle est en verre d'iOS, par `expo-glass-effect`**, dépendance déclarée et acceptée par Ghislain le 25 décembre 2026. Le module était déjà compilé dans l'appli par `expo-router`. Un seul fichier l'importe ; sans le verre, une surface pleine le remplace.
- Une action principale par barre, pleine, à l'encre. Le reste est en verre.

## Conséquences

- Changer d'onglet depuis une fiche demande de revenir en arrière d'abord. Ghislain l'a choisi en le sachant.
- Un écran nouveau où l'on lit ou trie demande la place des onglets par un seul hook, et pose ses actions dans la même barre.
- La version d'`expo-glass-effect` suit celle du SDK ; en changer demande de recompiler l'appli.
- Le verre ne se voit ni dans les tests ni sur un iPhone d'avant iOS 26 : la surface de repli doit rester lisible seule.

## Alternatives écartées

- **Garder les onglets partout et monter les actions dans la page** : plus classique, mais moins de place pour lire, et les boutons de la revue s'éloignent du pouce.
- **Une barre en verre au-dessus de celle d'iOS** : deux verres l'un sur l'autre, ce que montre déjà le défaut d'aujourd'hui.
- **`BottomAccessory`**, l'accessoire de la barre d'onglets : fait pour ce qui dure d'un écran à l'autre, comme la musique, pas pour les actions d'un écran.
- **`expo-blur`** : une dépendance de plus, pour un flou qui n'est pas la matière des barres voisines.
