# Décisions d'architecture (ADR)

Chaque décision structurante du projet, avec son contexte et les alternatives écartées. Format et règles : [ADR-0001](0001-enregistrer-les-decisions.md).

**Pour les agents** : avant de modifier une partie du système, lire les ADR qui la concernent. Ne jamais contredire un ADR accepté sans proposer un nouvel ADR qui le remplace.

| N° | Décision | Statut | Concerne |
| --- | --- | --- | --- |
| [0001](0001-enregistrer-les-decisions.md) | Enregistrer les décisions d'architecture | Accepté | Projet |
| [0002](0002-monorepo.md) | Un seul dépôt (monorepo) | Accepté, visibilité amendée par 0027 | Projet |
| [0003](0003-backend-go.md) | Backend en Go, sans framework web | Accepté | Backend |
| [0004](0004-sqlite.md) | SQLite comme base de données | Accepté | Backend |
| [0005](0005-haiku-batch.md) | Analyse par Claude Haiku, en batch de nuit | Accepté, édition du matin amendée par 0044 | IA |
| [0006](0006-sortie-structuree.md) | Sortie structurée forcée et validée | Accepté | IA |
| [0007](0007-fiche-json-source-de-verite.md) | La fiche JSON est la source de vérité, le Markdown est généré | Accepté | Données |
| [0008](0008-extraction-et-reanalyse.md) | Extraction locale et conservation du contenu original | Accepté, YouTube amendé par 0037, vidéo d'un reel par 0047, couverture et images d'un reel par 0050, image d'une page par 0054 | Backend, IA |
| [0009](0009-ia-propose-utilisateur-dispose.md) | Classement : l'IA propose, l'utilisateur dispose | Accepté | Métier, IA |
| [0010](0010-categorie-unique-et-tags.md) | Une seule catégorie par élément, deux niveaux, des tags | Accepté, limite de deux niveaux remplacée par 0042, catégorie unique par 0052 | Métier |
| [0011](0011-types-de-contenu-et-templates.md) | Types de contenu avec une fiche et un template dédiés | Accepté | Métier, appli |
| [0012](0012-appli-expo.md) | Appli mobile en Expo (React Native) | Accepté, précisé par 0036 et 0051 | Appli |
| [0013](0013-distribution-ios-gratuite.md) | Distribution iOS avec un compte Apple gratuit et SideStore | Accepté, confirmé par E1 | Appli |
| [0014](0014-extension-de-partage-autonome.md) | Extension de partage autonome | Accepté, confirmé par E1, précisé par 0036 | Appli |
| [0015](0015-reseau-tailscale.md) | Accès réseau par Tailscale, en HTTPS, sans port ouvert | Accepté | Infra |
| [0016](0016-authentification-token.md) | Authentification par token d'API statique | Accepté | Backend |
| [0017](0017-contrat-openapi.md) | Contrat d'API OpenAPI comme source de vérité | Accepté, précisé par 0031 et 0035 | Backend, appli |
| [0018](0018-lecture-hors-ligne.md) | Lecture hors ligne par cache local synchronisé | Accepté, synchronisation précisée par 0035 | Appli, backend |
| [0019](0019-deploiement-docker-nas.md) | Déploiement Docker Compose sur le NAS | Accepté, visibilité de l'image amendée par 0027, limite mémoire amendée par 0038, mise à jour amendée par 0040 | Infra |
| [0020](0020-sauvegardes.md) | Sauvegardes locale et externe chiffrée | Accepté, copie externe remplacée par 0039 | Infra |
| [0021](0021-garde-fous-couts.md) | Garde-fous de coût de l'IA | Accepté, édition du matin amendée par 0044, complété par 0047 ; budget par défaut et part du web amendés par [0055](0055-complement-web-a-part.md) | IA, backend |
| [0022](0022-preparation-multi-utilisateur.md) | Préparer le multi-utilisateur dès le modèle de données | Accepté | Données |
| [0023](0023-option-prive.md) | Option « Privé » : jamais envoyé à l'IA | Accepté, complété par 0047 | Métier, IA |
| [0024](0024-recherche.md) | Recherche plein texte en V1, sémantique en V1.5 | Accepté | Backend |
| [0025](0025-reels-instagram.md) | Reels Instagram : lien en V1, extraction en V1.5 | Remplacé par 0045 | Backend |
| [0026](0026-langues-doc-et-code.md) | Documentation en français, code en anglais | Accepté | Projet |
| [0027](0027-depot-public.md) | Dépôt et image publics | Accepté | Projet, infra |
| [0028](0028-langues-du-developpement.md) | Langues des artefacts de développement | Accepté | Projet |
| [0029](0029-workflow-git-autonome.md) | Workflow git autonome des agents | Accepté, moment de la fusion amendé par 0034 | Projet |
| [0030](0030-outillage-qualite.md) | Outillage de qualité | Accepté | Projet |
| [0031](0031-generation-depuis-les-contrats.md) | Génération de code depuis les contrats | Accepté, précisé par 0035 | Backend, appli |
| [0032](0032-migrations-goose.md) | Migrations SQLite avec goose | Accepté | Backend |
| [0033](0033-strategie-de-test.md) | Stratégie de test : Go standard et jest-expo | Accepté | Projet |
| [0034](0034-auto-merge-github.md) | Fusion différée par l'auto-merge de GitHub | Accepté | Projet |
| [0035](0035-contrat-identifiants-et-synchronisation.md) | Contrat d'API : fiches générées, identifiants et synchronisation | Accepté | Backend, appli |
| [0036](0036-extension-de-partage-swift.md) | Extension de partage native en Swift | Accepté | Appli |
| [0037](0037-youtube-sans-transcription.md) | Vidéos YouTube sans transcription en V1 | Accepté, outil de la transcription à choisir de nouveau depuis 0045 | Backend |
| [0038](0038-limite-memoire-384-mo.md) | Limite mémoire du conteneur à 384 Mo | Accepté | Infra |
| [0039](0039-sauvegardes-sur-le-nas.md) | Sauvegardes sur le NAS, sans copie externe | Accepté | Infra, backend |
| [0040](0040-mise-a-jour-automatique-de-nuit.md) | Mise à jour automatique de nuit sur le NAS | Accepté | Infra |
| [0041](0041-articles-de-veille-a-part.md) | Les articles de veille sont à part des éléments | Accepté, ce qui reste d'un article supprimé amendé par 0048 | Données, métier |
| [0042](0042-categories-sans-profondeur-maximale.md) | Des catégories sans profondeur maximale | Accepté | Métier |
| [0043](0043-haiku-5-5.md) | Analyse par Claude Haiku 5.5 | Accepté | IA |
| [0044](0044-edition-en-appels-directs.md) | L'édition est rédigée par des appels directs le matin, sous son propre plafond | Accepté | IA, backend |
| [0045](0045-legende-des-reels-sans-compte.md) | Reels Instagram : la légende, sans compte | Accepté, outil de la voix choisi par 0047 | Backend |
| [0046](0046-choix-de-veille-a-l-utilisateur.md) | Les choix de veille appartiennent à l'utilisateur, le catalogue les propose | Accepté | Données, métier, IA |
| [0047](0047-voix-des-reels-par-voxtral.md) | La voix des reels, transcrite par Voxtral | Accepté, complété par 0050 | IA, backend |
| [0048](0048-copie-des-nouvelles-suivies.md) | Une nouvelle suivie garde sa propre copie de ce que les éditions en ont dit | Accepté | Données, métier |
| [0049](0049-widget-de-l-edition-autonome.md) | Le widget de l'édition lit le serveur lui-même, sans App Group | Accepté | Appli, iOS |
| [0050](0050-images-des-reels.md) | Les images des reels : décodées sur le NAS en Go, choisies et lues par le modèle d'analyse | Accepté, amendé par 0054 | IA, backend |
| [0051](0051-reanimated-et-gesture-handler.md) | Reanimated et Gesture Handler pour le mouvement et les gestes | Accepté, complété par 0056 | Appli |
| [0052](0052-categories-secondaires.md) | Une catégorie principale, et d'autres catégories autour | Accepté | Données, métier |
| [0053](0053-relier-deux-fiches.md) | Relier deux fiches par une phrase, sans en réécrire aucune | Accepté | IA, données |
| [0054](0054-couverture-d-un-element.md) | La couverture d'un élément : une petite copie de l'image de sa page | Accepté | Données, backend, appli |
| [0055](0055-complement-web-a-part.md) | Compléter une fiche par une recherche sur internet, à part | Accepté, amende 0021, amendé par 0061 | IA, données |
| [0056](0056-dessins-en-images-preparees.md) | Les dessins de l'appli sont des images préparées à l'avance | Accepté | Appli |
| [0057](0057-barres-flottantes-en-verre.md) | Une seule barre en bas, en verre, et les onglets s'effacent pour lire ou trier | Accepté | Appli |
| [0058](0058-apercu-de-lien-par-l-iphone.md) | L'aperçu d'une publication Reddit, fait par l'iPhone et lu par l'IA | Accepté | Capture, IA, données |
| [0059](0059-note-de-capture-consigne.md) | La note de capture commande l'analyse, le contenu jamais | Accepté | IA, données |
| [0060](0060-ecrire-par-dessus-l-ia.md) | Ce que l'utilisateur écrit dans une fiche se pose par-dessus le texte de l'IA, jamais à sa place | Accepté, complète 0007 | Données, IA, appli |
| [0061](0061-demandes-de-la-note.md) | Une note peut demander une recherche ou une comparaison ; seul le passage qui demande peut partir | Accepté, amende 0055 | IA, données |
| [0062](0062-passages-poses-a-la-lecture.md) | Les passages de l'utilisateur se posent sur la fiche à la lecture, retrouvés par les mots de Hippo | Accepté, complète 0060 | Données, IA, appli |
