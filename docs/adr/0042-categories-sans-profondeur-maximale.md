# ADR-0042 — Des catégories sans profondeur maximale

- **Statut** : Accepté
- **Date** : 2026-12-16

## Contexte

L'[ADR-0010](0010-categorie-unique-et-tags.md) limitait les catégories à deux niveaux, par crainte d'une arborescence trop profonde pour un téléphone. Il laissait ce point ouvert.

À l'usage, Ghislain veut réunir Dev, IA, Infra & DevOps et Actu tech sous une seule catégorie, « Tech ». Leurs sous-catégories passent alors au troisième niveau. Il veut aussi ranger et reranger ses catégories librement, sans buter sur une limite.

## Décision

- L'arbre des catégories n'a **aucune profondeur maximale** pour l'utilisateur ([RG-51](../metier.md#classement)). Une catégorie se range sous n'importe quelle autre, sauf sous elle-même ou sous une de ses sous-catégories.
- Déplacer une catégorie emporte toutes ses sous-catégories. Ses éléments ne sont pas réécrits.
- L'IA range à n'importe quel niveau. Ce qu'elle peut **proposer** reste borné, par une règle à part ([RG-55](../metier.md#classement)).
- Cette décision remplace **seulement** la limite de deux niveaux de l'ADR-0010. Une seule catégorie par élément et des tags transversaux : ces deux choix restent.

## Conséquences

- Aucune migration : `parent_id` acceptait déjà toute profondeur.
- Le refus d'une boucle devient une vraie vérification. Avant, la limite de deux niveaux l'empêchait à elle seule.
- Tout parcours de l'arbre doit se terminer, même sur une boucle : la copie de l'iPhone peut en contenir une entre deux pages de synchronisation.
- Compteurs, filtres, couleurs héritées et fusions valent à tous les niveaux. Une fusion réunit les sous-catégories de même nom niveau après niveau.
- Inconvénient assumé : rien n'empêche un arbre trop profond. À l'écran, le retrait cesse de grandir après le cinquième niveau, et les chemins s'allongent.
- Inconvénient assumé : une version du serveur ou de l'appli d'avant cette décision ne montre pas le troisième niveau. Les données restent intactes.

## Alternatives écartées

- **Des tags à la place du troisième niveau** : il faudrait réécrire chaque élément des sous-catégories concernées, puis les supprimer, et seule une sauvegarde permettrait de revenir en arrière. Un élément porte cinq tags au plus (RG-58) : un élément déjà plein en perdrait un. Un tag est transversal et ne donne pas une place unique.
- **Relever la limite à trois niveaux** : le même travail dans le code, puisque tout doit déjà parcourir l'arbre. La même demande reviendrait au niveau suivant.
- **Une limite réglable** : un réglage de plus, sans besoin.
- **Plusieurs catégories par élément** : toujours écarté, pour les raisons de l'ADR-0010.
