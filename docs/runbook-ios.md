# Runbook iOS — installer et rafraîchir l'appli

Procédure pour installer l'appli Hippo sur l'iPhone avec un compte Apple gratuit (ADR-0013), puis la garder active. Elle sert à Ghislain, seul, sans l'agent.

> **État** : sections 1, 2, 4 et 6 vérifiées avec le prototype E1 sur un iPhone 15 sous iOS 27, les 2026-10-26 et 2026-10-27 ([résultats](../openspec/changes/archive/2026-10-27-ios-prototype/results.md)). Section 5 (vraie appli et son extension, E5-02) : `make ipa` vérifié sur le Mac le 13 novembre 2026 avec une URL et un token factices (le `.ipa` contient l'extension) ; l'installation sur l'iPhone est vérifiée à la QA d'E5-02. Widget de l'édition (E8-08, change `ios-widget`, 19 décembre 2026) : pas encore vérifié sur l'iPhone, ni sa signature par SideStore, ni sa lecture du serveur par Tailscale, ni « Ajouter le widget ». Section 3 (30 décembre 2026) : la construction et la signature de `make install-iphone` sont vérifiées sur le Mac, et l'installation par-dessus l'appli de SideStore l'a été sur l'iPhone 18 Pro avec les mêmes outils, à la main ; la commande entière, avec le vrai token, pas encore, ni le retour à SideStore par-dessus cette version.

## Ce qu'il faut

| Élément | Où | Coût |
| --- | --- | --- |
| Xcode (licence acceptée, `xcode-select` réglé) | Mac | gratuit |
| CocoaPods 1.16.2 ou plus (`brew install cocoapods`), dépendances du dépôt (`make setup`) | Mac | gratuit |
| Identifiant Apple (compte gratuit, « Personal Team ») | Mac et iPhone | gratuit |
| Compte Tailscale, Tailscale sur le Mac (ou le NAS) et l'iPhone | Mac, NAS, iPhone | gratuit |
| iloader | Mac | gratuit |
| LocalDevVPN, SideStore | iPhone | gratuit |
| Câble USB entre l'iPhone et le Mac | une seule fois | — |

## 1. Préparer Xcode (une fois)

1. Dans un terminal, régler Xcode et accepter sa licence :

   ```bash
   sudo xcode-select -s /Applications/Xcode.app/Contents/Developer
   ```

   ```bash
   sudo xcodebuild -license accept
   ```

2. Xcode › Réglages › Comptes : ajouter l'identifiant Apple. Une équipe « (Personal Team) » apparaît.
3. L'identifiant d'équipe (10 caractères) n'est pas affiché dans cette fenêtre. Il se lit dans les réglages de Xcode :

   ```bash
   defaults read com.apple.dt.Xcode IDEProvisioningTeamByIdentifier | grep -E 'teamID|teamName'
   ```

   Il ne s'écrit jamais dans le dépôt. `make install-iphone` (section 3) le trouve seul ; le `.ipa` pour SideStore (section 5) n'en a pas besoin.

## 2. Tailscale en HTTPS (une fois)

1. Utiliser le compte [tailscale.com](https://tailscale.com) existant (le NAS et les iPhones y sont déjà), ou en créer un.
2. Ouvrir Tailscale sur le Mac et sur l'iPhone, avec le même compte. Les deux apparaissent dans la console d'administration.
3. Avant d'activer HTTPS, renommer dans la console toute machine qui servira en HTTPS et dont le nom est personnel.
   - Son nom complet `<machine>.<tailnet>.ts.net` sera inscrit dans le registre public des certificats (Certificate Transparency).
   - Les machines qui ne demandent pas de certificat n'y figurent pas.
   - Vérifier aussi, page DNS, que le nom du tailnet est aléatoire.
4. Console d'administration › DNS : vérifier que **MagicDNS** est actif, puis activer **HTTPS Certificates**.
   - Cela ne change rien aux connexions existantes : seules les machines qui demandent un certificat (par `tailscale serve`) en reçoivent un.
   - « Disable HTTPS » reste possible ; il coupe seulement ce qui passe par HTTPS.
5. Publier le backend en HTTPS sur le tailnet.
   - **Sur le Mac** (développement) : lancer le backend avec `make dev` (il écoute sur `127.0.0.1:8080`), puis, avec la commande `tailscale` de l'appli :

     ```bash
     /Applications/Tailscale.app/Contents/MacOS/Tailscale serve --bg 8080
     ```

   - **Sur le NAS** : la publication passe par le conteneur Tailscale du compose et `infra/tailscale/config/serve.json` (ADR-0015, E6).

   L'adresse est de la forme `https://<machine>.<tailnet>.ts.net`. Le certificat est un vrai certificat public : l'appli n'a besoin d'aucune exception ATS.

6. Vérifier depuis l'iPhone, Tailscale actif : ouvrir `https://<machine>.<tailnet>.ts.net/healthz` dans Safari. La réponse attendue est `200` (route publique, sans token).
7. Pour arrêter la publication sur le Mac : `Tailscale serve --https=443 off` ; `Tailscale serve status` la montre.

Le serveur n'est joignable que depuis le tailnet. Rien n'est exposé sur Internet (ADR-0015).

À savoir : un Mac ne joint pas sa propre adresse `.ts.net` (vu en E1), et ne résout ces noms que si « Use Tailscale DNS » est actif. Vérifier depuis l'iPhone, pas depuis le Mac.

## 3. Installer depuis le Mac, en une commande (sans SideStore)

La voie à prendre quand SideStore ne peut pas se connecter à Apple (erreur `-20970`, [ci-dessous](#erreur--20970-à-la-connexion-de-sidestore)). L'appli expire au bout de 7 jours ; relancer la commande repart pour 7 jours.

### Avant la première fois

1. Xcode est prêt (section 1) et l'identifiant Apple y est ajouté.
2. Brancher l'iPhone au Mac, le déverrouiller, puis « Se fier à cet ordinateur ».
3. Réglages › Confidentialité et sécurité › **Mode développeur** : activer. L'iPhone redémarre ; le déverrouiller et confirmer **Activer**. L'option apparaît une fois l'iPhone appairé au Mac.

### Installer ou mettre à jour

1. iPhone branché au Mac et déverrouillé. Une fois appairé, le même Wi-Fi suffit.
2. Dans un terminal du Mac, depuis la racine du dépôt, sur `main` :

   ```bash
   make install-iphone
   ```

   Tailscale actif sur le Mac : le script vérifie auprès du serveur l'adresse et le token qu'il met dans l'appli. Sans réponse, il demande avant de continuer.
3. La première fois seulement :
   - ouvrir Hippo et attendre que « À envoyer » soit vide : si l'adresse ou le token diffère de celui de l'appli installée, ce qui attend serait perdu ([pourquoi](#changer-durl-ou-de-token)). Si Hippo a expiré et ne s'ouvre plus : donner la même adresse et le même token que dans l'appli installée, rien ne se perd ;
   - donner l'adresse du serveur, la même que d'habitude ;
   - coller le token (gestionnaire de mots de passe, « Hippo NAS — API_TOKEN » ; rien ne s'affiche). Une fois acceptés par le serveur, les deux sont gardés dans le trousseau du Mac.
4. Attendre « ✓ Hippo est installé ». La ligne dit jusqu'à quand l'appli marche.
5. Si Hippo refuse de s'ouvrir : Réglages › Général › VPN et gestion de l'appareil › l'identifiant Apple › **Se fier**.

La commande récupère la dernière version de `main`, construit l'appli avec son extension et son widget, la signe avec Xcode, puis l'installe **par-dessus** celle qui est là. L'identifiant est celui que SideStore donne (`com.ghislain95.hippo.<équipe>`) : les données restent, et SideStore pourra reprendre la main ensuite. Elle s'arrête sans rien installer si le dossier n'est pas sur `main`, si `app/` a des modifications non commitées, si le serveur refuse le token, ou si l'appli construite est incomplète.

Elle ne renouvelle que Hippo : SideStore expire de son côté.

### Changer d'adresse ou de token

Vider d'abord « À envoyer » dans Hippo ([pourquoi](#changer-durl-ou-de-token)), puis :

```bash
app/scripts/install-iphone.sh --forget
```

## 4. Installer SideStore (une fois)

Source : [documentation SideStore](https://docs.sidestore.io/docs/installation/prerequisites), consultée le 2026-10-26.

1. Sur l'iPhone : installer **LocalDevVPN** depuis l'App Store, l'ouvrir, **Connect**, autoriser la configuration VPN.
2. Sur le Mac : installer **iloader** ([DMG](https://github.com/nab138/iloader/releases/latest/download/iloader-darwin-universal.dmg)).
3. iPhone branché et déverrouillé : ouvrir iloader, se connecter avec l'identifiant Apple, choisir l'iPhone, puis **Install SideStore (Stable)**.
4. Sur l'iPhone : faire confiance à l'identifiant Apple (Réglages › Général › VPN et gestion de l'appareil) et activer le mode développeur, si ce n'est pas déjà fait.
5. LocalDevVPN connecté, ouvrir SideStore et se connecter avec le **même** identifiant Apple. En cas d'erreur `-80045`, voir « En cas de problème ».
6. SideStore › My Apps : toucher le compteur **7 DAYS** à côté de SideStore. Le compteur qui se remplit indique que le rafraîchissement a réussi.

Si SideStore signale un fichier d'appairage invalide (après une mise à jour d'iOS, par exemple) : iloader › gestion du fichier d'appairage › exporter, puis l'importer dans SideStore.

## 5. Construire et installer l'appli avec SideStore

L'appli, son extension de partage et le widget de l'édition sont construits ensemble, dans un seul `.ipa` non signé. SideStore les signe avec le compte gratuit.

### Avant la première installation (une fois)

1. Supprimer l'appli du prototype E1 (`com.ghislain95.hippo.spike`) : SideStore › My Apps › la supprimer, puis la supprimer de l'écran d'accueil de l'iPhone. Elle occupe une des 3 places d'applis actives.
2. La première installation crée **3 App ID** : `com.ghislain95.hippo`, `com.ghislain95.hippo.share` (l'extension de partage) et `com.ghislain95.hippo.widget` (le widget). Il en faut donc 3 de libres sur les 10 de la période de 7 jours ([limites](#limites-du-compte-gratuit)). Une appli installée avant le widget n'en consomme qu'un de plus, `….widget`, à sa prochaine installation.

### Construire le `.ipa` (Mac)

Dans un terminal du Mac, depuis la racine du dépôt.

1. Définir l'URL du serveur, en `https` (celle du NAS, `https://hippo.<tailnet>.ts.net`, sans slash final) :

   ```bash
   export HIPPO_API_URL='https://hippo.<tailnet>.ts.net'
   ```

2. Définir le token, lu sans écho pour ne pas finir dans l'historique du shell : coller le token du NAS (gestionnaire de mots de passe, « Hippo NAS — API_TOKEN », voir le [runbook NAS](runbook-nas.md#2-fichier-env-une-fois)), rien ne s'affiche, puis `Entrée` :

   ```bash
   read -rs HIPPO_API_TOKEN && export HIPPO_API_TOKEN
   ```

3. Construire :

   ```bash
   make ipa
   ```

   Il produit `app/build/Hippo.ipa` et `app/build/Hippo.ipa.zip`. Il refuse une URL qui n'est pas en `https`, un token absent ou trop court ; le message nomme la variable, jamais sa valeur. Il échoue aussi si l'extension de partage ou le widget manque dans l'archive.

4. Fermer le terminal : le token ne reste pas dans la session.

Ce qu'affiche le prebuild : un avertissement sur `ios.appleTeamId` quand `HIPPO_APPLE_TEAM_ID` n'est pas défini, sans effet ici. **Aucun avertissement sur les App Groups n'est attendu** (`@bacons/apple-targets` 5.0.0). L'appli, l'extension et le widget n'ont **aucun App Group, et il ne faut pas en ajouter** : le compte gratuit ne les gère pas de façon fiable ([ADR-0014](adr/0014-extension-de-partage-autonome.md), [ADR-0049](adr/0049-widget-de-l-edition-autonome.md)).

### Installer

1. Envoyer `Hippo.ipa.zip` sur l'iPhone par AirDrop. Il arrive dans Fichiers › Téléchargements ; le toucher pour en extraire le `.ipa`.
   - Un `.ipa` envoyé seul par AirDrop est ouvert par iOS comme une appli à installer. Il laisse une icône cassée (« intégrité non vérifiée ») : la supprimer.
2. Activer LocalDevVPN (Tailscale se coupe : voir section 6), en Wi-Fi.
3. Ne pas supprimer la version installée par `make install-iphone` (section 3) : elle a le même identifiant, donc SideStore devrait la remplacer en gardant les données. Ce sens-là n'est pas encore vérifié : attendre d'abord que « À envoyer » soit vide.
4. SideStore › My Apps › **+** › choisir le `.ipa`. À la question sur les extensions, choisir **Keep app extension (register app ID for each extension)** : l'extension de partage et le widget prennent chacun leur propre App ID.
5. Réactiver Tailscale.
6. Vérifier : l'appli s'ouvre sur Aujourd'hui, et Réglages (⚙) affiche « Serveur joignable » ; dans Safari, Partager › **Hippo** ouvre le formulaire de l'extension.
7. Ouvrir l'appli une fois, puis, au besoin, ajouter le widget (ci-dessous).

**Mise à jour du 19 décembre 2026 (notification du matin, change `morning-notification`)** : cette version ajoute des capacités natives (notifications locales, tâche de fond). Il faut reconstruire le `.ipa` et le réinstaller (« Construire le `.ipa` », puis « Installer »). Au premier lancement, iOS demande d'autoriser les notifications de Hippo. Si SideStore refuse de signer cette version, le signaler : elle n'ajoute aucun entitlement, mais sa signature par le compte gratuit n'a pas encore été vérifiée.

SideStore ajoute l'identifiant d'équipe à la fin des identifiants de bundle (`….spike.<équipe>` en E1). Seule la signature par Xcode en dépend, pour donner le même identifiant (`app/app.config.ts`, section 3).

### Ajouter le widget

Le widget de l'édition montre l'édition du matin sur l'écran d'accueil : combien d'événements restent non lus et, en taille moyenne, les titres des trois premiers ([spec](spec-v1.md#widget-de-lédition)).

1. Sur l'écran d'accueil, appui long sur un espace vide › **Modifier** › **Ajouter un widget**.
2. Chercher **Hippo**, choisir la petite ou la moyenne taille, puis **Ajouter le widget**.
3. Toucher un titre ouvre l'événement ; toucher ailleurs ouvre Aujourd'hui.

Le widget lit le serveur lui-même : il lui faut Tailscale actif. Quand il ne peut pas joindre le serveur, il garde le dernier état reçu et dit depuis quand (« il y a 2 h »). « Accès refusé » : le token du widget n'est plus celui du serveur ; reconstruire avec le bon token (ci-dessous).

### Changer d'URL ou de token

L'URL et le token sont figés dans l'appli, l'extension et le widget au build ([ADR-0014](adr/0014-extension-de-partage-autonome.md)). Les changer demande un **nouveau build** : reprendre « Construire le `.ipa` » avec les nouvelles valeurs, puis « Installer ». Les identifiants de bundle ne changent pas : aucun nouvel App ID n'est consommé. Le trousseau du Mac garde les anciennes valeurs pour `make install-iphone` : les changer aussi, avec `app/scripts/install-iphone.sh --forget` (section 3).

**Avant** de changer le token sur le NAS et d'installer le nouveau build : ouvrir l'appli, Tailscale actif, et attendre que le bloc « À envoyer » disparaisse (copier puis retirer une capture refusée). Les captures et les modifications pas encore envoyées sont perdues au changement d'URL ou de token (RG-06, RG-102).

## 6. Rafraîchir chaque semaine

iOS ne garde **qu'un seul VPN actif**. LocalDevVPN (pour SideStore) et Tailscale (pour joindre le NAS) s'excluent (ADR-0013).

1. En Wi-Fi, ouvrir LocalDevVPN › **Connect**. Tailscale se coupe.
2. SideStore › My Apps › **Refresh All** (ou le compteur **7 DAYS** de chaque appli).
3. Ouvrir Tailscale et le réactiver. LocalDevVPN se coupe.
4. Vérifier : l'appli joint le serveur.

Vérifié en E1 le 2026-10-27. Le rafraîchissement automatique en arrière-plan n'avait pas encore été observé à cette date : à revoir avant l'expiration du 2026-11-03.

Une appli expirée ne fait rien perdre : les données sont sur le NAS, sauf les captures et les modifications pas encore envoyées, qui attendent dans l'appli (RG-06, RG-102) : ne pas la supprimer.

## Limites du compte gratuit

| Limite | Effet | Parade |
| --- | --- | --- |
| 3 applis actives, SideStore compris | il reste 2 places | ne garder que Hippo |
| 10 identifiants d'appli (App ID) par période de 7 jours | chaque installation sous un **nouvel** identifiant en consomme ; chaque extension compte aussi (2 App ID par installation vus en E1 ; 3 avec le widget de l'édition) | ne jamais changer les identifiants de bundle de l'appli, de l'extension et du widget |
| Expiration après 7 jours | l'appli ne s'ouvre plus | rafraîchir chaque semaine (section 6) |
| Pas d'App Groups fiables, pas de push | — | extension et widget autonomes, sans App Group, et n'en ajouter aucun (ADR-0014, ADR-0049) ; notifications locales (ADR-0013) : la notification du matin (RG-135) est faite par l'iPhone, sans entitlement APNs ni service extérieur, et ne demande rien au compte |

## En cas de problème

| Symptôme | Piste |
| --- | --- |
| L'extension n'apparaît pas dans la feuille de partage | feuille de partage › **Modifier les actions** › activer « Hippo » |
| L'extension n'est pas proposée pour deux photos, un fichier ou un PDF de Fichiers | normal : elle accepte un lien, un texte ou une seule image ([spec](spec-v1.md#application-mobile)) |
| « Serveur injoignable » dans l'extension | Tailscale actif sur l'iPhone ? LocalDevVPN coupé ? `Tailscale serve status` sur le Mac ? Le service tourne sur le NAS ? |
| « Accès refusé » dans l'extension | le token de l'appli n'est plus celui du serveur : reconstruire avec le bon token (section 5, « Changer d'URL ou de token ») |
| Hippo n'est pas dans la galerie des widgets | ouvrir l'appli une fois après l'installation ; sinon, vérifier que SideStore a gardé les extensions (« Keep app extension ») : réinstaller le `.ipa` en le choisissant |
| « Serveur injoignable » ou « il y a … » sur le widget | Tailscale actif sur l'iPhone ? LocalDevVPN coupé ? Le widget montre le dernier état reçu jusqu'à sa prochaine lecture ; ouvrir puis quitter l'appli lui en demande une |
| « Accès refusé » sur le widget | comme pour l'extension : reconstruire avec le bon token |
| `make ipa` : « HIPPO_API_TOKEN is missing » ou « must have at least 32 characters » | token non défini dans ce terminal, ou mal collé : reprendre l'étape 2 de « Construire le `.ipa` » |
| SideStore : erreur de connexion ou d'AFC | LocalDevVPN connecté **et** Wi-Fi actif ; sinon remplacer le fichier d'appairage |
| SideStore : « Failed to sign in », erreur `-80045` | voir ci-dessous |
| SideStore : « Your account information was entered incorrectly » (`-20970`), alors que le mot de passe est juste | voir ci-dessous |
| `make install-iphone` s'arrête | le message dit quoi faire ; le détail d'une construction échouée est dans `app/build/install-iphone.log` |
| L'appli ne s'ouvre plus | elle a expiré : rafraîchir (section 6), ou `make install-iphone` si SideStore est en panne (section 3) |
| La notification du matin n'arrive pas | Réglages d'iOS › Notifications › Hippo : autoriser ; puis Réglages de Hippo › « Le matin » : « Prévenir quand l'édition est prête » allumé, heure voulue. Elle n'arrive pas non plus le matin où l'édition est déjà terminée, ni après 7 jours sans que l'appli soit ouverte ou réveillée par iOS (RG-135) |
| La notification montre encore l'ancienne icône après une mise à jour | iOS la garde en mémoire, alors que l'écran d'accueil montre la nouvelle : éteindre puis rallumer l'iPhone (reproduit au simulateur sous iOS 27, le 25 décembre 2026) |
| La notification dit « L'édition du matin · Ouvre Hippo pour la recevoir. », sans les nombres | l'iPhone n'a pas pu chercher l'édition en arrière-plan avant l'heure : Actualisation en arrière-plan coupée pour Hippo (Réglages d'iOS › Général), Tailscale coupé, mode économie d'énergie, ou iOS qui ne l'a pas lancée. Rien à réparer : le texte ne promet alors rien, et l'édition arrive à l'ouverture |

### Erreur `-80045` à la connexion de SideStore

Apple refuse ces connexions depuis mi-octobre 2026. Le contournement de [SideStore#1675](https://github.com/SideStore/SideStore/issues/1675) a marché le 2026-10-26. Dans SideStore, LocalDevVPN connecté :

1. User Customizations › désactiver **On-Device Anisette** ; accepter le redémarrage.
2. Anisette servers › choisir le n° 5, **SideStore (New)** ; tout en bas, désactiver **Enable auto rotation**.
3. User Customizations › Anisette client configuration › **Remote server sync** › **Fetch**, puis **Save as overrides**.
4. User Customizations › **Reset adi.pb**.
5. Se reconnecter : c'est plus lent que d'habitude.

Si ça ne suffit plus : réinstaller l'appli depuis le Mac chaque semaine (section 3). C'est possible, mais demande le Mac : ADR-0013 l'avait écarté pour cette raison.

### Erreur `-20970` à la connexion de SideStore

Depuis le 25 décembre 2026 environ, Apple refuse la connexion de SideStore avec ce message, même quand le mot de passe est juste ([SideStore#1861](https://github.com/SideStore/SideStore/issues/1861)). Aucune version corrigée n'était sortie le 30 décembre 2026.

- Ne pas insister : trop d'échecs peuvent verrouiller l'identifiant Apple. Ne pas changer de mot de passe, ne révoquer aucun certificat.
- Ne supprimer ni Hippo ni SideStore, et ne pas se déconnecter de SideStore s'il est encore connecté.
- En attendant, installer depuis le Mac (section 3). C'est un dépannage : ADR-0013 reste la règle, et SideStore reprend quand une version corrigée sort.
