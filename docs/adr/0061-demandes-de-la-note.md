# ADR-0061 — Une note peut demander une recherche ou une comparaison ; seul le passage qui demande peut partir

- **Statut** : Accepté
- **Date** : 2026-12-26
- **Amende** : [ADR-0055](0055-complement-web-a-part.md), sur ce qui part vers internet et sur le nombre de recherches par jour, pour les demandes d'une note seulement

## Contexte

La note de capture commande l'analyse ([ADR-0059](0059-note-de-capture-consigne.md)). Le 26 décembre 2026, Ghislain veut aussi qu'elle mette Hippo au travail : « cherche s'il y a mieux en 2026 », « compare avec Parlotte » (RG-158).

Trois décisions d'avant s'y opposent :

- l'ADR-0055 ne laisse partir vers internet aucun mot que seule la note contient. « Mieux en 2026 » n'y passerait jamais ;
- sa consigne écarte toute page qui parle d'autre chose que la fiche, donc toute alternative ;
- la comparaison de l'[ADR-0053](0053-relier-deux-fiches.md) dit si deux fiches parlent de la même chose. Pour deux outils différents, elle répond toujours non.

Un danger est nouveau : une page hostile pourrait demander une recherche à la place de Ghislain, et y faire partir ce que l'IA a lu.

## Décision

- **Une demande n'existe que si le code la trouve dans la note.** L'IA écrit la question ou les mots à retrouver ; le code, sans elle, cherche dans la note le passage qui demande. Sans passage, rien n'est gardé, quoi que l'IA ait écrit. Une phrase recopiée du contenu n'en est pas un.
- **Vers internet, seuls les mots de ce passage peuvent s'ajouter à ce qui partait déjà.** Le reste de la note est traité comme avant : un de ses mots dans la question, et rien ne part. La question envoyée se lit dans la fiche, telle quelle.
- **Deux appels séparés, jamais un seul.** Celui qui cherche sur internet ne voit aucune autre fiche ; celui qui compare n'a aucun outil. Une page ou une fiche piégée ne peut donc pas faire sortir une autre fiche.
- **Une consigne à part pour chacun**, avec ses cas et son essai. Celles du complément web et des éléments liés ne changent pas.
- **La comparaison répond par un tableau**, contrôlé case par case contre sa propre fiche. Une phrase libre laisserait passer un prix prêté au mauvais outil.
- **Les demandes ont leur propre table**, à côté du complément web et des éléments liés. Elles passent avant eux, hors de leurs nombres par jour, sous les mêmes plafonds d'argent (RG-81).
- **Une réponse reste jusqu'à ce que l'utilisateur la retire** ou qu'une autre la remplace. Retirée, elle ne revient pas tant que la note demande avec les mêmes mots.

## Conséquences

- Un prénom écrit dans le passage lui-même, juste après le mot qui demande (« cherche Maud à la gare ») ou sans majuscule, peut partir : seule la consigne de l'IA l'interdit. Ghislain l'a accepté, et lit la question envoyée.
- Une demande écrite sans un des mots connus (« et chez les concurrents ») n'est pas suivie, et rien ne le dit.
- Une page peut détourner la question d'une vraie demande. Au pire, une recherche est perdue ; elle est visible, et se retire.
- Une recherche demandée coûte 0,012 à 0,023 $ : une par jour prend jusqu'à 0,70 $ des 3 $ du web. Une comparaison coûte environ 0,001 $.
- Deux chemins de plus vers l'IA, chacun avec son test obligatoire de RG-12, sur l'élément et sur l'autre fiche.
- Une réponse peut être plus vieille que la note qui l'a demandée : sa date et sa question sont toujours affichées.

## Alternatives écartées

- **Se servir de la question de l'ADR-0055** : ouvrir son filtre l'aurait ouvert aussi aux questions que Hippo pose de lui-même.
- **Montrer la question et attendre un geste avant de chercher** : rien ne partirait sans accord, mais la réponse ne serait jamais prête au réveil. Écarté par Ghislain.
- **Ne laisser partir que des mots du contenu** : presque aucune demande ne partirait.
- **Ranger la réponse dans le complément web** : elle hériterait de ses règles (rien de neuf avant 30 jours, plus jamais après un retrait), et écraserait ce que Hippo avait trouvé de lui-même.
- **Effacer la réponse quand la note ne la demande plus** : pas de bouton à faire, mais une réponse payée serait perdue. Écarté par Ghislain.
- **Croire l'IA seule sur l'existence d'une demande** : une page hostile suffirait.
- **Comparer avec toutes les fiches du sujet en un appel** : moins d'appels, mais plus de chiffres à confondre, et un message trop long.
