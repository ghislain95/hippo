# ADR-0054 — La couverture d'un élément : une petite copie de l'image de sa page

- **Statut** : Accepté — amende l'[ADR-0008](0008-extraction-et-reanalyse.md) (l'image d'une page, et la page redemandée une fois pour elle) et l'[ADR-0050](0050-images-des-reels.md) (la couverture d'un reel est gardée)
- **Date** : 2026-12-22

## Contexte

Un élément n'a qu'un titre et une icône : rien ne distingue deux liens d'un coup d'œil. RG-23 parle depuis le début d'une image d'aperçu, jamais récupérée. L'[ADR-0050](0050-images-des-reels.md) a écrit « seul le texte est gardé, jamais une image », parce que Ghislain ne voulait pas d'un stockage encombré par les images tirées des vidéos.

Le 22 décembre 2026, Ghislain décide de garder l'image de la page, ou la couverture du reel, comme image de l'élément. Sans image trouvée, Hippo n'insiste pas.

Trois contraintes pèsent. Rien d'un élément privé ne part à l'IA (RG-12), or tout ce qui est dans la table `assets` part avec son élément à l'analyse et dans l'export. Le conteneur a 384 Mo ([ADR-0038](0038-limite-memoire-384-mo.md)). L'image vient d'un site quelconque : elle se traite comme une page hostile.

## Décision

- **Une image par lien, prise une fois** : celle que la page déjà lue annonce (`og:image`, sinon `twitter:image`), la couverture donnée par Instagram, la vignette d'une vidéo YouTube. Elle est demandée juste après l'écriture de l'extraction, qui ne l'attend jamais.
- **Une seule petite copie, faite par Hippo** : JPEG, 800 pixels de long au plus, 300 Kio au plus, sans métadonnées, décodée dans le processus enfant qui copie déjà les images. L'original n'est jamais gardé. Une copie de moins de 200 pixels de côté est jugée inutile et jetée.
- **Une table à part, `item_covers`**, et non `assets` : ni l'analyse ni l'export ne la lisent, et aucun lecteur d'un élément n'en reçoit le chemin du fichier.
- **La même politique réseau que les pages** : aucune adresse locale, `https`, 5 s, 8 Mio, ni cookie ni référent.
- **Les liens déjà là sont rattrapés doucement** : 20 par nuit au plus, dont 5 chez Instagram, sans IA, une fois chacun, pour leur couverture seulement.
- **L'appli les affiche avec l'`Image` de React Native et le cache du système**, comme les images capturées ([ADR-0018](0018-lecture-hors-ligne.md)).

Ce qui ne change pas dans l'ADR-0050 : les images tirées de la vidéo d'un reel, ses planches et la vidéo ne sont jamais gardées.

## Conséquences

- Aucun coût d'IA. Une requête de plus par lien capturé ; 40 par nuit au plus pendant le rattrapage, redirections à part.
- L'hébergeur de l'image, souvent un autre site que celui de la page, voit une demande du NAS, éléments privés compris. Rien sur l'utilisateur ne l'accompagne.
- Environ 60 Mo pour 1 000 liens (estimation), 300 Mo au pire, et autant dans les sauvegardes, qui partagent les fichiers inchangés.
- Une image générique, comme le logo d'un site, est gardée si elle est assez grande.
- Hors ligne, seules les couvertures déjà vues s'affichent, tant qu'iOS les garde : Hippo ne règle pas la taille de ce cache et ne charge rien d'avance.
- Une couverture n'est jamais rafraîchie : une page qui change d'image garde l'ancienne.

## Alternatives écartées

- **La ranger dans `assets`**, comme prévu à l'origine : il aurait fallu l'exclure à la main de l'analyse et de l'export ; un oubli enverrait une image privée à l'IA.
- **Garder l'adresse et laisser l'iPhone la charger** : rien à stocker, mais chaque affichage dirait à un site ce que Ghislain regarde, et l'image disparaîtrait avec la page.
- **Garder l'original** : jusqu'à 8 Mio par lien, pour une vignette.
- **Ne rien faire pour les liens déjà là** : plus simple, mais la bibliothèque existante resterait sans images.
- **`expo-image`** : un vrai cache réglable, un chargement d'avance et un fondu, mais une dépendance de plus avant de savoir ce que demandera la direction artistique. À proposer à ce moment-là si elle en a besoin.
- **Un cache de fichiers à nous dans l'appli** : environ 150 lignes et une éviction à entretenir, pour refaire ce que fait `expo-image`.
