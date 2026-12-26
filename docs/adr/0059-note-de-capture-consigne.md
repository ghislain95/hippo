# ADR-0059 — La note de capture commande l'analyse, le contenu jamais

- **Statut** : Accepté
- **Date** : 2026-12-26

## Contexte

La note de capture partait à l'IA comme un indice d'intention. Elle aidait à ranger, et rien ne disait si elle avait servi.

Le 25 décembre 2026, Ghislain décide qu'elle est une consigne (RG-155) : écarter un sujet, insister sur un autre, ajouter ce qu'il sait déjà. Ce qui est écarté tient en une ligne et ne revient pas par la seconde passe. Ce qu'il ajoute est marqué « Noté par toi ». Seule sa note commande, jamais un texte trouvé dans le contenu.

Trois tensions :

- la fiche ne dit que ce que dit sa source (RG-37), et l'ajout ne vient pas d'elle ;
- un contenu technique ne perd rien (RG-41), et la consigne demande justement d'en perdre une partie ;
- une page pouvait imiter les balises du message, fermer son bloc et écrire une fausse note. Sans conséquence pour un indice, grave pour une consigne.

## Décision

- **Deux membres dans l'enveloppe de la réponse**, à côté de la fiche : `note_left_out` (ce que la note a fait écarter) et `note_added` (ce qu'elle ajoute). Deux textes, toujours écrits, avant le titre et la fiche. Les huit formats de fiche ne changent pas.
- **Le corps de la fiche ne vient que du contenu.** Un fait que seule la note donne va dans `note_added`. Une seule exception, inchangée : une adresse écrite dans la note peut toujours être un lien de la fiche (RG-37).
- **Des gardes sans IA, qui ne rejettent jamais une réponse payée.** Sans note de capture, les deux textes sont vidés. L'ajout n'est gardé que si la note, telle qu'elle est au moment d'écrire, le dit : tous ses chiffres, aucune autre adresse, la moitié de ses mots au moins. La ligne « laissé de côté » est toujours gardée, coupée si elle est longue : l'utilisateur doit savoir qu'il manque quelque chose.
- **La seconde passe est prévenue et contrôlée.** Elle reçoit le sujet écarté, et une seconde fiche qui le nomme de nouveau est refusée.
- **Une page ne peut plus écrire une balise du message.** Partout sauf dans la note de capture, la marque `‹page:` remplace le `<` d'une balise du message et précède le nom d'une ligne qui dit un choix de l'utilisateur, où qu'il soit ; Hippo la retire de la réponse avant tout contrôle : le code d'une fiche reste celui de sa source.
- **La consigne joue à l'analyse.** Les deux textes changent avec elle. Une seule exception : un ajout que la note, modifiée, ne dit plus est retiré aussitôt.

## Conséquences

- Prompt version 14, enveloppe version 3, deux colonnes sur `items`, deux membres de plus dans le contrat. Un batch parti avant la mise à jour est renvoyé et payé deux fois : mettre à jour le NAS sans batch en cours.
- Aucun appel de plus. Les chiffres d'un sujet écarté peuvent lancer une seconde passe qui n'ajoute rien, environ 0,003 $ (estimation).
- Hippo ne voit pas une consigne mal comprise, ni un sujet écarté sans être nommé : seul le jeu de test le mesure. Le recours est une nouvelle analyse, l'original étant toujours là.
- Une seconde fiche juste peut être refusée parce qu'elle contient un mot courant du sujet écarté (« prix »).
- « Noté par toi » en tête est une phrase de l'IA tirée de la note. La note elle-même reste lisible en entier, plus bas.
- Un texte que la feuille de partage a mis dans la note (RG-01) compte comme écrit par l'utilisateur, puisqu'il l'a vu avant l'envoi.

## Alternatives écartées

- **Deux sections dans chaque fiche** : huit formats, huit affichages et huit exports à changer, et l'ajout mêlé à ce que dit la source.
- **Afficher la note telle quelle en tête, sans IA** : c'est souvent une consigne (« sans le bootcamp »), qui ne veut rien dire dans une fiche.
- **Rejeter la réponse quand l'ajout ne vient pas de la note** : une fiche complète et payée perdue pour un complément (RG-35).
- **Retirer le sujet du contenu avant l'envoi** : aucun code ne sait où un sujet commence et finit.
- **Pas de seconde passe quand un sujet est écarté** : les autres faits manquants seraient perdus.
- **Remplacer tous les `<` du contenu** : le code de chaque page technique serait altéré (RG-41).
- **Garder la note comme un indice et la dire seulement au prompt** : rien ne montrerait ce qui a été écarté, et une page pourrait toujours l'imiter.
