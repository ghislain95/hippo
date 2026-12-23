# ADR-0052 — Une catégorie principale, et d'autres catégories autour

- **Statut** : Accepté
- **Date** : 2026-12-22

## Contexte

L'[ADR-0010](0010-categorie-unique-et-tags.md) donnait une seule catégorie à chaque élément, et l'[ADR-0042](0042-categories-sans-profondeur-maximale.md) a gardé ce choix : avec plusieurs catégories, « chaque élément apparaît partout, les catégories perdent leur sens ». Les tags devaient porter les liens entre domaines.

À l'usage, cela ne suffit pas. « L'IA pour automatiser son infra » est rangé dans IA, et Ghislain ne le retrouve pas en parcourant Infra : un tag se cherche, une catégorie se parcourt. Il a décidé le 22 décembre 2026 : trois catégories au plus proposées par l'IA, dont une principale, son premier choix ; autant qu'il veut quand c'est lui qui les ajoute.

## Décision

- Un élément a une **catégorie principale**, celle de son sujet principal. Elle seule donne ce qui demande une seule réponse : la couleur, l'icône, le chemin et le dossier d'export.
- Il peut être aussi dans d'autres catégories, dites **secondaires**. On le retrouve en parcourant ou en filtrant chacune, où sa ligne montre toujours sa catégorie principale.
- **Pas de secondaire sans principale** : « À trier » veut toujours dire « sans catégorie ».
- **L'utilisateur en ajoute autant qu'il veut.** Le serveur en prend 51 au plus, la principale comprise : une borne technique, que personne ne devrait rencontrer. L'IA en propose trois au plus en tout, la principale comprise (change `analysis-prompt-13`).
- **Un élément compte une fois** par catégorie, celles qui sont au-dessus comprises : jamais deux fois dans Tech parce qu'il est dans Dev et dans IA.
- **La principale reste `items.category_id` ; les secondaires vont dans une table à part**, `item_categories`. Aucune ligne existante n'est réécrite.
- **Une seule correction manuelle pour l'ensemble** : changer la principale ou une secondaire verrouille la catégorie de l'élément (RG-60).

Cette décision remplace **seulement** « une seule catégorie par élément » de l'ADR-0010. Les tags transversaux restent.

## Conséquences

- La somme des compteurs des catégories peut dépasser le nombre d'éléments.
- Une catégorie qui n'est que secondaire pour un élément n'est pas vide : elle ne se supprime pas, elle se fusionne (RG-74).
- La fusion réunit : un élément qui était dans la source et dans la cible n'y est plus qu'une fois.
- Les compteurs de l'appli ne sont plus une somme des sous-catégories : ils comptent des éléments distincts.
- L'appli envoie toujours la principale et les secondaires ensemble : une écriture hors ligne remplacée ne laisse rien de l'ancienne.
- Risque accepté : des catégories qui se remplissent trop. À la main, c'est le choix de l'utilisateur ; pour l'IA, le jeu de test comptera les secondaires inattendues.

## Alternatives écartées

- **Garder une seule catégorie, et mieux se servir des tags** : c'était l'ADR-0010 ; un tag ne se parcourt pas comme un rayon.
- **Des catégories toutes égales** : il faudrait choisir à chaque affichage une couleur, un chemin et un dossier d'export.
- **Une seule table pour la principale et les secondaires**, avec un drapeau : toutes les lectures, l'index et le verrou changeraient, et rien dans la base n'empêcherait deux principales.
- **Deux secondaires au plus pour tous** (première version de l'étude) : écartée par Ghislain, qui veut en ajouter librement.
- **Interdire une secondaire au-dessus ou au-dessous de la principale** : une règle de plus à expliquer, sans gain une fois que les compteurs comptent des éléments distincts.
