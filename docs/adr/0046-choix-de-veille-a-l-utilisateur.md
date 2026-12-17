# ADR-0046 — Les choix de veille appartiennent à l'utilisateur, le catalogue les propose

- **Statut** : Accepté
- **Date** : 2026-12-17
- **Amende** : [ADR-0044](0044-edition-en-appels-directs.md), pour le plafond des éditions seulement

## Contexte

Jusqu'ici, les sources de la veille étaient une liste dans le code, et les sujets suivis un texte de la consigne de l'IA. À chaque démarrage, Hippo remettait la base d'accord avec cette liste : ajouter, corriger ou couper une source demandait une PR.

L'utilisateur choisit maintenant ses thèmes et ses sources dans l'appli ([RG-126 et RG-127](../metier.md#veille)). Deux écrivains touchent donc aux mêmes lignes : lui, à tout moment, et la mise à jour de nuit, qui apporte un nouveau code. Une mise à jour ne doit défaire aucun de ses choix, mais doit pouvoir réparer l'adresse d'un flux qui a déménagé.

Plus de thèmes, c'est aussi plus d'articles à trier. Un mois de matins chargés coûterait environ 1,15 $ avec tous les thèmes proposés, au-dessus du plafond de 1 $.

Décidé avec Ghislain le 17 décembre 2026.

## Décision

- **Les thèmes, leurs mots, leurs liens et les sources coupées vivent dans la base.** C'est elle qui dit ce qui est lu et trié.
- **Le catalogue, dans le code, propose.** Il donne une seule fois les thèmes et les sources de départ ; ce qui s'y ajoute ensuite n'est que proposé dans l'appli.
- **Le catalogue ne corrige que les faits d'une source** : son nom, son média, sa langue et son site ; son adresse aussi, sauf si l'utilisateur l'a changée. Il peut la mettre en lien seul, jamais lui retirer cette marque.
- **Plafond des éditions à 1,50 $ par mois**, toujours une constante du code, toujours pris dans le budget de 5 $.

## Conséquences

- Ajouter une source au code ne la donne à personne : chacun la trouve dans l'appli, proposée.
- Une source retirée du catalogue reste à ceux qui l'ont. La couper pour tous demanderait une migration.
- Un média qui accepterait l'IA plus tard resterait en lien seul tant que l'utilisateur ne redonne pas son adresse.
- Une demande de tri a une taille maximale, et tous les thèmes réunis la dépassent : les sources y entrent alors chacune à leur tour, et le reste est compté dans les logs. Le coût n'augmente donc pas sans fin avec les thèmes.
- Les captures gardent au moins 3,50 $ des 5 $ du mois.
- Inconvénient assumé : l'ancien service ne sait pas lire la nouvelle base. Revenir en arrière demande la sauvegarde faite avant la mise à jour (RG-98).

## Alternatives écartées

- **Poser une copie des choix sur la liste du code à chaque démarrage** : deux vérités à réunir dans chaque requête.
- **Écrire tout le catalogue dans la base, éteint** : une soixantaine de lignes jamais choisies, à cacher partout, et rien ne distinguerait « coupée » de « jamais prise ».
- **Garder une empreinte de la dernière liste appliquée**, pour deviner ce que l'utilisateur a changé : l'adresse est le seul fait que les deux écrivent, une marque suffit.
- **Garder le plafond à 1 $** : avec plus de thèmes, les derniers jours du mois n'auraient que des titres.
