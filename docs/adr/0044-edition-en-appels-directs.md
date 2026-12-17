# ADR-0044 — L'édition est rédigée par des appels directs le matin, sous son propre plafond

- **Statut** : Accepté
- **Date** : 2026-12-16
- **Amende** : [ADR-0005](0005-haiku-batch.md) et [ADR-0021](0021-garde-fous-couts.md), pour l'édition du matin seulement
- **Amendé par** : [ADR-0046](0046-choix-de-veille-a-l-utilisateur.md) : plafond de 1,50 $ par mois

## Contexte

L'édition du matin est faite après le relevé de 5 h et doit être prête au petit-déjeuner ([RG-114](../metier.md#veille)). L'IA y travaille en deux passes : elle trie les articles, puis elle rédige les événements choisis. La seconde attend la réponse de la première.

L'[ADR-0005](0005-haiku-batch.md) envoie tout en batch, à moitié prix. Mais un batch n'a pas d'heure garantie : il peut durer jusqu'à 24 heures. L'[ADR-0021](0021-garde-fous-couts.md) compte une dépense une fois la réponse reçue. Or l'édition part seule chaque matin et recommence quand l'IA ne répond pas : un appel facturé sans réponse ne doit pas échapper au compte.

Décidé avec Ghislain le 15 décembre 2026 : Claude Haiku 5.5 en appels directs le matin, 1 $ par mois au plus, pris dans le budget de 5 $, et rien d'un média qui refuse la lecture à la demande par l'IA.

## Décision

- **Appels directs**, au plein tarif : un tri et une rédaction pour chaque section, quatre demandes par jour.
- **Modèle et prix dans le code**, à part de ceux des captures : `ANALYSIS_MODEL` et ses prix ne changent rien à l'édition.
- **Plafond de 1 $ par mois**, dans le code aussi. Le coût le plus élevé possible d'un appel est réservé dans la base avant son départ, puis remplacé par le vrai. Les limites sont dans [RG-121](../metier.md#veille).
- **L'édition des titres sert de repli** ([RG-116](../metier.md#veille)) : un matin sans IA est un matin normal, pas une erreur.
- **Le `robots.txt` est relu pour chaque page avant chaque édition**, sur le site de la page et non sur celui du flux : un agrégateur annonce des pages de nombreux sites.

## Conséquences

- L'édition paie le plein tarif : environ 0,90 $ par mois si chaque matin est aussi chargé que le plus chargé de l'essai du 16 décembre 2026, et 1 $ au plus, par le plafond. Un premier calcul donnait 0,60 $ : il sous-estimait la réflexion de l'IA.
- Changer le modèle de l'édition, ses prix ou son plafond demande une PR.
- Un média qui refuse l'IA disparaît des textes le jour même ; ses titres et ses liens restent.
- Un appel sans réponse garde son coût le plus élevé dans le compte du mois. Des matins de panne peuvent donc user le plafond sans rien donner.
- Plafond atteint, les éditions n'ont que des titres jusqu'au 1er du mois suivant.
- Inconvénient assumé : le contrôle est plus strict que la norme ([RFC 9309](https://www.rfc-editor.org/rfc/rfc9309.html)), qui permet tout quand un site répond 401 ou 403. Un site en panne à 5 h n'a que ses titres ce jour-là.

## Alternatives écartées

- **Deux batchs dans la nuit** : moitié prix, mais deux attentes sans heure garantie, et sans les articles du relevé de 5 h.
- **Une seule demande pour les deux sections** : elle dépasserait la taille au-delà de laquelle le prix est multiplié par 5, et une réponse inutilisable priverait de texte toute l'édition.
- **Le plafond dans une variable d'environnement** : une variable nouvelle sans valeur sur le NAS bloquerait la mise à jour de nuit (RG-99).
- **Le verrou de l'analyse immédiate** (RG-33) : une analyse en cours retarderait l'édition. Les deux ne partagent que la dépense du mois.
