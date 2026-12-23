# ADR-0053 — Relier deux fiches par une phrase, sans en réécrire aucune

- **Statut** : Accepté — précise les « éléments liés » annoncés par l'[ADR-0010](0010-categorie-unique-et-tags.md) et l'[ADR-0024](0024-recherche.md)
- **Date** : 2026-12-22

## Contexte

Un contenu gardé en décembre donne souvent la commande, la date ou le prix qui manquait à une fiche de mars. Rien ne le dit : un tag réunit cinquante éléments sans dire lequel complète lequel.

L'ADR-0010 comptait sur les tags pour trouver les éléments liés, l'ADR-0024 sur des vecteurs calculés sur le NAS, en V1.5. Les deux disent « proche », pas « la même chose », ni ce que l'un apporte à l'autre.

Le 22 décembre 2026, Ghislain décide : relier les deux fiches, sans réécrire l'ancienne. Depuis le change `analysis-prompt-13`, chaque analyse garde un à trois sujets, des noms propres que deux contenus sur la même chose devraient partager.

Comparer deux fiches, c'est envoyer deux éléments à l'IA. C'est nouveau pour RG-12 : il suffit que l'un des deux soit privé pour que rien ne doive partir.

## Décision

- **Un lien est une phrase** : ce que la fiche la plus récente apporte de plus que l'ancienne, écrite par l'IA, montrée des deux côtés. Pas de phrase, pas de lien.
- **Aucune fiche n'est réécrite.** Le lien vit à part, dans la table `related_items`, une ligne par paire, dans l'ordre de capture. Statut, position de lecture et revue ne bougent pas.
- **Hippo trouve, l'IA confirme.** Les candidats viennent des sujets, du titre et des tags, en une requête sans IA. Claude Haiku lit ensuite la paire, trois paires au plus par analyse, dit si elles parlent de la même chose, et écrit la phrase. Dans le doute, rien.
- **Un appel direct par paire, dans le suivi des analyses**, toutes les 15 minutes, hors de « Analyser maintenant » : 40 par jour au plus, sous le budget (RG-81), avec le coût le plus élevé réservé avant le départ.
- **Les deux éléments sont relus dans la transaction qui réserve le coût**, puis avant d'écrire la réponse. Un élément qui devient privé ou qui est supprimé perd ses liens dans la même écriture : la phrase est effacée, pas cachée.
- **Une phrase qui cite un chiffre absent de la fiche la plus récente est abandonnée** par un contrôle sans IA.
- **Un lien retiré par l'utilisateur ne revient jamais.**

La recherche par le sens et ses vecteurs restent en V1.5, comme l'ADR-0024 le dit.

## Conséquences

- Environ 0,33 $ par mois pour 600 éléments (estimation du 23 décembre 2026, avec la version 2 de la consigne), environ 0,81 $ à 40 comparaisons chaque jour, et plus si les fiches sont très longues : seul le budget du mois borne la dépense (RG-81).
- Un chemin de plus vers l'IA, avec son propre test obligatoire de RG-12.
- Le lien arrive jusqu'à 15 minutes après l'analyse.
- Deux noms différents pour un même sujet donnent un lien manqué. C'est voulu : le silence coûte moins que le bruit.
- Une affirmation fausse mais sans chiffre passe le contrôle. L'appli dit que l'IA a écrit la phrase, et la source est à un geste.
- La bibliothèque existante n'est pas parcourue : une ancienne fiche est reliée quand un nouvel élément la rejoint.
- Le prompt d'analyse et les schémas de fiches ne changent pas ; la comparaison a son prompt et son essai à elle.

## Alternatives écartées

- **Compléter ou réécrire l'ancienne fiche** : écarté par Ghislain. Deux sources mélangées (RG-37), une position de lecture perdue (RG-62), et le texte d'un élément supprimé ou devenu privé qui resterait dans un autre.
- **Relier sans IA, par sujet commun** : gratuit, mais sans rien dire de l'intérêt du lien ; deux restaurants de Lille seraient reliés.
- **Des vecteurs** : un modèle à faire tourner sur le NAS pour mesurer une proximité, alors qu'il faut savoir si c'est la même chose.
- **Un batch**, à moitié prix : 16 centimes de moins par mois, contre un second cycle d'envoi, de suivi et de reprise, et des heures entre la relecture de « Privé » et la réponse.
- **Dans l'analyse elle-même** : les sujets n'existent pas avant la réponse, une autre fiche à côté du contenu invite l'IA à les mélanger, et tout le jeu de test serait à repayer.
- **Cacher le lien d'un élément privé au lieu de l'effacer** : chaque lecture devrait y penser ; un oubli le montrerait ou l'exporterait.
