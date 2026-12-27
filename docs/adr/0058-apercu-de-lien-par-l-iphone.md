# ADR-0058 — L'aperçu d'une publication Reddit, fait par l'iPhone et lu par l'IA

- **Statut** : Accepté — s'écarte de l'[ADR-0045](0045-legende-des-reels-sans-compte.md) (se présenter sous le nom d'Hippo), pour Reddit seulement ; complète l'[ADR-0014](0014-extension-de-partage-autonome.md) et l'[ADR-0036](0036-extension-de-partage-swift.md)
- **Date** : 2026-12-26

## Contexte

Hippo, sous son nom, reçoit de Reddit une page de vérification anti-robot, sans texte. Le `robots.txt` de Reddit refuse tous les robots. Reddit a annoncé la fin de ses flux RSS le 13 novembre 2026, la fin des nouvelles demandes d'accès à son API le 31 octobre 2026 et celle de son accès public en mars 2027 ([The Next Web](https://thenextweb.com/news/reddit-rss-feeds-shut-down-old-reddit-ai-scraping), [TechCrunch](https://techcrunch.com/2026/09/30/reddit-is-killing-rss-feeds-ending-public-api-access-because-of-ai-bots/), articles trouvés le 26 décembre 2026).

**Les conditions officielles de Reddit n'ont pas été lues** : ses sites refusent la lecture automatique. Rien ici ne dit que cet usage est permis.

L'iPhone sait faire l'aperçu d'un lien (`LPMetadataProvider`), comme dans Messages. Essais du 26 décembre 2026, sur un Mac :

- pour une seule publication de texte : une image de 1024 × 1024 pixels, avec la communauté, le vrai titre et une dizaine de lignes ;
- sur un serveur local : l'outil s'annonce comme Safari et comme les robots de Facebook et de Twitter (`facebookexternalhit/1.1 Facebot Twitterbot/1.0`). Le nom d'Hippo, mis dans la demande, a été ignoré. Le script de la page n'a pas été exécuté.

Essai du même jour depuis l'extension de partage, sur un iPhone 18 Pro **simulé**, une demande par cas :

| Publication | Délai | Titre rendu | Image |
| --- | --- | --- | --- |
| Texte, adresse longue | 3,6 s | la communauté seule | 1024 × 1024 : communauté, titre exact, votes ; sous un titre court, le début du texte, environ neuf lignes ; sous un titre de huit lignes, rien du texte |
| Image | 3,1 s | la communauté et le titre exact | 1024 × 1024 : l'image presque entière, petits textes lisibles |
| Vidéo | 3,0 s | « Reddit » | 1024 × 576 : une image de la vidéo, sans titre |
| Texte, adresse courte | 3,5 s | comme la longue | comme la longue |

Mémoire : 59 Mo au plus. « Enregistrer » touché 1,7 s après l'ouverture : la feuille s'est fermée avant l'aperçu. L'image d'une publication affichait « 0 commentaires » alors que la page en montrait 621.

## Décision

- Au partage d'une publication Reddit, l'extension demande son aperçu à l'iPhone. La capture part sans l'attendre.
- L'aperçu est gardé comme une image de l'élément, montré dans la fiche, et **lu par l'IA** avec le titre, la communauté et la note de capture. Jamais pour un élément privé.
- L'aperçu fait partie de l'export (RG-91).
- Un essai par partage, jamais de nouvel essai. Reddit seulement.
- Partager de nouveau une publication déjà analysée sans aperçu le lui donne, et la remet une seule fois à l'analyse de la nuit : environ 0,001 $.
- Seule l'image compte. Le titre rendu par l'outil a trois formes, dont « Reddit » : il n'est pas gardé.
- La feuille se ferme comme aujourd'hui. L'extension finit l'aperçu et son envoi sur le temps que le système lui accorde après la fermeture (`performExpiringActivity`, prévu par Apple pour une extension, sans durée publiée). Second essai du 26 décembre 2026, simulé aussi : « Enregistrer » touché aussitôt, l'image est arrivée 1,1 et 1,5 s après la fermeture, une fois avec l'écran d'accueil déjà affiché, et Hippo a répondu ensuite. L'appli d'essai demandait ce temps à l'ouverture de la feuille ; la version livrée le demande une fois l'élément connu, la feuille encore ouverte, pour qu'il ne s'épuise pas pendant qu'on écrit une note. Un vrai iPhone, ou un réseau lent, peut laisser moins de temps : seul l'aperçu est alors perdu, jamais la capture.

Ghislain a décidé le 26 décembre 2026, en sachant que personne ne sait si Reddit l'accepte : la lecture automatique par l'IA, l'outil d'Apple tel qu'il se présente (« Accepter pour Reddit »), l'aperçu dans l'export, et la seconde analyse d'une publication partagée de nouveau. Cette dernière réponse est venue après le premier essai.

## Conséquences

- **L'aperçu n'est pas demandé sous le nom d'Hippo.** Hippo n'obtient rien sous son nom ; il obtient l'aperçu parce que l'outil d'Apple se présente comme un robot de Facebook et de Twitter, et ce nom ne se change pas. C'est l'outil du système, employé tel quel, à la demande de l'utilisateur ; c'est quand même un choix, que l'ADR-0045 écartait. **Ghislain l'a accepté en le sachant, pour Reddit et rien d'autre.**
- Le `robots.txt` de Reddit refuse aussi cet usage si on le lit à la lettre, et un texte de Reddit part à l'IA.
- Reddit peut fermer ces aperçus, ou bloquer l'adresse de la maison ou du téléphone : l'usage normal de Reddit en souffrirait aussi.
- L'iPhone interroge Reddit dès l'ouverture de la feuille de partage : avant « Enregistrer », même si le partage est annulé, et avant l'interrupteur « Privé ». Pour une adresse courte, le NAS demande aussi sa redirection, sous le nom d'Hippo.
- Pour une publication de texte, l'aperçu apporte le titre exact et au mieux le début du texte : la fiche reste en « contenu partiel », et la capture d'écran reste le conseil.
- Un nombre lu dans l'image peut être faux (« 0 commentaires ») : la fiche ne doit pas le donner pour un fait. L'essai payant du 26 décembre 2026 a montré que l'IA le croit : le message le lui dit donc, avec chaque aperçu ([contrat du message](../prompt/system-prompt.md#message-utilisateur--lélément)). Cela n'a pas suffi : une fiche sur trois le croyait encore pour la même publication, au second essai. Ghislain a choisi le 27 décembre 2026 d'**effacer la ligne des votes et des commentaires de la copie envoyée à l'IA**. Hippo la cherche : une ligne fine, seule tout en bas d'une image carrée, sous un grand vide. Si Reddit change la présentation de ses aperçus, il ne la trouve plus et l'image part entière. Cet effacement n'a été essayé que sur des images fictives, dessinées d'après les aperçus vus aux essais. Une image dont la dernière ligne, disposée de même, ne serait pas celle de Reddit la perdrait dans la copie : l'IA ne la lirait pas et la fiche ne la dirait pas. L'image gardée et montrée reste entière.
- Le texte d'un inconnu arrive à l'IA dans une image : c'est du contenu, jamais une consigne, à vérifier par un essai.

## Alternatives écartées

- **La page publique d'intégration, lue par le NAS** : elle a donné tout le texte de la seule publication essayée, sous le nom d'Hippo. Ghislain ne l'a pas retenue. La différence avec l'aperçu n'est pas une permission, que ni l'un ni l'autre n'a : c'est la quantité (le début d'un texte, et non tout) et le geste (un aperçu que l'iPhone fait déjà au partage, et non une lecture par un serveur).
- **L'API officielle et les flux RSS** : fermés, ou en voie de l'être.
- **Un texte lu sur l'iPhone** (Vision) plutôt qu'une image : moins cher encore, mais un chiffre mal lu deviendrait la source de la fiche.
- **Une capture d'écran partagée à la main** : elle marche déjà et reste le conseil donné quand l'aperçu manque.
