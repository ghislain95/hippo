# ADR-0050 — Les images des reels : décodées sur le NAS en Go, choisies et lues par le modèle d'analyse

- **Statut** : Accepté — complète l'[ADR-0047](0047-voix-des-reels-par-voxtral.md) (une vidéo pour la voix et l'écran) ; amende l'[ADR-0008](0008-extraction-et-reanalyse.md) (la couverture et les images d'un reel) ; amendé par l'[ADR-0054](0054-couverture-d-un-element.md) (la couverture d'un reel est gardée comme image de l'élément)
- **Date** : 2026-12-20

## Contexte

La fiche d'un reel doit être complète même quand l'information est seulement montrée (Ghislain, 17 décembre 2026). La voix est lue depuis l'[ADR-0047](0047-voix-des-reels-par-voxtral.md) ; reste ce qui est écrit ou montré à l'écran : une adresse d'installation et des commandes, les titres d'un fichier, les étapes d'une recette sans parole.

Lire l'écran demande deux choses : décoder la vidéo H.264 en images, et les faire lire par un modèle qui voit. Les deux se font hors d'un navigateur, sur un NAS d'un cœur utile et de 384 Mo pour tout le conteneur ([ADR-0038](0038-limite-memoire-384-mo.md)), devant des vidéos qu'il faut tenir pour hostiles.

Mesures, toutes faites hors du dépôt sur les quatorze reels de la liste d'essai :

- **Décodeur `gen2brain/h264` v0.1.3**, en Go pur, compilé avec `noasm` : douze vraies vidéos décodées sans erreur sur le Mac, 5 à 10 s chacune, moins de 33 Mo, image égale à celle de ffmpeg. **Sur le NAS** (Pentium Gold 8505, un cœur, 128 Mio, une image par seconde gardée en JPEG, 20 décembre 2026) : 124 s de vidéo en 15,9 s et 47 s en 11,7 s, 30 Mo au plus ; avec l'assembleur, 10,3 s et 8,4 s. Une vidéo de cinq minutes prend 40 à 75 s selon le débit.
- **Lecture de 12 images régulières par Claude Haiku 5.5** (essai 1, 19 décembre 2026) : deux des sept fiches incomplètes deviennent utilisables (l'adresse exacte, les 11 commandes et la ligne de commande d'un reel de développeur ; 9 étapes justes d'une recette en musique). Aucune quantité ni aucun ingrédient inventé dans les neuf fiches, témoins compris.
- **Choix des images** (essai 2) : Haiku voit d'abord des planches de vignettes 144 × 256 numérotées, une par seconde, 48 par planche, puis lit jusqu'à 16 images en 720 × 1280. Il trouve les 11 commandes là où 12 images régulières en trouvent 10, et des titres qu'elles manquent. Repérage 0,0005 à 0,001 $ en 1,8 à 4,7 s ; lecture 0,0014 à 0,0027 $ en 2,8 à 8,3 s.
- **Réflexion coupée** : la réflexion de Haiku 5.5, active par défaut, a vidé quatre réponses plafonnées à 1 500 tokens. Avec `thinking: disabled`, aucune réponse vide en 48 appels, la lecture aussi exacte.
- **Filtre par l'IA** (essai 3) : demander à Haiku s'il faut regarder l'écran donne « oui » sur 9 reels sur 12, et « non » sur la recette en musique, celle qui y gagne le plus.
- Coût des trois essais : 0,184 $.

## Décision

- **Chaque reel public qui a une vidéo est regardé**, une fois, juste avant son analyse, à partir de la vidéo téléchargée pour la voix : un seul téléchargement, puis tout est effacé. Sans vidéo, sa couverture seule est lue. Aussi sans clé Mistral ; jamais sans clé Anthropic.
- **Le décodage se fait sur le NAS, en Go**, avec `gen2brain/h264` et `gen2brain/demux`, dans un processus enfant du même binaire (`hippo grab-frames`), comme la copie du son : un fil, 1080 × 1920 pixels au plus, 160 Mio, 60 s, une image par seconde sur 5 minutes au plus. Après 45 s de décodage, il garde ce qu'il a vu.
- **Sans assembleur** : tout le binaire est compilé avec `noasm`, et une compilation sans ce drapeau échoue. Go vérifie chaque accès des lignes qui lisent une vidéo hostile.
- **Le modèle d'analyse choisit puis lit**, en deux appels directs à Claude Haiku 5.5, réflexion coupée : des planches de vignettes numérotées, puis 16 images au plus en 720 × 1280, ou toutes jusqu'à 16. Il rend ce qui est **écrit à l'écran**, mot pour mot, et ce qui est **montré**, une phrase par image.
- **Rien sur Ghislain n'accompagne les images** : ni légende, ni transcription, ni adresse, ni note. Les images envoyées sont réencodées par Hippo, sans métadonnées ; jamais la vidéo.
- **Seul le texte est gardé**, jamais une image : les images vivent dans des fichiers temporaires sans nom.
- **Dans le budget** : le coût le plus élevé de chaque appel est réservé avant son départ, dans la transaction qui relit le caractère privé de l'élément (RG-12, RG-81).
- Si le décodage ou un appel échoue, l'analyse se fait sur ce que l'élément a.

## Conséquences

- Des images de reels publics, visages compris, partent chez Anthropic, qui ne garde ni la demande ni la réponse par défaut. Mistral ne reçoit toujours que le son.
- Environ 0,003 $ de plus par reel : 0,10 $ par mois pour 30 reels, 0,35 $ pour 100. Le plus élevé réservé est d'environ 0,009 $ par reel.
- Une analyse immédiate d'un reel peut durer jusqu'à 6 min 15 s au pire (3 min pour le reel, 3 pour l'appel, 15 s de marge), contre 4 ; en pratique 20 à 30 s de plus.
- Deux dépendances jeunes, d'un seul auteur ; leur interface est petite, ffmpeg peut les remplacer. Le README de `gen2brain/h264` rappelle que le décodeur ne donne aucun droit sur les brevets H.264 : l'usage d'Hippo est personnel et non commercial, comme le serait celui de ffmpeg.
- `noasm` retire aussi l'assembleur du décodeur HEIC déjà utilisé (`gen2brain/h265`). Mesuré sur le NAS le 21 décembre 2026 : une photo de 48 Mpx se copie en 4,0 s, contre 4,5 s avec assembleur.
- Le décodage est 1,5 fois plus lent sans assembleur ; un reel à la fois long et chargé n'est lu que sur son début : au pire mesuré sur le NAS, 150 s en 720 × 1280 et 69 s en 1080 × 1920. Un vrai reel de 124 s est lu en entier, en 16 s.
- La vidéo et la couverture sont téléchargées au moment de l'analyse : l'exception à l'[ADR-0008](0008-extraction-et-reanalyse.md) ouverte par l'ADR-0047 couvre désormais la voix et l'écran.
- Le texte lu à l'écran peut contenir des erreurs de lecture : une quantité vue seulement à l'écran porte « vu à l'écran », une adresse lue reste un texte, et le texte se lit dans l'appli.

## Alternatives écartées

- **ffmpeg** : 134 Mo, ou une compilation à entretenir, et un programme en C devant des vidéos hostiles, que la garde mémoire d'un processus enfant en Go ne borne pas. Il reste le remplaçant si le décodeur Go échoue.
- **Gemini, qui lit le MP4 entier** : plus de décodeur sur le NAS, mais une deuxième clé, un deuxième compteur de budget, un nouveau chemin de données à surveiller (RG-12, RG-92), une qualité jamais mesurée sur ces reels, et des prix qui doublent au 1er janvier 2027. Les images et le son partiraient ensemble.
- **Un OCR ou un modèle de vision local** : un second conteneur trop lourd pour le NAS, et rien de « montré ». Un prototype de détection du texte en Go (contours) a raté l'encadré du reel de développeur.
- **Laisser l'IA décider s'il faut regarder** : elle dit oui presque toujours et non là où l'écran apporte le plus (essai 3). Lire tous les reels coûte à peine plus et demande une analyse de moins.
- **Des images régulières, sans repérage** : moins chères (0,0019 $ par reel), mais elles ont manqué une commande et des titres (essai 2).
- **Toutes les images à une par seconde** : environ 0,008 $ par reel, et au-delà de 80 images, le prix par token de Haiku 5.5 est multiplié par cinq.
- **Garder les images** : Ghislain ne veut pas de stockage pollué ; le texte suffit pour la fiche et sa vérification.
