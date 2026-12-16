# Hippo — Document métier

Ce document décrit **ce que fait Hippo et selon quelles règles**, indépendamment de la technique. Il fait foi pour le comportement attendu : si le code et ce document divergent, l'un des deux est faux, et on tranche ici.

- Les termes en **gras** sont définis dans le [glossaire](glossary.md). On n'emploie pas de synonyme.
- Les règles sont numérotées (`RG-xx`) pour être citées dans la [backlog](backlog.md), les tests et les revues de code. Un numéro n'est jamais réutilisé ; une règle supprimée est barrée, pas renumérotée.
- Le *comment* technique est dans la [spec V1](spec-v1.md) et les [ADR](adr/README.md).

## 1. Vision

### Le problème

Ghislain croise chaque jour des choses qu'il veut retenir : un article sur une nouveauté de Java, un reel Instagram avec une astuce ménage, un resto à tester à Lille, un outil d'IA à essayer. Elles sont éparpillées entre Safari, Instagram, des newsletters et des captures d'écran, et finissent oubliées. Les newsletters par mail ne sont pas lues. Les gestionnaires de favoris stockent sans ranger ni résumer.

### La réponse

Hippo est un **deuxième cerveau** personnel :

1. **Capturer en un geste**, depuis n'importe quelle appli de l'iPhone.
2. **Laisser l'IA ranger et résumer pendant la nuit**, dans une forme adaptée à chaque contenu.
3. **Retrouver en quelques secondes**, et lire confortablement, même hors ligne.
4. *(V2)* **Se tenir au courant** grâce à une édition du matin : l'actualité générale, puis les sujets suivis.

Le nom vient de l'hippocampe, la zone du cerveau qui enregistre les souvenirs de la journée et les consolide, en grande partie pendant le sommeil. C'est exactement le rythme de l'appli : on capture le jour, Hippo range la nuit.

### Principes directeurs

Ces principes servent à trancher quand une règle ne couvre pas un cas.

| Principe | Ce que ça veut dire concrètement |
| --- | --- |
| **Ne rien perdre** | Sur le contenu technique, une information utile manquante est un bug. Le contenu original est conservé pour pouvoir réanalyser. |
| **L'IA propose, l'utilisateur dispose** | L'IA range et peut proposer du nouveau, mais ne modifie ni ne supprime jamais ce que l'utilisateur a créé ou corrigé. |
| **Zéro friction à la capture** | Capturer prend moins de 5 secondes et ne demande aucune décision. Tout le reste peut attendre. |
| **Rien de bloquant** | Sauter la revue, ne pas lire l'édition du matin, être hors ligne : l'appli continue de fonctionner. |
| **Pas de remplissage** | Aucun quota de contenu. Une fiche courte pour un contenu court, une édition vide un jour calme. |
| **Coût maîtrisé** | Chaque appel à l'IA a un coût prévisible, plafonné, et visible. |
| **Données chez soi** | Les données vivent sur le NAS de l'utilisateur, sont exportables à tout moment dans un format ouvert. |

## 2. Utilisateur et usages

**Un seul utilisateur en V1** : Ghislain, développeur back-end depuis 5 ans, curieux de beaucoup de domaines. L'appli n'est pas un outil de dev : elle couvre toute sa vie (dev, IA, infra et DevOps, actualité, maison, cuisine, plantes, jeux vidéo, voyages et sorties).

### Scénarios clés de la V1

1. **Capturer au vol.** Dans Instagram, Ghislain voit un reel avec une astuce pour détartrer une douche. Partager → Hippo → (note facultative) → Enregistrer. Trois secondes, il revient à Instagram.
2. **Capturer une capture d'écran.** Il fait une capture d'une recette affichée dans une story. Partager → Hippo. La nuit, l'IA lit l'image et en fait une fiche recette.
3. **Noter une idée.** Dans l'appli, écran Capture, il dicte avec le clavier iOS une idée entendue en réunion.
4. **La revue du matin.** Au café, il ouvre l'écran Revue : 6 éléments rangés pendant la nuit, dont un dans une catégorie proposée « Infra › Kubernetes ». Il accepte la catégorie, corrige un tag, c'est fini.
5. **Retrouver.** Trois semaines plus tard, il cherche « détartrer » : la fiche astuce apparaît, avec ses étapes.
6. **Lire.** Il ouvre un article technique sauvegardé, lit la moitié dans le métro sans réseau, et reprend le soir au même endroit.

## 3. Périmètre

| Version | Contenu |
| --- | --- |
| **V1 — Capture** | Capture de liens, images et notes ; extraction ; analyse de nuit ; 7 types de contenu ; catégories et types proposés ; revue ; lecture avec position ; recherche plein texte ; hors ligne ; export Markdown. |
| **V1.5 — Recherche** | Recherche sémantique, éléments liés, extraction des reels Instagram, transcription des vidéos YouTube, découpage des contenus très longs, mémo vocal transcrit. |
| **V2 — Veille** | Sujets suivis, sources, édition du matin, actualité générale, importance, regroupement, surlignage. |
| **V3 — Boucle** | Avis de pertinence, questions de révision, badge « peut-être obsolète », serveur MCP. |
| **Plus tard** | Questions posées à la base, suggestions de sujets, radar techno, widget iOS. |

Le détail par fonctionnalité est dans la [spec V1](spec-v1.md#périmètre).

### Non-objectifs

- **Pas un lecteur RSS** : la V2 trie et résume, elle ne montre pas tout ce qui sort.
- **Pas un outil de prise de notes** : pas d'éditeur riche, pas de liens entre notes à la main. Une note est une capture comme une autre.
- **Pas de collaboration** : pas de partage, pas de multi-utilisateur en V1 (mais le modèle de données le prépare, voir RG-90).
- **Pas de lecture de vidéos dans l'appli** : on ouvre l'original.

## 4. Cycle de vie d'un élément

Un élément a deux statuts **indépendants** : son **statut de traitement** (où il en est dans le pipeline) et son **statut de lecture** (où en est l'utilisateur).

### Statut de traitement

```mermaid
stateDiagram-v2
    [*] --> queued : capture
    queued --> extracted : extraction (réussie ou repli)
    extracted --> submitted : envoi dans le batch de la nuit
    extracted --> analyzed : analyse immédiate
    failed --> analyzed : analyse immédiate
    analyzed --> analyzed : réanalyse immédiate
    extracted --> extracted : analyse immédiate invalide (tentatives < 3), ou coupée une première fois
    extracted --> failed : analyse immédiate invalide (3e tentative) ou coupée deux fois
    failed --> extracted : analyse immédiate invalide, ou coupée une première fois
    failed --> failed : analyse immédiate coupée d'un élément déjà retenté
    analyzed --> extracted : réanalyse immédiate invalide ou coupée, fiche gardée
    extracted --> analyzed : coché Privé, réanalyse en file annulée
    submitted --> analyzed : résultat valide
    submitted --> extracted : erreur, tentatives < 3
    submitted --> extracted : coché Privé avant le départ du batch
    submitted --> analyzed : coché Privé avant le départ, réanalyse annulée
    submitted --> analyzed : élément devenu privé avec une fiche, remis en file (réponse invalide ou coupée, batch refusé, en échec ou fermé), réanalyse annulée
    submitted --> extracted : batch refusé par le service, sans tentative comptée
    submitted --> extracted : requête expirée ou annulée, sans résultat lisible, batch indisponible ou autre version d'enveloppe, sans tentative comptée
    submitted --> failed : erreur, 3e tentative
    failed --> extracted : « Relancer »
    analyzed --> extracted : « Relancer »
    analyzed --> [*]
```

- Un **élément privé** s'arrête à `extracted` : il n'est jamais soumis à l'IA (RG-12).
- Une réponse de l'IA **coupée** par son plafond de sortie ramène l'élément à `extracted` pour une seule nouvelle tentative avec un plafond doublé, puis à `failed` si elle est encore coupée (RG-36).
- Un élément `extracted` qui a déjà une fiche est une **réanalyse en file** : sa fiche reste affichée en attendant la nouvelle (RG-36). Coché Privé, il revient à `analyzed` avec cette fiche (RG-14).

### Statut de lecture

```mermaid
stateDiagram-v2
    [*] --> to_read : création
    to_read --> in_progress : ouverture de la fiche (position enregistrée)
    in_progress --> read : fin de la fiche atteinte, ou geste « marquer lu »
    to_read --> read : fin de la fiche atteinte, ou geste « marquer lu »
    read --> read : position enregistrée, ou geste « marquer lu » (date de première lecture gardée)
    read --> to_read : geste « marquer non lu » (position remise à zéro)
    in_progress --> to_read : geste « marquer non lu » (position remise à zéro)
```

## 5. Règles métier

### Capture

- **RG-01** — Une capture crée un élément de forme `link`, `image` ou `note`. Elle est acceptée et confirmée immédiatement ; aucune analyse n'a lieu pendant la capture. Depuis l'extension de partage, un partage crée un seul élément. Sa forme suit cet ordre : une URL `http` ou `https`, sinon une image, sinon un texte. Un texte qui, une fois nettoyé (RG-09), n'est qu'une URL `http` ou `https` compte comme une URL. Un texte partagé avec une URL ou une image n'est pas perdu : il pré-remplit la note de capture, sans l'URL elle-même, et reste modifiable avant l'envoi. Un texte seul devient le texte d'une note, modifiable avant l'envoi. *(Précisée le 13 novembre 2026 avec Ghislain.)*
- **RG-02** — Une capture `link` doit contenir une URL `http` ou `https` valide. Une capture `note` doit contenir un texte non vide. Une capture `image` doit contenir une image d'un format courant (JPEG, PNG, HEIC, WebP) de 20 Mo maximum.
- **RG-03** — Une **note de capture** est facultative pour toutes les formes. Elle est transmise à l'IA comme indice d'intention.
- **RG-04** — **Doublons.** Si l'**URL normalisée** d'une capture correspond à un élément existant du même utilisateur, aucun nouvel élément n'est créé : l'élément existant est renvoyé. Si la nouvelle capture porte une note, celle-ci est ajoutée à la suite de la note existante, après une ligne vide, précédée de la date du jour à l'heure de Paris (`2026-10-27 — à tester`) ; si l'élément n'a pas encore de note, la nouvelle note devient sa note, sans date. Une note identique à une note déjà présente n'est pas ajoutée une seconde fois. Les images et les notes ne sont jamais considérées comme des doublons. *(Format de la note précisé le 27 octobre 2026.)*
- **RG-05** — **Normalisation d'URL** : schéma et hôte en minuscules, fragment (`#…`) retiré, paramètres de tracking retirés (`utm_*`, `fbclid`, `gclid`, `igsh`, `si`, `ref`), slash final retiré, paramètres restants triés. L'URL d'origine est conservée telle quelle pour l'ouverture.
- **RG-06** — Une capture faite **hors ligne** depuis l'appli est mise en attente sur le téléphone et envoyée automatiquement au retour du réseau. Depuis l'extension de partage, une capture hors ligne échoue avec un message clair et la possibilité de copier le lien. Dans l'appli, toute capture, en ligne comme hors ligne, est d'abord gardée sur le téléphone, puis envoyée ; elle reste visible comme **capture à envoyer** jusqu'à ce que l'élément arrive. Une capture que le serveur refuse n'est pas perdue : elle reste sur le téléphone, marquée refusée avec la raison donnée par le serveur, jusqu'à ce que l'utilisateur la retire, et son lien ou son texte peut être copié. Une capture pas encore envoyée peut aussi être retirée. L'image d'une capture à envoyer attend hors des sauvegardes de l'iPhone (RG-92) : si iOS l'efface faute de place, la capture est perdue et l'appli le dit ; l'original reste dans la photothèque. Si iOS vide tout le dossier où attendent les captures, liens et notes compris, elles sont toutes perdues sans que l'appli puisse le dire. Comme les modifications en attente (RG-102), les captures pas encore envoyées sont perdues si l'appli est reconstruite avec un autre token ou un autre serveur : une capture ne part jamais sous un autre compte (RG-90). *(Précisée les 8 et 15 décembre 2026 avec Ghislain : la capture dans l'appli, son refus, son image, le changement de token, la perte que l'appli ne peut pas dire.)*
- **RG-07** — **Capture ambiguë.** Une capture qui contient à la fois une URL et une note, ou une note et une note de capture, est refusée : la forme de l'élément doit être sans ambiguïté. *(Ajoutée le 25 octobre 2026.)*
- **RG-08** — **Capture rejouée.** Une capture peut porter un identifiant choisi par l'appareil qui l'envoie. Si cet identifiant a déjà servi pour une capture du même utilisateur, aucun nouvel élément n'est créé : l'élément existant est renvoyé. Une capture mise en attente hors ligne (RG-06) et rejouée deux fois ne crée donc jamais de doublon, même pour une note ou une image. Si l'élément a été supprimé entre-temps (RG-79), la capture rejouée crée un nouvel élément ; l'élément supprimé reste supprimé. *(Ajoutée le 25 octobre 2026. Précisée le 2 décembre 2026 avec Ghislain : une capture rejouée après la suppression de son élément crée un nouvel élément.)*
- **RG-09** — **Nettoyage de capture.** Les espaces et retours à la ligne autour de l'URL, du texte d'une note et de la note de capture sont retirés avant toute vérification ; ceux de l'intérieur sont conservés. Une note de capture vide après ce nettoyage est considérée comme absente ; le texte d'une note vide après ce nettoyage est refusé comme une note vide (RG-02). Ce nettoyage vaut aussi quand l'utilisateur modifie la note de capture ou le texte d'une note après la capture : une note de capture vidée est effacée ; le texte d'une note ne peut pas être vidé. *(Ajoutée le 27 octobre 2026, étendue au texte d'une note le même jour. Précisée le 2 décembre 2026 avec Ghislain : la modification après la capture.)*

### Élément privé

- **RG-10** — L'option **Privé** est proposée à chaque capture, **décochée par défaut**.
- **RG-11** — Un élément privé est stocké, cherchable et lisible comme les autres.
- **RG-12** — Un élément privé n'est **jamais** envoyé à l'IA : ni dans le batch, ni en analyse immédiate. Aucune exception, y compris en cas d'erreur de configuration.
- **RG-13** — Un élément privé n'a pas de fiche générée et apparaît dans **À trier** jusqu'à ce que l'utilisateur lui donne une catégorie. Exception : un élément coché Privé après le départ de son batch, ou pendant son analyse immédiate, garde le résultat de cet envoi, fiche et classement compris (RG-14). *(Précisée le 7 novembre 2026 avec Ghislain. Précisée le 30 novembre 2026 avec Ghislain : un élément coché Privé pendant son analyse immédiate.)*
- **RG-14** — Décocher « Privé » sur un élément existant le remet dans la file d'analyse s'il n'a pas encore de fiche. Un élément déjà analysé garde sa fiche, sans réanalyse : la réanalyse se demande à la main. Un élément en échec attend « Relancer » (RG-35) ou une analyse immédiate (RG-33). Cocher « Privé » sur un élément déjà analysé conserve sa fiche mais empêche toute réanalyse : coché Privé alors qu'il attend sa réanalyse dans la file, il en sort et revient à son état analysé, avec sa fiche ; le décocher ensuite ne le remet pas en file. Un élément déjà parti dans le batch de la nuit garde le résultat de ce batch ; de même, un élément coché Privé pendant son analyse immédiate en garde le résultat. Coché Privé avant le départ effectif du batch, il en est retiré et n'est pas envoyé : il reste dans la file, sans fiche ; s'il y attendait sa réanalyse, il revient à son état analysé, avec sa fiche ; les autres éléments du batch partent la même nuit. *(Précisée le 5 novembre 2026 : un élément analysé dont on décoche « Privé » n'est pas réanalysé. Précisée le 6 novembre 2026 avec Ghislain : un élément coché Privé pendant l'envoi du batch de la nuit. Précisée le 30 novembre 2026 avec Ghislain : un élément coché Privé pendant son analyse immédiate garde son résultat ; cocher Privé annule une réanalyse en file, et le décocher n'en remet aucune.)*
- **RG-15** — Une capture en doublon (RG-04) cochée « Privé » rend privé l'élément existant, comme le ferait la fiche (RG-14). Une capture en doublon non cochée ne rend jamais public un élément privé. *(Ajoutée le 27 octobre 2026.)*

### Extraction

- **RG-20** — L'extraction a lieu juste après la capture, en arrière-plan, sans appel à l'IA.
- **RG-21** — Pour une page web, on extrait le titre, le nom du site et le contenu principal (sans menus, publicités ni commentaires).
- **RG-22** — Pour une vidéo YouTube, on récupère le titre, la chaîne, la durée et la description. La description tient lieu de contenu, en repli (RG-23), et la durée est le temps de lecture, même sans transcription (RG-25). La transcription n'est pas récupérée en V1 ([ADR-0037](adr/0037-youtube-sans-transcription.md)). *(Modifiée le 5 novembre 2026 avec Ghislain : auparavant, la transcription quand elle existe.)*
- **RG-23** — **Repli.** Si l'extraction échoue (paywall, page qui exige JavaScript, Instagram, délai dépassé de 15 s), on conserve ce qu'on peut obtenir (`og:title`, `og:description`, image d'aperçu) et la note de capture. L'élément part quand même en analyse : il n'existe pas d'échec d'extraction bloquant.
- **RG-24** — Le **contenu extrait** est conservé jusqu'à environ 120 000 caractères. Au-delà, il est coupé et l'élément est marqué **contenu tronqué** ; la fiche l'indique.
- **RG-25** — Le **temps de lecture** de l'original est calculé à l'extraction (environ 230 mots par minute pour un texte, la durée pour une vidéo), pas par l'IA.
- **RG-26** — **Titre provisoire.** Tant que l'extraction n'a pas eu lieu, le titre d'un lien est le nom d'hôte de son URL (`example.com`). L'extraction le remplace par le titre de la page. Tant que l'analyse n'a pas eu lieu, le titre d'une note est sa première ligne non vide, coupée à 80 caractères et suivie de « … » quand elle est plus longue ; le titre d'une image est la première ligne de sa note de capture, coupée de la même façon, ou à défaut « Image du 27 octobre 2026 » (jour de la capture à l'heure de Paris). Modifier la note d'un élément pas encore analysé recalcule ce titre provisoire de la même façon : pour une image sans note, c'est toujours le jour de sa capture. Le titre d'un lien ne suit jamais sa note. Une fois l'élément analysé, modifier sa note ne change plus son titre et ne relance aucune analyse. *(Ajoutée le 27 octobre 2026, étendue aux notes et aux images le même jour. Précisée le 2 décembre 2026 avec Ghislain : la note modifiée avant l'analyse.)*
- **RG-27** — Un lien dont l'adresse est locale ou privée (réseau de la maison, NAS, réseau Tailscale) n'est jamais chargé par l'extraction : il est gardé, en repli, sans contenu (RG-23). *(Ajoutée le 1er novembre 2026.)*
- **RG-28** — Pour un lien vers un **PDF**, on extrait son texte, conservé comme le contenu d'une page web (RG-24), et son temps de lecture est compté sur tout le document (RG-25). Son titre est celui de ses métadonnées, sauf un titre parasite (« Microsoft Word - … », un nom de fichier, « Untitled ») ; à défaut, le nom du fichier de l'URL, décodé et sans `.pdf` (`rapport-annuel-2025`) ; à défaut, le titre provisoire. Un PDF scanné (sans texte), protégé par un mot de passe, abîmé ou trop gros passe en repli (RG-23). *(Ajoutée le 2 novembre 2026.)*

### Analyse

- **RG-30** — Les éléments en attente sont analysés **une fois par nuit**, en un seul batch, à l'heure de Paris (2 h par défaut). Un changement d'heure ne saute ni ne double jamais une nuit : une heure qui n'existe pas ce jour-là donne l'envoi à 3 h. Une nuit manquée (NAS éteint ou en veille) n'est pas rattrapée. Un élément capturé dans la journée est analysé au plus tard le lendemain matin, sauf budget atteint (RG-81). *(Précisée le 6 novembre 2026 avec Ghislain : heure de Paris, changements d'heure, nuit manquée.)*
- **RG-31** — S'il n'y a rien à analyser, aucun appel n'est fait.
- **RG-32** — Un batch contient au maximum 200 éléments. Le surplus attend la nuit suivante, les plus anciens en premier. Le corps d'un batch ne dépasse pas non plus 200 Mio ; le surplus attend de la même façon, les plus anciens en premier. *(Complétée le 6 novembre 2026 avec Ghislain : limite de 200 Mio.)*
- **RG-33** — L'**analyse immédiate** d'un élément est possible à la demande, au plein tarif. Elle respecte RG-12 et RG-81. Elle accepte un élément en attente (`extracted`), déjà analysé (réanalyse immédiate, RG-63) ou en échec (`failed`, ses tentatives repartent de zéro). Elle est refusée pour un élément privé, tant que l'extraction n'est pas terminée (`queued`) et quand l'élément fait déjà partie du batch de la nuit (`submitted`), pour ne pas payer deux fois. **Une seule analyse à la fois** : pendant une autre analyse immédiate ou le travail de la nuit (envoi, suivi, réconciliation du batch), elle est refusée sans attendre (« analyse occupée »), à refaire plus tard. Quand le service d'IA ne peut pas donner de réponse utilisable (clé absente, service en erreur, saturé ou muet), elle est refusée (« analyse indisponible ») : rien ne change, aucune tentative n'est comptée. Elle n'est jamais renvoyée d'elle-même, sauf une seule fois après une réponse rejetée (RG-35). Sa réponse suit RG-35 et RG-36, comme une ligne du batch. *(Complétée le 25 octobre 2026. Précisée le 30 novembre 2026 avec Ghislain : statuts acceptés, une analyse à la fois, refus.)* *(Précisée le 16 décembre 2026 : l'exception de RG-35.)*
- **RG-34** — L'analyse produit, pour chaque élément : un type de contenu, une catégorie, 2 à 5 tags, un titre, une fiche au format du type, la langue de l'original, la fraîcheur, et un indicateur de contenu pauvre.
- **RG-35** — Une réponse de l'IA qui ne respecte pas le schéma attendu est rejetée entièrement : rien n'est écrit, l'élément compte une tentative. La même requête repart alors **tout de suite, une seule fois**, par un appel direct au plein tarif, sauf si l'élément vient de passer en `failed`, est devenu privé (RG-12), si le budget est atteint (RG-81) ou si l'IA a refusé de répondre ; une seconde réponse rejetée compte sa propre tentative. Exception à la vérification : un champ inconnu du schéma et vide (`null`, texte, liste ou objet vide) est retiré avant la vérification, car il ne porte aucune information ; un champ inconnu qui contient quelque chose fait toujours rejeter la réponse. Une réponse qui désigne une catégorie fusionnée entre-temps n'est pas rejetée (RG-74). Une requête que le service signale en erreur compte aussi une tentative. Une réponse valide que le serveur n'arrive pas à enregistrer compte aussi une tentative. Une requête que le service n'a pas traitée (expirée, annulée), un élément resté sans résultat lisible, ou dont le batch n'est plus disponible, revient dans la file sans compter de tentative. Après 3 tentatives, il passe en `failed` et apparaît dans Réglages avec un bouton « Relancer », et dans À trier s'il n'a pas de catégorie : un élément déjà rangé dont la réanalyse échoue garde sa catégorie. En analyse immédiate, seule une requête que le service refuse comme invalide compte une tentative ; un service indisponible ne change rien à l'élément (RG-33). **« Relancer »** remet un élément en échec dans la file de la nuit, ses tentatives remises à zéro ; sur un élément déjà analysé, il le remet en file pour une réanalyse la nuit suivante, sa fiche gardée jusque-là (RG-36). « Relancer » n'envoie rien : l'analyse se fait la nuit, au tarif du batch. Un élément privé n'est jamais relancé (RG-14). *(Précisée le 7 novembre 2026 avec Ghislain. Précisée le 30 novembre 2026 avec Ghislain : « Relancer » sur un élément en échec ou analysé ; tentatives de l'analyse immédiate.)* *(Précisée le 3 décembre 2026 avec Ghislain : À trier pour un échec sans catégorie seulement.)* *(Précisée le 16 décembre 2026 avec Ghislain : les champs inconnus vides.)* *(Précisée le 16 décembre 2026 avec Ghislain : la nouvelle demande immédiate.)*
- **RG-36** — **Fiche incomplète.** Si l'IA atteint son plafond de sortie, sa réponse est coupée et inutilisable : rien n'est enregistré, et l'élément est remis dans la file **une seule fois**, avec un plafond doublé (la place de la réponse ; la réflexion de l'IA a la sienne en plus), pour la nuit suivante. Une analyse immédiate coupée le remet aussi dans la file ; sa tentative suivante, de nuit ou immédiate, a le plafond doublé. S'il s'agit d'une réanalyse, la fiche précédente reste en place en attendant. Si la réponse est encore coupée, l'élément passe en `failed` avec la raison « fiche trop longue » ; le contenu extrait reste conservé. *(Modifiée le 25 octobre 2026 : auparavant, la fiche coupée était enregistrée et marquée incomplète. Précisée le 30 novembre 2026 avec Ghislain : l'analyse immédiate coupée.)* *(Précisée le 16 décembre 2026 : la place de la réflexion.)*
- **RG-37** — **Contenu pauvre.** Quand l'IA signale un contenu insuffisant, la fiche contient seulement ce qui est connu ; l'appli affiche « contenu partiel » et propose d'ouvrir l'original. L'IA ne doit **jamais inventer** d'information pour compléter. Hippo retire lui-même de la fiche d'un lien ou d'une note tout lien dont l'adresse n'est ni dans le contenu, ni dans la note de capture, ni celle de l'élément ou de son site ; une adresse écrite dans un texte ou un bloc de code n'est pas touchée. *(Complétée le 16 décembre 2026 avec Ghislain : les liens inventés.)*
- **RG-38** — **Copie de l'image.** L'IA ne reçoit pas le fichier d'une image mais sa **copie** : redressée, réduite à 1 568 px au plus sur son grand côté (jamais agrandie), réencodée en JPEG sans aucune métadonnée (position GPS, appareil). Le fichier gardé sur le NAS reste intact. Une photo HEIC est convertie. Une image trop grande ou illisible est envoyée sans l'image, et la fiche est marquée contenu partiel (RG-37). *(Ajoutée le 6 novembre 2026 avec Ghislain.)*
- **RG-39** — **Contrôle de la fiche et seconde passe.** Après l'analyse d'un lien ou d'une note, Hippo cherche, sans IA, les chiffres, versions, options et commandes du contenu qui manquent dans la fiche. S'il en manque, l'IA reçoit **une seule fois** la fiche et les passages concernés, par un appel direct au plein tarif, pour la compléter ou laisser de côté ce qui est sans intérêt. La fiche complétée remplace la première seulement si elle est valide, apporte au moins un fait manquant, n'en invente aucun et ne perd rien de ce que Hippo sait vérifier ; sinon, la première reste. Compléter une fiche n'est pas une réanalyse : le type, la catégorie, les tags, le titre, la date d'analyse, la position et le statut de lecture ne changent pas, et l'élément ne revient pas à la revue. Une seconde passe ratée ne compte aucune tentative. Elle respecte RG-12 et RG-81, et son coût compte dans celui du mois. Il n'y en a pas pour une image, pour un contenu pauvre (RG-37), pour une fiche Ressource tant que son format n'a pas de place pour les versions et les commandes, ni quand le temps ou le budget manque. Une idée perdue qui ne contient ni chiffre, ni option, ni commande n'est pas détectée. *(Ajoutée le 16 décembre 2026 avec Ghislain.)*

### Fiche

- **RG-40** — La fiche est rédigée **en français**, dans un style simple, comme à un collègue. Les termes techniques, noms d'API, commandes et extraits de code restent **en anglais et tels quels**.
- **RG-41** — **Fidélité technique.** Pour un contenu technique, aucune information utile ne doit être perdue : versions, chiffres, commandes, options, extraits de code, limites et pièges sont recopiés à l'identique. La concision ne justifie jamais une perte d'information.
- **RG-42** — **Longueur proportionnelle.** La longueur de la fiche suit la richesse du contenu : quelques lignes pour une astuce, plusieurs sections pour un article technique dense. Pas de remplissage.
- **RG-43** — La structure de la fiche dépend du type de contenu (voir section 7).
- **RG-44** — La fiche n'est **pas éditable** par l'utilisateur. Pour ajouter quelque chose, il utilise les annotations ; pour la refaire, la réanalyse.
- **RG-45** — L'original reste toujours accessible en un geste depuis la fiche (lien, image ou texte de la note).

### Classement

- **RG-50** — Chaque élément a **une seule catégorie**, celle de son sujet principal. Ce qui est transversal passe par les tags.
- **RG-51** — Les catégories forment un arbre **sans profondeur maximale** ([ADR-0042](adr/0042-categories-sans-profondeur-maximale.md)). Une catégorie se range sous n'importe quelle autre, à n'importe quel niveau, sauf sous elle-même ou sous une de ses sous-catégories. Déplacer une catégorie emporte toutes ses sous-catégories et ne change aucun élément. Le compteur d'une catégorie et le filtre sur elle comprennent toutes ses sous-catégories, à tous les niveaux. L'IA range à n'importe quel niveau ; ce qu'elle propose suit RG-55. *(Réécrite avec Ghislain, 16 décembre 2026 : auparavant, 2 niveaux maximum.)*
- **RG-52** — L'IA reçoit l'arborescence complète (catégories actives **et** proposées, avec leurs descriptions), la liste des types et les tags existants portés par au moins un élément non privé et non supprimé. Elle range **en priorité dans l'existant**. *(Précisée le 7 novembre 2026 avec Ghislain.)* Toute catégorie y figure avec son nom et sa description, ceux écrits par l'utilisateur compris, même si elle ne contient que des éléments privés : seul le contenu des éléments privés ne part jamais (RG-12). *(Précisée le 4 décembre 2026 avec Ghislain.)*
- **RG-53** — Si aucune catégorie ne convient, l'IA **propose** une nouvelle catégorie, avec un nom, un parent éventuel, une description et une justification d'une ligne. La catégorie est créée avec le statut `proposed` et l'élément y est rangé immédiatement.
- **RG-54** — Avant de créer une proposition, le backend corrige son parent (RG-55), puis vérifie qu'aucune catégorie (active ou proposée, non supprimée) n'a déjà le même nom normalisé sous ce parent ; si c'est le cas, il réutilise l'existante. Le nom normalisé est le nom en minuscules, sans accent, les espaces intérieurs réduits à un seul, ceux des bords retirés : « Ménage » et « menage » sont le même nom, « Java & Spring » et « Java et Spring » non. *(Précisée le 7 novembre 2026 avec Ghislain.)*
- **RG-55** — Une proposition dont le parent est invalide (inexistant, ou déjà sous-catégorie) est rattachée au parent valide le plus proche, à défaut à la racine : sous une sous-catégorie, à n'importe quel niveau, ce parent valide est sa catégorie racine ; un parent fusionné est d'abord remplacé par la cible de sa fusion (RG-74). Une proposition n'est jamais rejetée pour ce motif. *(Précisée avec Ghislain, 16 décembre 2026 : un parent à n'importe quel niveau.)*
- **RG-56** — **L'IA ne peut jamais** renommer, déplacer, fusionner ni supprimer une catégorie, un type ou un tag existant. Toute évolution de l'existant passe par l'utilisateur.
- **RG-57** — Même logique pour les **types de contenu** : l'IA choisit parmi les types existants ou en propose un nouveau (`proposed`). Un type proposé s'affiche avec le template générique tant qu'il n'a pas de template dédié. Un type proposé dont la clé existe déjà est rangé sous ce type, avec sa fiche générique, comme après une fusion (RG-72). Une réponse de l'IA qui désigne la clé d'un type fusionné, qu'elle le choisisse ou le propose à nouveau, est rangée sous la cible finale de la fusion, avec sa fiche générique, sans compter de tentative ni remettre l'élément en file, tant que la marque de suppression du type fusionné existe (30 jours) ; ensuite, la clé redevient libre pour une nouvelle proposition. *(Précisée le 7 novembre 2026 avec Ghislain. Précisée le 4 décembre 2026 avec Ghislain : la clé d'un type fusionné.)*
- **RG-58** — **Tags** : 2 à 5 par élément, réutilisés en priorité. Avant de vérifier la réponse, le backend normalise tout tag reçu (minuscules, sans accent, espaces et `_` remplacés par des tirets, 40 caractères maximum) et ignore les doublons. Une suite d'espaces, de `_` ou de tirets devient un seul tiret, et aucun tiret ne reste au début ni à la fin du tag. S'il reste moins de 2 tags distincts, la réponse est rejetée (RG-35). Un tag qui garde un autre caractère que des lettres minuscules sans accent, des chiffres et des tirets (`c++`, `cœur`) rend aussi la réponse invalide. La limite de 2 à 5 tags vaut pour la réponse de l'IA. À la main, un élément porte de 0 à 5 tags, normalisés comme ceux de l'IA, doublons fusionnés ; un tag qui reste invalide après normalisation est refusé, comme plus de 5 tags distincts. *(Précisée le 7 novembre 2026 avec Ghislain. Précisée le 2 décembre 2026 avec Ghislain : les tags donnés à la main.)*
- **RG-59** — Une catégorie sans couleur à elle prend celle de la catégorie la plus proche au-dessus d'elle qui en a une. Une couleur s'écrit `#RRGGBB`. *(Précisée le 3 décembre 2026 avec Ghislain : la forme. Précisée avec Ghislain, 16 décembre 2026 : la catégorie la plus proche, et plus seulement la racine.)*
- **RG-130** — **Icône d'une catégorie.** Toute catégorie s'affiche avec une icône, à côté de son nom. Hippo pose celles des [catégories de départ](#6-catégories-de-départ), à la création d'un utilisateur et, pour un utilisateur existant, à la mise à jour : une catégorie de départ qui porte encore son nom de départ reçoit la sienne où qu'elle soit rangée ; une catégorie créée ou renommée par l'utilisateur n'en reçoit pas. Rien n'est renommé ni déplacé. L'utilisateur change l'icône de n'importe quelle catégorie en la choisissant dans une liste. Une catégorie sans icône à elle prend celle de la catégorie la plus proche au-dessus d'elle qui en a une ; à défaut, un dossier. **L'IA ne choisit jamais d'icône** et n'en reçoit aucune : une catégorie qu'elle propose n'en a pas à elle. Choisir une icône n'accepte pas une proposition (RG-72) ; une fusion garde l'icône de la cible (RG-74). *(Ajoutée avec Ghislain, 16 décembre 2026.)*
- **RG-132** — **Ordre des catégories.** L'ordre des catégories est celui de l'utilisateur. Il vaut entre **catégories sœurs** : les catégories racines, ou celles directement sous une même catégorie. Des catégories sœurs qu'il n'a jamais rangées suivent l'ordre alphabétique ; il les range en plaçant l'une d'elles entre deux autres. Une catégorie qui arrive parmi des catégories rangées vient à la fin : créée, proposée par l'IA, déplacée avec « Déplacer vers… », déposée sur sa nouvelle catégorie parente, ou passée sous la cible d'une fusion (RG-74) ; plusieurs arrivées se suivent par ordre alphabétique. Parmi des catégories jamais rangées, elle prend sa place alphabétique. L'appli montre le même ordre dans toutes ses listes de catégories. « Organiser » montre tout l'arbre pour le ranger : rien n'est enregistré avant « Terminé », qui enregistre tout d'un coup, ou rien ; « Annuler » laisse tout comme avant. Une catégorie apparue entre-temps n'est ni perdue ni déplacée par un rangement qui ne la connaissait pas : elle vient à la fin. Un rangement refusé ou sans réponse reste à l'écran, et l'appli le dit. Ranger ou déplacer une proposition ne l'accepte pas (RG-72). L'IA ne reçoit pas cet ordre et ne le change jamais (RG-52, RG-56). Ranger et déplacer une catégorie demandent le réseau : ce ne sont pas des écritures hors ligne (RG-102). *(Ajoutée avec Ghislain, 16 décembre 2026.)*

### Corrections et réanalyse

- **RG-60** — L'utilisateur peut à tout moment changer le type, la catégorie et les tags d'un élément. Chaque champ modifié est enregistré comme **correction manuelle**. Seul un vrai changement de valeur compte : renvoyer la valeur actuelle ne verrouille rien, et les tags se comparent comme un ensemble, sans ordre. Renvoyer un élément dans À trier est une correction de sa catégorie. Une catégorie ou un type proposé peut être choisi sans être accepté (RG-73). Changer le type ne relance aucune analyse : la fiche garde son format jusqu'à une réanalyse demandée à la main (RG-63). *(Précisée le 2 décembre 2026 avec Ghislain : vrai changement, À trier, propositions, type.)*
- **RG-61** — Une réanalyse **ne modifie jamais** un champ corrigé à la main, ni les annotations, la note de capture, l'épingle ou le statut de lecture.
- **RG-62** — Une réanalyse remplace la fiche et remet la position de lecture à zéro (le contenu a changé), sans changer le statut de lecture. C'est vrai pour une réanalyse de nuit comme pour une réanalyse immédiate ; une première analyse ne touche pas la position. *(Précisée le 30 novembre 2026 avec Ghislain : le batch et l'analyse immédiate.)*
- **RG-63** — La réanalyse se fait à partir du contenu extrait conservé ; on ne retélécharge pas l'original. Elle se demande à la main : tout de suite, par l'analyse immédiate, au plein tarif (RG-33), ou pour la nuit suivante, par « Relancer », au tarif du batch (RG-35). *(Précisée le 30 novembre 2026 avec Ghislain : comment se demande une réanalyse.)*
- **RG-64** — Chaque fiche enregistre le modèle, la version du prompt et la version du schéma qui l'ont produite, pour pouvoir réanalyser de façon ciblée.

### Revue

- **RG-70** — La revue présente les éléments analysés depuis la dernière revue, avec leur type, leur catégorie et leurs tags, et met en évidence les catégories et types **proposés**. La première revue présente tous les éléments analysés. Un élément réanalysé, la nuit ou tout de suite, revient à la revue suivante. Un élément coché Privé après son analyse ou pendant, qui garde sa fiche (RG-13, RG-14), y figure ; un élément jamais analysé ou supprimé n'y figure pas. *(Précisée le 3 décembre 2026 avec Ghislain : première revue, réanalyse, élément privé ou supprimé.)*
- **RG-71** — Par défaut, tout est considéré comme correct : l'utilisateur n'agit que sur ce qui est faux. Terminer la revue enregistre sa date. La date enregistrée est celle jusqu'à laquelle l'utilisateur a vu les éléments analysés : un élément analysé pendant qu'il fait sa revue apparaît à la suivante. Terminer une revue ne la fait jamais reculer ni dépasser l'heure du serveur ; seule une restauration de sauvegarde (RG-98) la ramène en arrière. *(Précisée le 3 décembre 2026 avec Ghislain : la date enregistrée.)*
- **RG-72** — Une proposition peut être **acceptée** (elle devient active), **renommée** (et acceptée), ou **fusionnée** dans une catégorie ou un type existant (ses éléments y sont déplacés, la proposition disparaît). Fusionner un type proposé dans un type existant y déplace ses éléments, avec leur fiche générique ; leur remise au format du type cible viendra avec la réanalyse de mise au format (backlog E3-10), et d'ici là une réanalyse se demande à la main (RG-63). Seuls accepter et renommer (un vrai changement de nom) rendent une catégorie proposée active ; la déplacer, la recolorer ou changer sa description ne l'accepte pas, et accepter une sous-catégorie n'accepte pas sa racine. *(Précisée le 3 décembre 2026 avec Ghislain : ce qui accepte une catégorie.)* Pour un type, la fusion déplace tous ses éléments, privés compris, sans en remettre aucun en file ; un type corrigé à la main reste verrouillé, sur la cible. Seul un type proposé se fusionne ; la cible, active ou proposée, garde son statut. Tout type, actif ou proposé, peut être renommé : seul son nom affiché change, jamais sa clé ; un vrai changement de nom accepte un type proposé. Le nom d'un type, une fois nettoyé (RG-09), a de 1 à 40 caractères et tient sur une ligne ; un nom déjà pris par un autre type (nom normalisé de RG-54) est refusé. Les types étant partagés (ADR-0022), accepter, renommer ou fusionner un type vaut pour tous les utilisateurs : limite assumée de la V1. *(Précisée le 4 décembre 2026 avec Ghislain : les types, la fusion sans remise en file.)*
- **RG-73** — La revue n'est jamais bloquante. Les propositions non traitées restent utilisables et réapparaissent à la revue suivante.
- **RG-74** — L'utilisateur peut aussi fusionner deux catégories actives, ou deux tags, en dehors de la revue. Renommer une catégorie ou un tag vers un nom déjà pris (sous le même parent pour une catégorie, nom normalisé de RG-54) est refusé, comme créer une catégorie sous un nom pris ou la déplacer sous un parent où son nom est pris : la fusion reste le geste explicite pour réunir deux catégories ou deux tags. *(Complétée le 25 octobre 2026.)* Fusionner une catégorie y réunit aussi les sous-catégories de même nom normalisé, niveau après niveau ; les autres passent sous la cible avec tout ce qu'elles contiennent. La cible garde son nom, sa couleur et sa description. Une catégorie ne se fusionne ni dans elle-même ni dans une de ses sous-catégories, à aucun niveau. Elle peut se fusionner dans une catégorie au-dessus d'elle : une sous-catégorie de même nom qu'elle y prend alors sa place. *(Précisée avec Ghislain, 16 décembre 2026 : la fusion à tous les niveaux.)* Une cible proposée devient active quand la catégorie qui y est fusionnée est active. Une fusion ne change ni l'épingle ni les corrections manuelles d'un élément : une catégorie corrigée à la main reste verrouillée, sur la cible. Une réponse de l'IA qui désigne par son identifiant une catégorie fusionnée est rangée dans la cible finale, sans compter de tentative, tant que la marque de suppression de la catégorie fusionnée existe (30 jours) ; désigner une catégorie supprimée à la main reste un rejet (RG-35). Une proposition de même nom qu'une catégorie fusionnée reste une nouvelle proposition (RG-54). Une catégorie ne se supprime que vide : aucun élément, privés compris, et aucune sous-catégorie, proposées comprises. Le nom d'une catégorie, une fois nettoyé (RG-09), a de 1 à 50 caractères et tient sur une ligne ; sa description en a 200 au plus, et vide, elle est effacée. *(Précisée le 3 décembre 2026 avec Ghislain : noms pris, longueurs, sous-catégories de même nom, cible proposée, épingles et corrections, fusion pendant une analyse, catégorie vide.)* Un tag renommé est normalisé comme tout tag (RG-58). Fusionner un tag remplace la source par la cible sur chacun de ses éléments, privés compris, sans toucher aux corrections manuelles. Une réponse de l'IA qui porte l'ancien nom d'un tag fusionné ou renommé reçoit le tag actuel, tant que l'ancien nom est gardé (30 jours), sauf si un tag vivant porte ce nom (il est alors réutilisé, RG-58) ou si le tag actuel n'est porté par aucun élément non privé : un nom qui n'a jamais été envoyé à l'IA ne lui parvient pas par ce chemin (RG-12, RG-52). Un tag tapé à la main sous cet ancien nom reste un nouveau tag. *(Précisée le 4 décembre 2026 avec Ghislain : les tags.)*

### Lecture et organisation

- **RG-75** — Ouvrir une fiche « À lire » la passe « En cours ». Atteindre la fin de la fiche (95 % du défilement) la passe « Lu ». L'utilisateur peut forcer « Lu » ou « Non lu » d'un geste. Toute position enregistrée passe une fiche « À lire » en « En cours » ; une position de 95 % ou plus la passe « Lu ». Une fiche « Lu » le reste quand sa position redescend. Forcer « Lu » sur une fiche déjà lue garde la date de sa première lecture. Forcer « Non lu » remet la position à zéro et efface la date de lecture. Un statut forcé l'emporte sur la position envoyée avec lui. *(Précisée le 2 décembre 2026 avec Ghislain : seuils, statuts forcés, position.)*
- **RG-76** — La position de lecture est enregistrée à la fermeture de la fiche et toutes les quelques secondes pendant la lecture. Rouvrir une fiche « En cours » propose de reprendre à cette position. Seule une fiche s'enregistre : un élément sans fiche ne change de statut de lecture que par le geste « marquer lu » ou « marquer non lu ». Forcer « Non lu » pendant la lecture arrête l'enregistrement de la position jusqu'à la prochaine ouverture de la fiche. Une fiche dont la fin est visible sans défiler passe « Lu » quand on la quitte. *(Précisée le 7 décembre 2026 avec Ghislain : élément sans fiche, « Non lu » pendant la lecture, fiche courte.)*
- **RG-77** — L'**épingle** marque un élément « à ne pas oublier ». Un élément épinglé apparaît en tête de sa catégorie et dans le filtre « Épinglés ». Pendant une recherche, seule la pertinence ordonne les résultats, même dans une catégorie (RG-95) ; À trier n'est pas une catégorie : les épinglés n'y passent pas en tête. *(Précisée le 30 novembre 2026 avec Ghislain.)* Dans la Bibliothèque, les épinglés viennent en tête de toutes les listes, plus seulement de celle d'une catégorie, aux deux mêmes exceptions : une recherche et À trier (RG-131). Le bloc « À lire » d'Aujourd'hui garde son ordre (RG-100). *(Précisée avec Ghislain, 16 décembre 2026.)*
- **RG-78** — Les **annotations** sont du texte libre, modifiable à tout moment, inclus dans la recherche et dans l'export. Elles sont nettoyées comme une capture (RG-09) : les espaces et retours à la ligne des bords sont retirés ; vides après ce nettoyage, elles sont effacées. *(Précisée le 2 décembre 2026 avec Ghislain.)*
- **RG-79** — La suppression d'un élément est définitive (fiche, contenu extrait, images) après confirmation. Voir RG-98 pour les sauvegardes.
- **RG-100** — **Bloc « À lire ».** Aujourd'hui montre les éléments « À lire » qui ont une fiche, du plus récemment capturé au plus ancien, cinq au plus. Un élément dont la réanalyse est en file y reste : il garde sa fiche (RG-36). « Tout voir » ouvre la Bibliothèque filtrée sur le seul statut « À lire », éléments en attente compris. Un bloc d'Aujourd'hui sans contenu ne s'affiche pas. *(Ajoutée le 3 décembre 2026 avec Ghislain.)*
- **RG-101** — **Reprendre la lecture.** Aujourd'hui montre l'élément « En cours » dont la date de dernière lecture est la plus récente. Sans élément « En cours », le bloc ne s'affiche pas (RG-100). *(Ajoutée le 3 décembre 2026 avec Ghislain.)*
- **RG-131** — **Les rayons de la Bibliothèque.** La Bibliothèque est le seul endroit où l'on retrouve ce qui est rangé. Elle s'ouvre sur ses rayons, dans cet ordre : les captures à envoyer quand il y en a (RG-06) ; quatre accès avec leur nombre, « À lire », « En cours », « Épinglés » et « À trier » ; « Tous les éléments » ; les catégories ; les types et les tags. Le nombre d'un accès est celui des éléments que sa liste montre, privés compris. Les catégories, les types et les tags sont repliés à chaque lancement de l'appli et gardent leur état tant qu'elle tourne. Toucher une catégorie qui a des sous-catégories la déplie sur place ; sa première ligne, « Tout Dev », l'ouvre en entier. Toucher une catégorie sans sous-catégorie l'ouvre. Une catégorie a sa page : son icône, son nom, le chemin au-dessus d'elle, son nombre d'éléments et ses sous-catégories directes, qui resserrent la liste sur l'une d'elles. Une liste est ordonnée : « Épinglés » d'abord (RG-77), puis « Cette semaine », « Plus tôt en décembre », puis mois par mois, selon la date de capture ; une recherche garde l'ordre de pertinence, sans ces tranches (RG-95). Les filtres de RG-96 restent disponibles depuis toute liste ; ceux qui sont actifs sont écrits au-dessus d'elle et se retirent de là. *(Ajoutée avec Ghislain, 16 décembre 2026.)*
- **RG-102** — **Écritures hors ligne.** Dans l'appli, l'épingle, les annotations, la position et le statut de lecture forcé, le type, la catégorie et les tags d'un élément se modifient aussi sans réseau. La modification s'affiche tout de suite et part au serveur dès qu'il répond, dans l'ordre où elle a été faite ; pour un même champ, la dernière gagne. Une modification que le serveur refuse au retour (catégorie ou type fusionné ou supprimé entre-temps) est abandonnée, et l'appli le dit une fois. Une position mesurée sur une fiche remplacée entre-temps est abandonnée (RG-62). Supprimer, analyser maintenant et relancer demandent le réseau. Les modifications en attente restent sur l'iPhone, hors de ses sauvegardes (RG-92) : si iOS vide ce dossier faute de place, ou si l'appli est reconstruite avec un autre token ou un autre serveur, celles qui n'étaient pas parties sont perdues, sans que l'appli puisse le dire. *(Ajoutée le 7 décembre 2026 avec Ghislain. Précisée le 15 décembre 2026 avec Ghislain : le changement de serveur, la perte muette.)*

### Coûts

- **RG-80** — Chaque batch enregistre les tokens consommés et son coût calculé. Un batch dont les résultats ne sont plus disponibles enregistre les tokens déjà lus, zéro sinon. *(Précisée le 7 novembre 2026 avec Ghislain.)*
- **RG-81** — **Budget mensuel.** Si le coût cumulé du mois atteint le budget (5 $ par défaut), plus aucune analyse n'est lancée jusqu'au 1er du mois suivant, ni batch ni analyse immédiate. Le coût cumulé additionne les batchs (RG-80) et les analyses immédiates : chacune qui a reçu une réponse enregistre ses tokens et son coût, au plein tarif. Réglages affiche une alerte ; les éléments restent en file. *(Précisée le 30 novembre 2026 avec Ghislain : les analyses immédiates comptent dans le coût du mois.)*
- **RG-82** — Le coût du mois en cours est visible dans Réglages.

### Données et multi-utilisateur

- **RG-90** — Toute donnée métier appartient à un utilisateur (`user_id`). En V1, il n'y en a qu'un, mais aucune requête ne doit lire ou écrire sans filtrer par utilisateur.
- **RG-91** — L'**export** produit un fichier Markdown par élément, rangé par catégorie, avec en en-tête (front matter) le titre, l'URL, le type, la catégorie, les tags et les dates ; puis la fiche, puis les annotations. Les images sont incluses. Le Markdown est généré à la demande, jamais stocké. Tous les éléments non supprimés sont exportés, privés compris. L'en-tête porte exactement le titre, l'URL (s'il y en a une), le type de contenu (son nom et sa clé), le chemin de la catégorie, les tags, la date de capture, la date d'analyse (si l'élément a été analysé), l'identifiant de l'élément et s'il est privé. La note de capture (pour une note, son texte) précède la fiche. Un élément sans fiche (en attente, en échec, privé jamais analysé) est exporté avec son en-tête, sa note de capture, ses annotations et ses images, sans fiche ; le contenu extrait n'est jamais exporté. Un élément sans catégorie, ou dont la catégorie n'existe plus, est rangé dans un dossier « À trier ». Les images sont exportées telles quelles, sans conversion : une image JPEG, PNG ou WebP s'affiche dans le fichier de son élément, une image HEIC y figure comme un lien. *(Précisée le 5 décembre 2026 avec Ghislain : tous les éléments, privés compris ; l'élément sans fiche. Précisée le 7 décembre 2026 avec Ghislain : l'en-tête, « À trier », les images HEIC.)*
- **RG-92** — Les données ne sortent du NAS que vers l'IA (pour les éléments non privés). Première exception : l'extraction demande l'URL capturée à son propre site, pour tous les éléments, privés compris ; rien d'autre ne lui est envoyé. Pour une vidéo YouTube, elle demande à YouTube la page de la vidéo et son oEmbed, qui ne portent que l'identifiant de la vidéo (RG-22). Les sauvegardes ne quittent jamais le NAS (RG-98). La copie locale que l'appli garde sur l'iPhone (RG-97) n'entre ni dans les sauvegardes iCloud ni dans celles faites par un ordinateur. *(Exception ajoutée le 1er novembre 2026, étendue aux vidéos YouTube le 5 novembre 2026 avec Ghislain.)* *(Réécrite le 12 novembre 2026 avec Ghislain : plus de copie externe.)* *(Précisée le 2 décembre 2026 avec Ghislain : la copie locale de l'iPhone est hors de ses sauvegardes.)* Seconde exception : l'export (RG-91) ne quitte le NAS que vers l'appareil de l'utilisateur, à sa demande, éléments privés compris. Avant de lancer l'export, l'appli prévient que l'archive contient les éléments privés et dit où elle sera enregistrée, iCloud compris : l'archive peut y finir, ce que l'utilisateur en fait ensuite relève de son choix. *(Précisée le 7 décembre 2026 avec Ghislain : l'export, ses éléments privés et l'avertissement de l'appli.)* Troisième exception : le relevé d'une source de veille (RG-111) demande son flux à son propre site ; rien sur l'utilisateur ne lui est envoyé. *(Ajoutée le 15 décembre 2026 avec Ghislain.)*
- **RG-98** — Chaque nuit à 3 h, et avant chaque mise à jour, Hippo copie sa base et ses images dans un dossier de sauvegarde du NAS ; les sauvegardes de plus de 14 jours sont effacées, sauf les 3 plus récentes, toujours gardées. Un élément supprimé reste dans les sauvegardes jusqu'à leur effacement ; restaurer une sauvegarde rend les éléments supprimés depuis et perd les captures faites depuis. Après une restauration, l'appli ne se fie plus à sa copie locale : elle resynchronise tout, d'elle-même (RG-97). *(Ajouté le 30 novembre 2026 avec Ghislain.)* Pendant cette resynchronisation, l'ancienne copie reste lisible ; elle est remplacée d'un coup à la fin, et si le réseau tombe avant, elle reste en place jusqu'à la resynchronisation suivante. *(Précisée le 2 décembre 2026 avec Ghislain.)* Les sauvegardes ne quittent jamais le NAS. Voir RG-99 pour la mise à jour de nuit. *(Ajoutée le 12 novembre 2026 avec Ghislain, avec la garde des 3 plus récentes.)*
- **RG-99** — Chaque nuit à 4 h, le NAS installe la dernière version publiée de Hippo, après une sauvegarde (RG-98) ; s'il n'y a rien de nouveau, rien ne se passe. Si la mise à jour échoue, Hippo reste tel quel et l'échec est noté dans le journal du NAS. Fixer une version précise suspend la mise à jour automatique. *(Ajoutée le 24 novembre 2026 avec Ghislain.)*

### Recherche

- **RG-95** — La recherche plein texte porte sur le titre, la fiche, la note de capture, les annotations et les tags. Elle ignore la casse et les accents. Chaque mot cherché doit apparaître, en entier ou comme début d'un mot (« kube » trouve « Kubernetes ») ; les résultats sont classés par pertinence, un mot trouvé dans le titre comptant davantage, puis du plus récent au plus ancien. *(Précisée le 30 novembre 2026 avec Ghislain : correspondance des mots et ordre des résultats.)*
- **RG-96** — Les filtres (type, catégorie, tag, statut de lecture, épinglés, À trier) se combinent entre eux et avec la recherche.
- **RG-97** — La recherche et la lecture fonctionnent hors ligne sur les éléments déjà synchronisés.

### Veille

- **RG-110** — **Source de veille.** Une source de veille appartient à une section, Actualités ou Veille tech. Elle est soit lue en entier, soit en lien seul (RG-112). Hippo arrive avec une liste de départ, dont toutes les sources sont actives. *(Ajoutée le 15 décembre 2026 avec Ghislain.)*
- **RG-111** — **Relevé.** Les sources actives sont lues toutes les 2 heures, aux heures impaires de Paris, sans IA. Une source en échec depuis plus de 24 heures n'est plus demandée qu'une fois par jour, jusqu'à ce qu'elle réponde de nouveau. Une adresse locale ou privée n'est jamais lue (RG-27). *(Ajoutée le 15 décembre 2026 avec Ghislain.)*
- **RG-112** — **Source en lien seul.** Un média qui refuse la lecture à la demande par l'IA est une source en lien seul : Hippo ne garde de ses articles que le titre, le lien et les dates, et la veille n'en envoie rien à l'IA. Ce qui se passe quand l'utilisateur garde un tel article n'est pas encore décidé (change `news-keep`). *(Ajoutée le 15 décembre 2026 avec Ghislain.)*
- **RG-113** — **Article de veille.** Un article de veille n'est pas un élément : il est absent de la bibliothèque, de la recherche, de la synchronisation et de l'export. Il ne devient un élément que si l'utilisateur le garde (change `news-keep`). Un article publié plus de 7 jours avant le relevé n'est pas gardé. Un article de veille est supprimé 30 jours après son relevé ; il reste dans les sauvegardes jusqu'à leur effacement (RG-98). *(Ajoutée le 15 décembre 2026 avec Ghislain.)*
- **RG-114** — **Édition du matin.** Hippo fait une édition par jour, après le relevé de 5 h, avec les articles des 48 dernières heures qu'aucune édition n'a encore donnés ; un événement n'y entre que s'il a du nouveau depuis l'édition précédente. Si le NAS dort à 5 h, elle est faite à son réveil, jusqu'à midi. Après midi, il n'y en a pas ce jour-là, et ses articles passent à la suivante. Un jour où rien ne mérite d'être raconté, l'édition le dit ; quand les sources n'ont pas pu être lues, elle dit cela à la place. Une édition garde sa propre copie des titres et des liens, et elle est supprimée après 30 jours. *(Ajoutée les 15 et 16 décembre 2026 avec Ghislain, articles pris et nouveauté compris.)*
- **RG-115** — **Actualités.** L'édition donne 10 événements au plus, sans minimum. Un événement y entre quand au moins 2 médias l'ont annoncé, sources en lien seul comprises. Deux sources d'un même média comptent pour un. L'entrée d'un événement par son importance vient avec le change `news-writing`. *(Ajoutée les 15 et 16 décembre 2026 avec Ghislain.)*
- **RG-116** — **Édition sans IA.** L'édition donne les titres des articles groupés par événement, avec leurs médias et leurs liens, sans aucun texte rédigé. Les événements annoncés par le plus de médias viennent d'abord, puis les plus récents. La Veille tech donne 10 événements au plus, et un article seul peut y entrer. *(Ajoutée les 15 et 16 décembre 2026 avec Ghislain.)*

## 6. Catégories de départ

Proposition pour amorcer l'arborescence d'un nouvel utilisateur. Elle est modifiable à tout moment et l'IA la complétera par des propositions. L'icône suit RG-130.

| Catégorie | Icône | Description donnée à l'IA |
| --- | --- | --- |
| Tech | Ordinateur (`computer`) | Informatique et numérique : ce qui ne relève d'aucune de ses sous-catégories. |
| Tech › Dev | Code (`code`) | Développement logiciel : langages, frameworks, bases de données, conception, tests. |
| Tech › Dev › Java & Spring | Tasse (`cup`) | — |
| Tech › Dev › Bases de données | Base de données (`database`) | — |
| Tech › Dev › Front & mobile | Téléphone (`smartphone`) | — |
| Tech › Dev › Architecture & pratiques | Couches (`layers`) | — |
| Tech › IA | Étincelles (`sparkles`) | Intelligence artificielle, en particulier appliquée au développement. |
| Tech › IA › Outils & agents | Baguette magique (`magic_wand`) | — |
| Tech › IA › Modèles | Cerveau (`brain`) | — |
| Tech › IA › Usages au quotidien | Personne (`person`) | — |
| Tech › Infra & DevOps | Serveur (`server`) | Infrastructure, déploiement, exploitation, réseau, NAS. |
| Tech › Infra & DevOps › Conteneurs & orchestration | Colis (`package`) | — |
| Tech › Infra & DevOps › CI/CD | Flèches en boucle (`cycle`) | — |
| Tech › Infra & DevOps › Cloud | Nuage (`cloud`) | — |
| Tech › Infra & DevOps › Auto-hébergement | Disque dur (`hard_drive`) | — |
| Tech › Actus | Journal (`newspaper`) | Actualités et annonces du monde de la tech qui ne relèvent pas d'un domaine précis. |
| Cuisine | Couverts (`cutlery`) | Recettes, techniques et astuces de cuisine. |
| Jeux vidéo | Manette de jeu (`game_controller`) | Jeux, matériel, émulation. |
| Maison & quotidien | Maison (`house`) | Entretien de la maison, astuces de la vie de tous les jours. |
| Maison & quotidien › Ménage | Bulles (`bubbles`) | — |
| Maison & quotidien › Bricolage | Marteau (`hammer`) | — |
| Maison & quotidien › Astuces pratiques | Ampoule (`light_bulb`) | — |
| Plantes | Feuille (`leaf`) | Entretien des plantes d'intérieur et d'extérieur. |
| Voyages & sorties | Avion (`airplane`) | Lieux à visiter, restaurants, sorties, voyages. |
| Voyages & sorties › Lille | Repère de carte (`map_pin`) | — |

*(Revue avec Ghislain, 16 décembre 2026 : « Tech » réunit Dev, IA, Infra & DevOps et Actus ; une icône par catégorie. La description de Tech est une proposition, à confirmer par Ghislain.)* Un utilisateur qui avait déjà ses catégories les garde telles quelles : avant cette date, Dev, IA, Infra & DevOps et « Actu tech », devenue « Actus », étaient des catégories racines. Son « Actu tech » reçoit l'icône du journal.

## 7. Types de contenu

| Type | Clé | Quand l'utiliser | Contenu de la fiche |
| --- | --- | --- | --- |
| Article technique | `tech_article` | Article, annonce, notes de version, billet de blog technique | TL;DR en quelques lignes, ce qui change, détails techniques (versions, chiffres, commandes, code), limites et pièges, liens utiles |
| Tuto | `tutorial` | Marche à suivre pour obtenir un résultat | Objectif, prérequis, étapes numérotées (avec commandes ou code), résultat attendu, dépannage |
| Astuce | `tip` | Conseil court et pratique | L'astuce en une phrase, étapes courtes, matériel, précautions |
| Recette | `recipe` | Recette de cuisine | Portions, temps, ingrédients avec quantités, étapes, conseils |
| Lieu | `place` | Endroit à visiter : resto, bar, musée, balade, ville | Nom, ville, adresse, ce qu'on y fait, infos pratiques connues, meilleur moment |
| Ressource | `resource` | Outil, librairie, repo, site, service à retenir | Ce que c'est, à quoi ça sert, quand l'utiliser, lien, alternatives citées |
| Note perso | `note` | Idée, chose entendue, réflexion personnelle | L'idée reformulée proprement, points clés, pistes à creuser |
| Générique | `generic` | Type proposé par l'IA, en attendant un template dédié | Résumé, sections libres, points clés |

Le schéma exact de chaque fiche est dans [`prompt/schemas/`](prompt/schemas/).

## 8. Décisions déjà prises pour la V2

Rappel des règles fixées dès maintenant, pour que la V1 ne les contredise pas. Détail dans la [spec V1](spec-v1.md#v2--décisions-déjà-prises).

- Un article de veille **gardé** passe par **le même pipeline** que les captures (source `rss`) ; les autres ne deviennent jamais des éléments (RG-113). *(Restreinte le 15 décembre 2026 avec Ghislain : auparavant, tous les articles de veille.)*
- L'édition n'a **pas de minimum** : 10 événements au plus dans chaque section (RG-115, RG-116), 30 minutes comme repère seulement. Le seuil de pertinence vient avec le change `news-writing`. *(Précisée les 15 et 16 décembre 2026 avec Ghislain : les 10 événements.)*
- Un groupe d'articles sur le même événement compte pour un. Un même sujet occupe **2 places au maximum** dans une édition : cette limite vient avec le change `news-writing`.
- Les articles non gardés sont **supprimés après 30 jours** (RG-113). Seule une trace légère reste ; elle se règle avec le change `news-today`.
- L'importance (4 niveaux) ne s'applique qu'aux actualités ; aucune alerte en temps réel.
