# ADR-0062 — Les passages de l'utilisateur se posent sur la fiche à la lecture, retrouvés par les mots de Hippo

- **Statut** : Accepté
- **Date** : 2026-12-28
- **Complète** : [ADR-0060](0060-ecrire-par-dessus-l-ia.md), dont la décision ne change pas

## Contexte

L'utilisateur modifie, annote, retire et ajoute des passages d'une fiche (RG-164). L'ADR-0060 dit que ses mots sont rangés à côté de la fiche de l'IA, jamais dedans. Reste à dire où un passage se place, et qui le calcule.

Or la fiche bouge sous lui : une réanalyse la remplace, une seconde passe y insère des lignes sans changer sa date d'analyse (RG-39), et un iPhone sans réseau écrit sur une fiche que le NAS n'a plus. Et beaucoup de choses la lisent : l'écran, le sommaire, « Pas à pas », les portions, la liste de courses, la recherche des deux côtés, l'export, et les envois à l'IA.

## Décision

- **Un petit enregistrement par geste** (modifié, annoté, ajouté, retiré), dans une colonne JSON de l'élément. Il porte la date de l'analyse, l'endroit, **les mots que Hippo y avait écrits**, et ceux de l'utilisateur.
- **Sa place se calcule à chaque lecture**, elle n'est jamais déplacée en base : il est dans la fiche si l'analyse est la même et si les mots de Hippo y sont encore, à cet endroit ou ailleurs dans la même liste ; sinon il est sous « Noté par toi » (RG-165).
- **Une seule fonction par langage** pose les passages sur la fiche, une en Go, une en TypeScript, prouvées sur les mêmes cas. Elle rend une fiche au même format : tout ce qui sait lire une fiche lit celle de l'utilisateur sans rien savoir des passages.
- **La fiche de l'IA et son texte cherchable ne changent jamais.** Ce qui part à l'IA continue de les lire. Le texte cherché, lui, est dans une colonne à part, qu'aucun envoi ne lit.
- **Le serveur répond la fiche de l'IA et les enregistrements**, pas le résultat : l'appli doit de toute façon le calculer sans réseau.

## Conséquences

- Remettre le texte de Hippo, c'est effacer un enregistrement.
- Une réanalyse et une seconde passe n'ont rien à déplacer, et une modification arrivée trop tard n'est jamais refusée ni posée sur le mauvais passage.
- La même règle existe en deux langages : la changer demande de changer les cas partagés, puis les deux fonctions.
- Toute nouvelle lecture de la fiche doit choisir : la version de l'utilisateur pour montrer, celle de l'IA pour envoyer. La relecture le vérifie.
- Une seconde passe qui réécrit un passage modifié entre-temps fait descendre les mots de l'utilisateur. C'est rare, et rien n'est perdu.

## Alternatives écartées

- **Garder la fiche entière de l'utilisateur** : deux iPhone s'écraseraient, et une seconde passe serait à fusionner.
- **Se fier à l'endroit seul** (« étape 3 ») : une ligne insérée mettrait ses mots sur la mauvaise étape.
- **Se fier aux mots seuls, sans la date** : après une réanalyse, certains passages resteraient en place et d'autres non, ce que Ghislain n'a pas voulu.
- **Une table des passages** : aucune requête ne les filtre, et chaque lecture d'un élément aurait une jointure de plus.
- **Répondre la fiche déjà composée** : l'appli ne saurait plus montrer une modification faite sans réseau, ni remettre le texte de Hippo.
