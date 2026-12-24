# Runbook NAS — installer, vérifier, mettre à jour Hippo

Procédure pour faire tourner Hippo sur le NAS (Ugreen DXP4800 Plus, UGOS Pro), le joindre en HTTPS par Tailscale, le sauvegarder, le mettre à jour (chaque nuit tout seul, ou à la main), revenir en arrière et restaurer une sauvegarde. Elle sert à Ghislain, seul, sans l'agent ([ADR-0015](adr/0015-reseau-tailscale.md), [ADR-0019](adr/0019-deploiement-docker-nas.md), [ADR-0038](adr/0038-limite-memoire-384-mo.md), [ADR-0039](adr/0039-sauvegardes-sur-le-nas.md), [ADR-0040](adr/0040-mise-a-jour-automatique-de-nuit.md)).

> **État** : écrite le 2026-11-07 par le change `deploy-nas` (E6-01, E6-02, E6-04), à suivre une première fois pendant sa QA. Les libellés des écrans d'UGOS Pro sont donnés à titre indicatif : la QA les corrige.
>
> **Sauvegardes** : ajoutées le 2026-11-12 par le change `nightly-backup` (E6-03), à suivre une première fois pendant sa QA. Hippo se sauvegarde chaque nuit et avant chaque mise à jour dans le dossier partagé `Sauvegardes/hippo` du NAS ; les sauvegardes ne quittent jamais le NAS (section 9). Une installation antérieure à ce change passe d'abord par la section 7, « Mise à jour qui installe les sauvegardes ».
>
> **Mise à jour automatique** : ajoutée le 2026-11-24 par le change `nightly-update` (E6-05), à suivre une première fois pendant sa QA. Chaque nuit à 4 h, le NAS installe seul la dernière version publiée, après une sauvegarde (section 11). Elle reste suspendue tant que `HIPPO_IMAGE_TAG` épingle un `sha-…`.

Conventions de ce document :

- Les commandes marquées « NAS » se tapent dans une session SSH sur le NAS ; celles marquées « Mac » dans un terminal du Mac.
- Le dossier du projet (`$HIPPO_DIR`) est fermé au compte administrateur (section 1, point 5) : on n'y entre jamais par `cd`. Chaque commande passe par `sudo` avec des chemins absolus, et Compose par `sudo docker compose -f "$HIPPO_DIR/docker-compose.yml"`, qui prend ce dossier comme dossier du projet et y lit `.env`. Un glob (`*`) ou une redirection (`>`) vers ce dossier ne marche qu'à l'intérieur d'un `sudo sh -c`, ou avec `sudo tee`.
- `<volume>`, `<tailnet>`, `<sha>`, `<tag>`, `<nom>` sont à remplacer. Rien de personnel (nom du tailnet, adresses, clés) ne s'écrit dans le dépôt, qui est public ([ADR-0027](adr/0027-depot-public.md)).
- Un **journal d'exploitation**, hors du dépôt (une note du gestionnaire de mots de passe convient), garde pour chaque installation ou mise à jour : la date, le SHA des fichiers récupérés, le tag de l'image, et ce qui a été fait.

## Ce qu'il faut

| Élément | Où | Coût |
| --- | --- | --- |
| UGOS Pro, appli Docker installée | NAS | gratuit |
| Accès SSH d'un compte administrateur (avec `sudo`) | NAS | gratuit |
| Compte Tailscale existant (le NAS et les iPhones y sont déjà), HTTPS activé | console Tailscale | gratuit |
| Tailscale sur l'iPhone et sur le Mac | iPhone, Mac | gratuit |
| Clé d'API Anthropic dédiée au NAS, crédits prépayés **sans recharge automatique** ([ADR-0021](adr/0021-garde-fous-couts.md)) | console Anthropic | la consommation (0,85 à 1,25 $ par mois attendus) |
| Gestionnaire de mots de passe | Mac, iPhone | — |

## 0. Prérequis et vérifications (une fois)

1. **SSH** : UGOS › Panneau de configuration › Terminal › activer SSH. Depuis le Mac :

   ```bash
   ssh <admin>@<adresse-locale-du-nas>
   ```

   `<admin>` : le compte administrateur d'UGOS. `<adresse-locale-du-nas>` : l'adresse qu'utilise le navigateur pour ouvrir l'interface d'UGOS, sans `http://` ni `:port` (par exemple `192.168.1.20`) ; sinon UGOS › Panneau de configuration › Réseau, ou la liste des appareils de la box. Hors de chez soi, le nom Tailscale du NAS (console Tailscale › Machines) marche aussi, Tailscale actif sur le Mac.

   SSH peut être coupé entre deux mises à jour : l'exploitation courante passe par l'interface Docker (section 6).

2. **Architecture et Docker** (NAS) :

   ```bash
   uname -m
   ```

   ```bash
   sudo docker compose version
   ```

   Attendu : `x86_64`, et Docker Compose **v2.17 ou plus récent** (le compose utilise `depends_on` avec `restart: true`). Plus ancien : mettre à jour l'appli Docker depuis le centre d'applications d'UGOS avant de continuer.

3. **Périphérique TUN** (NAS), nécessaire au conteneur Tailscale :

   ```bash
   ls -l /dev/net/tun
   ```

   Attendu : un périphérique `crw-…`. Absent : s'arrêter et le signaler (le Tailscale du NAS l'utilise d'ordinaire, il devrait exister).

4. **Volumes et dossiers partagés** (NAS) :

   ```bash
   ls -d /volume*/*/
   ```

   Repérer le dossier partagé qui accueillera Hippo (par exemple `/<volume>/docker`, créé par l'appli Docker), et celui de ses sauvegardes, `Sauvegardes` (créé à la section 1, point 4, s'il n'existe pas). Chacun doit être :
   - **réservé à l'administrateur** (aucun autre utilisateur, pas d'accès invité) : les sauvegardes contiennent tous les éléments, privés compris (RG-98) ;
   - **exclu de toute tâche de synchronisation ou de sauvegarde vers le cloud** d'UGOS (applis de synchronisation et de sauvegarde, libellés à confirmer pendant la QA) : la base, les images et leurs sauvegardes ne quittent jamais le NAS (RG-92). Il n'y a **aucune copie externe** ([ADR-0039](adr/0039-sauvegardes-sur-le-nas.md)) ;
   - sur un **volume local** du NAS, pas sur un partage réseau monté : le verrou des sauvegardes n'y est pas fiable.

   Une tâche existante qui inclut l'un de ces dossiers : l'en exclure, ou s'arrêter et le signaler.

5. **Alimentation** : UGOS › Panneau de configuration › Matériel et alimentation. Aucune extinction ni mise en veille programmée entre 2 h et 4 h 30 : le batch de nuit (2 h), les couvertures des images et des liens déjà là (2 h 15), la sauvegarde de nuit (3 h) et la mise à jour automatique (4 h) manqués ne sont pas rattrapés, ils partent la nuit suivante (RG-30, RG-147, RG-98, RG-99).

6. **Console Tailscale** ([login.tailscale.com/admin](https://login.tailscale.com/admin)) :
   - **Machines** : aucune machine ne s'appelle déjà `hippo` (par exemple un essai depuis le Mac). Sinon, la supprimer d'abord : la nouvelle s'appellerait `hippo-1`, et ce nom finirait dans les journaux publics de certificats et dans l'adresse compilée dans l'appli.
   - **DNS** : MagicDNS activé, **HTTPS Certificates** activé (fait en E1, voir le [runbook iOS](runbook-ios.md#2-tailscale-en-https-une-fois)). Ne rien changer d'autre dans le tailnet.

## 1. Dossier, droits et fichiers (une fois)

1. Choisir le dossier de Hippo et le SHA des fichiers à récupérer. Le SHA est celui d'un commit de `main` (page [Commits](https://github.com/ghislain95/hippo/commits/main), bouton « copier le SHA complet ») ; pendant la QA du change `deploy-nas`, le dernier commit de sa PR. Toujours un SHA, jamais un nom de branche : une branche fusionnée disparaît. Les variables ne vivent que le temps de la session SSH : les redéfinir à chaque connexion.

   NAS :

   ```bash
   HIPPO_DIR=/<volume>/docker/hippo
   ```

   ```bash
   SHA=<sha complet du commit>
   ```

2. Créer les dossiers et récupérer les trois fichiers versionnés (NAS) :

   ```bash
   sudo mkdir -p "$HIPPO_DIR/data" "$HIPPO_DIR/tailscale/state" "$HIPPO_DIR/tailscale/config" "$HIPPO_DIR/copies"
   ```

   ```bash
   for f in docker-compose.yml tailscale/config/serve.json .env.example; do sudo curl -fsSL -o "$HIPPO_DIR/$f" "https://raw.githubusercontent.com/ghislain95/hippo/$SHA/infra/$f" || echo "ÉCHEC $f"; done
   ```

3. Donner `data/` à l'utilisateur de l'image (uid 65532, non root) et fermer les dossiers sensibles (NAS) :

   ```bash
   sudo chown -R 65532:65532 "$HIPPO_DIR/data" && sudo chmod 700 "$HIPPO_DIR/tailscale/state" "$HIPPO_DIR/copies"
   ```

   ```bash
   sudo ls -ldn "$HIPPO_DIR/data" "$HIPPO_DIR/tailscale/state" "$HIPPO_DIR/copies"
   ```

   Attendu : `data` appartient à `65532 65532` ; `tailscale/state` et `copies` en `drwx------`, sans `+` à la fin (un `+` signale une ACL d'UGOS qui ouvre le dossier à d'autres comptes). Si `data` n'appartient pas à 65532 (les droits des dossiers partagés d'UGOS peuvent l'emporter), s'arrêter : SQLite ne pourra pas créer la base. `data/` doit exister **avant** le premier démarrage : créé par Docker, il appartiendrait à root.

4. **Dossier des sauvegardes** (une fois, avant le `.env` de la section 2 et avant tout démarrage) : le compose refuse de démarrer si le dossier n'existe pas, et Hippo refuse de démarrer s'il ne peut pas y écrire.
   - Créer le dossier partagé `Sauvegardes` dans UGOS s'il n'existe pas : Panneau de configuration › Dossiers partagés › Créer (libellés indicatifs), sur le même volume que `docker`, réservé à l'administrateur, sans synchronisation ni sauvegarde cloud (section 0, point 4).
   - Vérifier qu'il existe (NAS) :

   ```bash
   sudo ls -ld /<volume>/Sauvegardes
   ```

   Attendu : un dossier. Absent : le créer dans UGOS d'abord ; un `mkdir` le créerait hors des dossiers partagés d'UGOS.

   - Créer le sous-dossier de Hippo, le donner à l'utilisateur de l'image (uid 65532) et le fermer aux autres. NAS :

   ```bash
   SAUVEGARDES=/<volume>/Sauvegardes/hippo
   ```

   ```bash
   sudo mkdir -p "$SAUVEGARDES" && sudo chown 65532:65532 "$SAUVEGARDES" && sudo chmod 750 "$SAUVEGARDES" && sudo ls -ldn "$SAUVEGARDES"
   ```

   Attendu : `drwxr-x---`, propriétaire `65532 65532`, **sans `+` à la fin**. Un `+` signale une ACL d'UGOS, qui peut ouvrir les sauvegardes à d'autres comptes ou empêcher Hippo d'y écrire : s'arrêter et le signaler. Comme `HIPPO_DIR`, la variable `SAUVEGARDES` se redéfinit à chaque session SSH.

5. **Fermer le dossier du projet au compte administrateur** (une fois, après les points 2 à 4). Chaque nuit, root lit ce dossier et démarre le compose qu'il contient (section 11) : un autre compte qui pourrait y écrire deviendrait root. Or UGOS pose sur les dossiers du partage `docker` sa propre ACL, que `getfacl` ne montre pas et que `ls` signale par un `+`. Constaté sur le NAS le 24 novembre 2026 : avant ce réglage, le compte administrateur pouvait écrire dans `hippo` et dans `tailscale/config` malgré des droits `rwx------` de root.

   - **Dans UGOS** (libellés relevés le 24 novembre 2026) : gestionnaire de fichiers › `docker` › clic droit sur `hippo` › Propriétés › Permissions. Mettre la ligne du compte administrateur (`<admin>`) en « Accès interdit » ; la ligne de rôle « Administrateur » n'est pas cliquable, et « Utilisateur standard » est déjà en « Accès interdit ». « Autorisations appliquées à » : **Remplacer**, puis Confirmer.
   - **Remplacer l'ACL par les droits Linux** : sur UGOS, un `chmod` fait disparaître le `+`. `.env` n'existe pas encore : la section 2 lui donne ses droits. `data/` n'est pas touché. NAS :

   ```bash
   sudo chmod 700 "$HIPPO_DIR" "$HIPPO_DIR/tailscale" "$HIPPO_DIR/tailscale/state" "$HIPPO_DIR/copies" && sudo chmod 755 "$HIPPO_DIR/tailscale/config" && sudo chmod 600 "$HIPPO_DIR/docker-compose.yml" "$HIPPO_DIR/.env.example" && sudo chmod 644 "$HIPPO_DIR/tailscale/config/serve.json"
   ```

   - **Vérifier** (NAS) :

   ```bash
   sudo ls -ldn "$HIPPO_DIR" "$HIPPO_DIR/tailscale" "$HIPPO_DIR/tailscale/config" "$HIPPO_DIR/docker-compose.yml" "$HIPPO_DIR/.env.example" "$HIPPO_DIR/tailscale/config/serve.json"
   ```

   Attendu : propriétaire `0 0` partout, et aucun `+` à la fin des droits : `drwx------` pour le dossier et `tailscale`, `drwxr-xr-x` pour `tailscale/config`, `-rw-------` pour les deux fichiers du dossier, `-rw-r--r--` pour `serve.json`. `data/` garde son `+` : normal, il n'est pas contrôlé.

   - **L'essai qui fait foi** : écrire **sans `sudo`**, avec le compte administrateur. NAS :

   ```bash
   touch "$HIPPO_DIR/essai-ecriture"
   ```

   ```bash
   touch "$HIPPO_DIR/tailscale/config/essai-ecriture"
   ```

   Attendu, deux fois : `Permission denied`. Le second confirme surtout que le compte ne traverse plus `$HIPPO_DIR` ; les droits propres de `tailscale/config` se vérifient par l'absence de `+` (`ls -ldn`, ci-dessus). Un `touch` qui réussit : effacer le fichier (`sudo rm "$HIPPO_DIR/essai-ecriture"`, ou celui de `tailscale/config`), refaire le réglage dans UGOS et le `chmod`, puis l'essai. Jamais `test -w` ni `setpriv … test -w` pour cette vérification : ils ne voient pas l'ACL d'UGOS.

   Ensuite, le compte administrateur ne peut plus entrer dans `$HIPPO_DIR` (`cd` : `Permission denied`), ni l'ouvrir dans le gestionnaire de fichiers d'UGOS ou par SMB : c'est voulu. Toutes les commandes de ce runbook passent donc par `sudo` et des chemins absolus (conventions, en tête). Un **nouveau compte administrateur** créé plus tard dans UGOS reçoit par défaut la lecture et l'écriture sur `hippo` : refaire ce point pour lui.

6. Noter dans le journal : date, `SHA`.

## 2. Fichier `.env` (une fois)

1. Créer le fichier, lisible par root seul (NAS) :

   ```bash
   sudo cp "$HIPPO_DIR/.env.example" "$HIPPO_DIR/.env" && sudo chmod 600 "$HIPPO_DIR/.env"
   ```

2. Générer le token d'API **propre au NAS** (pas celui du Mac). Mac :

   ```bash
   openssl rand -hex 32
   ```

   Le ranger dans le gestionnaire de mots de passe (« Hippo NAS — API_TOKEN ») : l'appli le recevra à son build (E5-02).

3. Choisir la version de Hippo à faire tourner. Le programme arrive sous forme d'**image Docker**, téléchargée depuis GitHub. Chaque version porte une étiquette (un **tag**) de la forme `sha-<7 caractères>` : les 7 premiers caractères du commit qui l'a construite. `latest` désigne toujours la dernière version publiée par `main`. À l'installation, le NAS épingle un `sha-…` précis : la mise à jour automatique reste suspendue (frein à main) jusqu'à ce que la section 11 passe à `latest`.
   - Ouvrir la page du paquet [ghcr.io/ghislain95/hippo](https://github.com/ghislain95/hippo/pkgs/container/hippo) et prendre le tag `sha-…` le plus récent.
   - Une image n'est construite que quand le backend ou un fichier de déploiement change (`docker-compose.yml`, `serve.json`, `.env.example`, `infra/hippo-update.sh`) : ce tag diffère donc, le plus souvent, du `SHA` de la section 1 (qui sert aux fichiers de configuration). C'est normal.
   - Vérifier que ce tag existe pour le processeur du NAS (amd64), en remplaçant `<tag>` (NAS) :

   ```bash
   sudo docker manifest inspect ghcr.io/ghislain95/hippo:<tag> | grep -c '"amd64"'
   ```

   Attendu : `1` (ou plus). Une erreur « no such manifest » : le tag n'existe pas.

4. Éditer le fichier (NAS, `vi` ou `nano` selon ce qu'UGOS propose) :

   ```bash
   sudo vi "$HIPPO_DIR/.env"
   ```

   | Variable | Valeur |
   | --- | --- |
   | `API_TOKEN` | le token du point 2 |
   | `ANTHROPIC_API_KEY` | **vide** en phase 1 (section 4) : rien ne peut partir vers l'IA |
   | `MISTRAL_API_KEY` | facultative, à **ajouter** (le fichier d'exemple ne la donne qu'en commentaire) : la clé de la voix des reels, section 13. Sans cette ligne, aucun reel n'est écouté et tout le reste marche |
   | `BATCH_SCHEDULE` | `"0 2 * * *"` (heure de Paris) |
   | `BACKUP_SCHEDULE` | `"0 3 * * *"` (heure de Paris) ; seule la forme quotidienne `M H * * *` est acceptée, toute autre empêche Hippo de démarrer |
   | `BACKUP_HOST_DIR` | `/<volume>/Sauvegardes/hippo`, le dossier de la section 1, point 4 ; obligatoire, le compose refuse de démarrer sans. Jamais `BACKUP_DIR` ni `DATA_DIR` dans ce fichier : l'image les fixe |
   | `MONTHLY_BUDGET_USD` | `7` (au-delà, plus d'analyse jusqu'au 1er du mois suivant, RG-81) |
   | `TZ` | `Europe/Paris` |
   | `TS_AUTHKEY` | la clé de la section 3, puis **effacée** après l'enrôlement (section 4) |
   | `HIPPO_IMAGE_TAG` | `sha-<7 caractères>` du point 3 ; obligatoire, le compose refuse de démarrer sans. C'est aussi le frein à main de la mise à jour automatique : `latest` la met en marche, un `sha-…` la suspend (section 11) |

5. Vérifier que `.env` n'est lisible que par root (NAS) :

   ```bash
   sudo ls -ln "$HIPPO_DIR/.env"
   ```

   Attendu : `-rw-------`, propriétaire `0 0`, sans `+` à la fin.

6. Noter dans le journal : le tag de l'image.

## 3. Clé d'authentification Tailscale (une fois)

Console Tailscale › Settings › Keys › **Generate auth key** :

- **Reusable** : non (usage unique) ;
- **Ephemeral** : non (le nœud doit survivre à un redémarrage) ;
- **Pre-approved** : oui, si l'approbation des appareils est activée sur le tailnet ;
- **Tags** : aucun (pas d'ACL à toucher) ;
- **Expiration** : 1 jour suffit, la clé sert dans l'heure.

La coller dans `TS_AUTHKEY` du `.env`. Elle ne sert qu'au premier démarrage : le compose demande à Tailscale de ne l'utiliser qu'une fois (`TS_AUTH_ONCE`), puis l'identité du nœud vit dans `tailscale/state`.

## 4. Premier démarrage, phase 1 : sans clé Anthropic

1. Tirer les images et démarrer (NAS) :

   ```bash
   sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" pull && sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" up -d
   ```

   Un tag absent fait échouer le `pull` (« manifest unknown ») : revoir la section 2, point 3.

2. Attendre une minute, puis vérifier l'état (NAS) :

   ```bash
   sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" ps
   ```

   Attendu, colonne STATUS : `Up …` pour `hippo-tailscale-1`, `Up … (healthy)` pour `hippo-hippo-1`.

3. Lire les logs de Hippo (NAS) :

   ```bash
   sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" logs --tail 30 hippo
   ```

   Attendu, en JSON, une ligne par évènement :
   - `"msg":"hippo started"` avec `"version"` : le SHA complet, qui **commence par** les 7 caractères du tag ;
   - `"msg":"analysis prices"` avec le modèle et les deux prix ;
   - `"msg":"no ANTHROPIC_API_KEY: the nightly analysis sends nothing"` (attendu en phase 1) ;
   - `"msg":"backup scheduled"` avec `"backup_schedule"` et `"next_run"` : la prochaine sauvegarde de nuit, en UTC ;
   - `"msg":"purge tombstones"` : les éléments, catégories, types et tags supprimés depuis plus de 30 jours, effacés pour de bon (à 0 sur une base neuve) ; s'il y en a, `"msg":"removed orphan images"` avec `"count"` : des images qu'aucun élément ne référence plus, retirées.

   Aucune ligne ne contient de token, de clé ni de contenu d'élément.

4. Lire les logs de Tailscale (NAS) :

   ```bash
   sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" logs --tail 50 tailscale
   ```

   Chercher la connexion réussie et la prise en compte de `serve.json`. La console Tailscale montre une nouvelle machine `hippo`, connectée.

5. **Désactiver l'expiration de clé** du nœud : console Tailscale › Machines › `hippo` › ⋯ › **Disable key expiry** (réglage de la machine, pas du tailnet). Sans ça, Hippo décroche du tailnet au bout de 180 jours.

6. **Effacer la clé consommée** : dans `.env`, laisser `TS_AUTHKEY=` vide, puis (NAS) :

   ```bash
   sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" up -d
   ```

   Le conteneur Tailscale est recréé, Hippo le suit. Vérifier dans la console que `hippo` reste connecté, **sans** nouvelle machine `hippo-1`. Si ce n'est pas le cas, voir la section 10.

7. **Depuis l'iPhone** : LocalDevVPN (le VPN de SideStore) coupé, Tailscale actif ([ADR-0013](adr/0013-distribution-ios-gratuite.md) : iOS n'a qu'un VPN à la fois). Dans Safari, ouvrir `https://hippo.<tailnet>.ts.net/healthz`. Attendu : `{"status":"ok","version":"<SHA complet>"}`. Le tout premier appel peut prendre une dizaine de secondes, le temps que Tailscale obtienne le certificat : recharger.

8. **Depuis le Mac** (« Use Tailscale DNS » actif dans Tailscale, voir le [runbook iOS](runbook-ios.md#2-tailscale-en-https-une-fois)) : une capture authentifiée, une note fictive **marquée privée** (jamais envoyée à l'IA, RG-12). Ces commandes se tapent dans un terminal **du Mac**, pas dans la session SSH : le NAS lui-même ne résout pas les noms `*.ts.net`. Le token est lu sans écho, pour ne pas finir dans l'historique du shell : la commande `read` attend qu'on colle le token (rien ne s'affiche) puis qu'on appuie sur `Entrée`. Mac :

   ```bash
   read -rs HIPPO_TOKEN && export HIPPO_TOKEN
   ```

   ```bash
   curl -sS -w '\nHTTP %{http_code}\n' https://hippo.<tailnet>.ts.net/api/items -H "Authorization: Bearer $HIPPO_TOKEN" -H 'Content-Type: application/json' -d '{"note":"Note fictive de test d installation","is_private":true}'
   ```

   Attendu : `HTTP 201` et l'élément en JSON (`"status":"queued"`, `"is_private":true`). Sans token, ou avec un mauvais token : `HTTP 401`.

9. **Le port en clair est fermé** (Mac). Les deux commandes doivent **échouer** (connexion refusée ou délai dépassé) :

   ```bash
   curl -m 5 http://hippo.<tailnet>.ts.net:8080/healthz
   ```

   ```bash
   curl -m 5 http://hippo.<tailnet>.ts.net/healthz
   ```

10. **Redémarrages** :
    - redémarrer le projet (NAS) puis refaire le point 7 :

      ```bash
      sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" restart
      ```

    - redémarrer le NAS (UGOS › menu › Redémarrer), attendre, puis refaire le point 7 : les deux conteneurs repartent seuls (`restart: unless-stopped`).

## 5. Phase 2 : clé Anthropic et test de bout en bout

1. Console Anthropic : une clé **dédiée au NAS** (nommée par exemple `hippo-nas`), sur le compte aux crédits prépayés sans recharge automatique. La ranger dans le gestionnaire de mots de passe.
2. La poser dans `ANTHROPIC_API_KEY` du `.env`, puis (NAS) :

   ```bash
   sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" up -d && sleep 20 && sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" logs --tail 20 hippo
   ```

   Attendu : `hippo started`, et **plus** la ligne `no ANTHROPIC_API_KEY`.

3. **Test payant de bout en bout** (accepté le 2026-11-07, moins de 0,01 $) : un lien public et une image, tous deux fictifs, partent dans le batch de 2 h. Chaque capture porte un `client_id` fixe, pour la relire le lendemain. Mac :

   ```bash
   curl -sS -w '\nHTTP %{http_code}\n' https://hippo.<tailnet>.ts.net/api/items -H "Authorization: Bearer $HIPPO_TOKEN" -H 'Content-Type: application/json' -d '{"url":"https://fr.wikipedia.org/wiki/SQLite","client_id":"01K9NASTEST000000000000001"}'
   ```

   Pour l'image, une capture d'écran sans rien de personnel (par exemple de cette même page), enregistrée sous `~/Desktop/test-hippo.png`. Mac :

   ```bash
   curl -sS -w '\nHTTP %{http_code}\n' https://hippo.<tailnet>.ts.net/api/items -H "Authorization: Bearer $HIPPO_TOKEN" -F image=@"$HOME/Desktop/test-hippo.png" -F client_id=01K9NASTEST000000000000002
   ```

   Attendu : `HTTP 201` pour les deux.

4. **Le lendemain matin**, les logs de la nuit (NAS) :

   ```bash
   sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" logs --since 24h hippo | grep -E '"analysis (pass|follow-up)"'
   ```

   Attendu : une ligne `analysis pass` vers 2 h avec `"submitted":2` et `"images_without_copy":0` (son `duration_ms` mesure l'envoi, copie de l'image comprise) ; puis une ligne `analysis follow-up` avec `"analyzed":2` et `cost_usd`. Trois éléments existent (la note privée de la phase 1 en plus) et deux seulement sont partis : la preuve, en vrai, qu'un élément privé n'est pas envoyé (RG-12). Relire chaque élément en **rejouant** sa capture avec le même `client_id` (RG-08) : la réponse `HTTP 200` porte `"status":"analyzed"`, le type, la catégorie, les tags et la fiche. Mac :

   ```bash
   curl -sS -w '\nHTTP %{http_code}\n' https://hippo.<tailnet>.ts.net/api/items -H "Authorization: Bearer $HIPPO_TOKEN" -H 'Content-Type: application/json' -d '{"url":"https://fr.wikipedia.org/wiki/SQLite","client_id":"01K9NASTEST000000000000001"}'
   ```

   Pour l'image, rejouer la commande `-F` du point 3 telle quelle. La console Anthropic › Coût, filtrée sur la clé, montre la dépense quelques heures plus tard.

5. Noter dans le journal : `duration_ms`, `cost_usd`, et le constat (fiches lisibles ou non).

6. **Repartir d'une base vierge**, pour que les éléments fictifs ne restent pas dans la bibliothèque (la suppression d'un élément arrive avec E4). La dépense du mois comptée par Hippo pour le budget (RG-81) repart aussi de zéro : moins de 0,01 $ d'écart avec la console Anthropic, sans effet. NAS :

   ```bash
   sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" stop hippo && sudo mv -n "$HIPPO_DIR/data" "$HIPPO_DIR/copies/data-test-$(date +%F-%H%M)" && sudo mkdir "$HIPPO_DIR/data" && sudo chown 65532:65532 "$HIPPO_DIR/data" && sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" up -d
   ```

   Vérifier `/healthz` depuis l'iPhone, puis supprimer la copie de test quand tout va bien :

   ```bash
   sudo rm -r "$HIPPO_DIR/copies/data-test-<date>"
   ```

## 6. Au quotidien : l'interface Docker d'UGOS

- **Logs** : appli Docker › Conteneurs › `hippo-hippo-1` › Journal. Une ligne JSON par évènement (`time`, `level`, `msg`, puis des identifiants et des compteurs) ; jamais de secret ni de contenu d'élément. Les logs tournent seuls (3 fichiers de 10 Mo par conteneur).
- **Santé** : la colonne d'état montre `healthy`. Limite connue : la sonde interroge Hippo de l'intérieur ; elle reste verte même si le nœud Tailscale est hors ligne. Le vrai test reste `/healthz` depuis l'iPhone.
- **Redémarrer** : dans l'onglet Conteneurs, `hippo-hippo-1` seul. Les deux conteneurs ensemble : en SSH, `sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" restart`. L'appli ne montre pas de projet `hippo` (constaté le 25 novembre 2026, après la première mise à jour automatique ; on ne sait pas si elle en montrait un avant) , sans doute parce que Hippo est lancé en ligne de commande et que ses conteneurs pointent vers des fichiers de `/var/lib/hippo-update` (section 11). **Jamais `hippo-tailscale-1` seul** : il porte le réseau de Hippo, qui perdrait sa connexion sans que sa sonde ne le voie.
- **Sauvegardes** : dans le journal de `hippo-hippo-1`, la ligne `backup scheduled` au démarrage (prochaine sauvegarde de nuit), puis chaque nuit une ligne `backup` avec son `outcome` (section 9). La sortie d'une sauvegarde lancée à la main (section 7, point 5) ne va pas dans ce journal : elle s'affiche dans la session SSH.
- **Veille** : toutes les 2 heures, une ligne `news round` ; chaque matin après 5 h, une ligne `news edition made` (section 12).
- **Mise à jour automatique** : son journal n'est pas dans l'interface Docker ; il se lit en SSH (section 11).
- **Gestionnaire de fichiers d'UGOS, SMB** : le dossier du projet `hippo` ne s'ouvre plus pour le compte administrateur (section 1, point 5) : c'est voulu.
- **Ne pas modifier** le compose ni les variables depuis l'interface : la référence est le dossier `$HIPPO_DIR` et ce runbook.

## 7. Mettre à jour

La mise à jour automatique (section 11) fait tout ceci seule, chaque nuit. La mise à jour à la main reste possible, par exemple pour installer une version précise :

- Avec `HIPPO_IMAGE_TAG=latest` dans `.env`, **serrer d'abord le frein à main** (section 11) : sinon un passage de nuit pourrait se mêler à la mise à jour en cours.
- Le point 4 met un `sha-…` dans `HIPPO_IMAGE_TAG` : la mise à jour automatique reste suspendue après la mise à jour. Pour la reprendre : section 11, « Mettre en marche ».

1. Relever dans le journal le `SHA` et le tag en place, choisir les nouveaux (sections 1 et 2).
2. **Une migration entre les deux ?** Ouvrir `https://github.com/ghislain95/hippo/compare/<ancien SHA>...<nouveau SHA>` et chercher un fichier ajouté dans `backend/internal/store/migrations/`. Le noter : il change le retour arrière (section 8).
3. Récupérer les fichiers au nouveau SHA (section 1, point 2), puis refaire la vérification des droits (section 11, « Vérifications », point 4), et comparer les variables. NAS :

   ```bash
   diff <(sudo sed -n 's/^\([A-Z_]*\)=.*/\1/p' "$HIPPO_DIR/.env" | sort) <(sudo sed -n 's/^\([A-Z_]*\)=.*/\1/p' "$HIPPO_DIR/.env.example" | sort)
   ```

   Une variable présente seulement à droite est nouvelle : l'ajouter au `.env` avec sa valeur commentée dans `.env.example`. Une montée de l'image Tailscale (proposée par Dependabot dans le dépôt) arrive par ce même `docker-compose.yml`.

4. Mettre le nouveau tag dans `HIPPO_IMAGE_TAG`, puis tirer les images à l'avance (Hippo tourne encore). NAS :

   ```bash
   sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" pull
   ```

5. **Sauvegarder, Hippo en marche**, avec la version en place. NAS :

   ```bash
   sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" exec hippo /hippo backup; echo "code de sortie : $?"
   ```

   Attendu : une ligne JSON `"msg":"backup"` avec `"outcome":"ok"` et `"backup":"<nom>"`, puis `code de sortie : 0`. Cette sortie ne va **pas** dans les logs Docker : c'est ici qu'on la lit. Noter `<nom>` dans le journal. Un autre code, ou un autre `outcome` : ne pas mettre à jour, voir la section 10.

   - Toujours `exec`, jamais `run` : `run` lancerait un conteneur neuf de l'image du nouveau tag (point 4), et la sauvegarde ne serait pas celle de la version en place.
   - Jamais `-u root` : des fichiers de la base (`-wal`, `-shm`) pourraient appartenir à root, et Hippo ne pourrait plus les ouvrir.
   - Si une sauvegarde est déjà en cours (celle de la nuit), la commande l'attend jusqu'à 10 minutes (ligne `waiting for the backup lock`), puis échoue avec `"outcome":"locked"`.
   - Les captures faites entre cette sauvegarde et le point 6 n'y sont pas : ne rien capturer pendant la mise à jour.

6. Démarrer la nouvelle version (NAS) :

   ```bash
   sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" up -d
   ```

7. Vérifier : `sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" ps` (`healthy`), `/healthz` depuis l'iPhone avec la nouvelle `version`. Les migrations s'appliquent seules au démarrage.
8. Noter dans le journal. Les sauvegardes anciennes s'effacent seules (section 9).

### Mise à jour qui installe les sauvegardes (une fois)

La première mise à jour vers une version qui contient le change `nightly-backup` diffère : l'image en place n'a pas encore la commande `backup`, et le nouveau compose exige le dossier des sauvegardes.

1. Points 1 à 3 ci-dessus. Le `diff` du point 3 montre `BACKUP_HOST_DIR` : ne pas l'ajouter tout de suite.
2. Créer et vérifier le dossier des sauvegardes : section 1, point 4. **Avant** la ligne `BACKUP_HOST_DIR` et avant tout démarrage : le compose refuse un dossier absent (« bind source path does not exist »), et Hippo refuse de démarrer s'il ne peut pas y écrire.
3. Ajouter au `.env` la ligne `BACKUP_HOST_DIR=/<volume>/Sauvegardes/hippo` (section 2, point 4). Sans elle, toute commande `docker compose` s'arrête sur « set BACKUP_HOST_DIR in infra/.env ».
4. Point 4 ci-dessus (tag, `pull`).
5. À la place des points 5 et 6, **copier les données à la main, Hippo arrêté** (la base est en WAL : ses fichiers `-wal` et `-shm` partent avec elle), puis démarrer la nouvelle version. La copie porte la date et l'heure ; si elle existe déjà, `mkdir` échoue avant l'arrêt et rien ne change. NAS :

   ```bash
   C="data-$(date +%F-%H%M)" && sudo mkdir "$HIPPO_DIR/copies/$C" && sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" stop hippo && sudo cp -a "$HIPPO_DIR/data/." "$HIPPO_DIR/copies/$C/" && echo "copie : $C" && sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" up -d
   ```

   Noter le nom de la copie dans le journal. Pour revenir en arrière depuis cette mise à jour : section 8, « Depuis une copie manuelle ».

6. Point 7 ci-dessus, et dans les logs la ligne `backup scheduled` (section 4, point 3).
7. Une première sauvegarde, avec la commande du point 5 ci-dessus : elle copie toutes les images, c'est la plus longue. Pendant la QA du change `nightly-backup`, garder `sudo docker stats` ouvert dans une autre session SSH et noter le pic de mémoire de `hippo-hippo-1` et la durée (`duration_ms`).
8. Le lendemain matin, la sauvegarde de la nuit (section 9). Supprimer la copie manuelle quand tout va bien.

### Changer le modèle d'analyse

Rien à faire sur le NAS : le modèle et ses prix viennent avec l'image de Hippo ([ADR-0043](adr/0043-haiku-5-5.md)), et la mise à jour automatique les change ensemble. Une fois le nouveau `docker-compose.yml` en place (section 7, point 3), les lignes `ANALYSIS_…` d'un ancien `.env` n'ont plus d'effet ; on peut les laisser ou les effacer.

Vérifier le modèle en place (NAS) :

```bash
sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" logs hippo | grep 'analysis prices' | tail -1
```

Attendu depuis l'ADR-0043 : `"model":"claude-haiku-5-5"`, `0.1` et `0.5`. Revenir à l'ancien modèle : revenir à une version plus ancienne (section 8).

## 8. Revenir en arrière

Après une mise à jour automatique, commencer par « Après une mise à jour automatique » ci-dessous : elle donne l'ancien tag et la sauvegarde. Après une mise à jour à la main, ils sont dans le journal d'exploitation.

- **Sans migration entre les deux versions** : remettre l'ancien tag dans `HIPPO_IMAGE_TAG` (et les anciens fichiers, section 1 avec l'ancien `SHA`, s'ils ont changé), puis `sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" up -d`.
- **Avec une migration** : l'ancienne image démarrerait sans erreur sur le nouveau schéma, qu'elle ne connaît pas (goose ignore les versions inconnues). Il faut restaurer la sauvegarde faite avant la mise à jour (section 7, point 5, nom noté dans le journal) : « Restaurer une sauvegarde » ci-dessous. Son manifeste donne l'ancien tag.
- **Depuis une copie manuelle** de `copies/` (seulement pour la mise à jour qui installe les sauvegardes ; toute autre restauration part du `hippo.db` d'une sauvegarde, « Restaurer une sauvegarde » ci-dessous). NAS :

  ```bash
  sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" stop hippo && sudo mv -n "$HIPPO_DIR/data" "$HIPPO_DIR/copies/data-abandonnee-$(date +%F-%H%M)" && sudo cp -a "$HIPPO_DIR/copies/<nom de la copie, noté dans le journal>" "$HIPPO_DIR/data" && sudo ls -ldn "$HIPPO_DIR/data"
  ```

  Attendu : `data` appartient à `65532 65532` (`cp -a` garde le propriétaire). Puis remettre l'ancien tag et les anciens fichiers, et `sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" up -d`. Les captures faites depuis la copie sont perdues (elles restent dans `copies/data-abandonnee-…`). Cette copie date d'avant la migration `00008_reading.sql` : la première version qui l'applique lui donne une époque neuve, et l'appli resynchronise tout. Une copie de `data/` faite à la main après cette migration garderait l'époque de la base, et l'appli pourrait ne pas voir qu'il faut tout resynchroniser : jamais de copie à la main comme restauration.

### Après une mise à jour automatique

Le retour arrière reste à la main : la mise à jour automatique ne revient jamais en arrière seule ([ADR-0040](adr/0040-mise-a-jour-automatique-de-nuit.md)).

1. Lire la ligne de la mise à jour dans le journal de mise à jour (NAS) :

   ```bash
   sudo tail -n 5 /var/lib/hippo-update/update.log
   ```

   Prendre la dernière ligne `"outcome":"updated"`, ou `"outcome":"failed"` avec `"reason":"up_failed"` ou `"unhealthy"`. Noter dans le journal d'exploitation :
   - `old_revision` : le commit de la version d'avant. Son tag est `sha-` suivi de ses 7 premiers caractères ;
   - `new_revision` : le commit de la version installée ;
   - `backup` : le nom de la sauvegarde faite juste avant, avec la version d'avant.

   `old_revision` vaut `unknown` (image d'avant sans étiquette de révision) : prendre l'ancien tag dans le manifeste de la sauvegarde (« Restaurer une sauvegarde », point 2).

2. **Serrer le frein à main sur l'ancienne version**, en remplaçant `<7 caractères>` par le début d'`old_revision`. Sans lui, la nuit suivante réinstallerait la nouvelle version. NAS :

   ```bash
   sudo sed -i 's/^HIPPO_IMAGE_TAG=.*/HIPPO_IMAGE_TAG=sha-<7 caractères>/' "$HIPPO_DIR/.env" && sudo grep -n '^HIPPO_IMAGE_TAG=' "$HIPPO_DIR/.env"
   ```

   Attendu : une seule ligne, `HIPPO_IMAGE_TAG=sha-…` avec le bon tag. Vérifier que ce tag existe (section 2, point 3). `sed -i` réécrit le fichier : vérifier ensuite `sudo ls -ln "$HIPPO_DIR/.env"` (`-rw-------`, `0 0`, sans `+` ; sinon `sudo chmod 600 "$HIPPO_DIR/.env"`).

3. **Une migration entre les deux ?** Section 7, point 2, avec `old_revision` et `new_revision`.
4. **Sans migration** : remettre les fichiers d'avant. Le script en garde une copie dans `/var/lib/hippo-update/previous/` (`sudo ls -lR /var/lib/hippo-update/previous`), mais seulement ceux d'avant le **dernier** passage qui a installé : si une autre nuit a retenté après l'échec, `previous/` contient déjà les nouveaux fichiers. Les fichiers du commit `old_revision` sont toujours les bons. Le plus simple : la section 1, point 2, avec ce commit (NAS) :

   ```bash
   SHA=<old_revision, 40 caractères>
   ```

   Puis la commande `curl` de la section 1, point 2, et `sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" up -d`. Vérifier : section 7, point 7.
5. **Avec une migration** : restaurer la sauvegarde nommée par `backup` (« Restaurer une sauvegarde » ci-dessous, à partir du point 3 ; le tag est déjà en place).
6. Noter dans le journal d'exploitation. Le frein à main reste serré jusqu'à ce qu'une version corrigée soit publiée sur `main` ; ensuite, section 11, « Mettre en marche ».

### Restaurer une sauvegarde

Restaurer une sauvegarde rend les éléments supprimés depuis et perd les captures faites depuis (RG-98) ; ces captures restent dans le `data/` mis de côté. Hippo n'a pas de commande de restauration : tout se fait à la main, toujours à partir du `hippo.db` d'une sauvegarde, jamais d'une copie à la main de `data/`.

Après la restauration, **l'appli resynchronise tout d'elle-même** (RG-98) : chaque sauvegarde porte sa propre époque de la base, et le serveur refuse le jeton de synchronisation de l'appli (`410 sync-expired`), qui vide alors son cache et recharge tout. Rien à faire sur l'iPhone.

1. Choisir la sauvegarde (NAS, `SAUVEGARDES` défini à la section 1, point 4) :

   ```bash
   sudo ls "$SAUVEGARDES"
   ```

   Chaque nom est l'heure de Paris du début de la sauvegarde, avec son décalage (`2026-11-13T030000+0100`). Jamais un dossier `.partial-…` : c'est une sauvegarde inachevée.

2. Lire son manifeste (NAS) :

   ```bash
   sudo cat "$SAUVEGARDES/<nom>/manifest.json"
   ```

   `backend_version` est la version qui l'a faite ; le tag de son image est `sha-` suivi des 7 premiers caractères de `backend_version`. Vérifier que ce tag existe (section 2, point 3). `migration_version` est la dernière migration de la base sauvegardée.

3. Arrêter Hippo, mettre `data/` de côté et créer un `data/` vide. Si `data/` n'a pas bougé, `mkdir` échoue et rien n'est écrasé. NAS :

   ```bash
   sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" stop hippo && sudo mv -n "$HIPPO_DIR/data" "$HIPPO_DIR/copies/data-abandonnee-$(date +%F-%H%M)" && sudo mkdir "$HIPPO_DIR/data"
   ```

4. **Copier** la base et les images de la sauvegarde dans `data/`, puis le donner à l'utilisateur de l'image. Toujours `cp -a`, **jamais `mv` ni `ln`** : déplacer viderait la sauvegarde, et un lien ferait écrire Hippo dans la sauvegarde et dans toutes celles qui partagent ses images. NAS :

   ```bash
   sudo cp -a "$SAUVEGARDES/<nom>/hippo.db" "$SAUVEGARDES/<nom>/assets" "$HIPPO_DIR/data/" && sudo chown -R 65532:65532 "$HIPPO_DIR/data" && sudo ls -ln "$HIPPO_DIR/data"
   ```

   Attendu : `hippo.db` et `assets`, propriétaire `65532 65532`, rien d'autre. **Aucun** `hippo.db-wal` ni `hippo.db-shm` : une sauvegarde n'en contient pas, et un tel fichier venu d'une autre base abîmerait celle-ci. Hippo repasse la base en mode WAL au démarrage.

5. Mettre dans `HIPPO_IMAGE_TAG` le tag du point 2 (et les fichiers du SHA correspondant, section 1, s'ils ont changé), puis démarrer. Ce tag épinglé serre aussi le frein à main de la mise à jour automatique (section 11). NAS :

   ```bash
   sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" up -d
   ```

6. Vérifier : `sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" ps` (`healthy`), puis `/healthz` depuis l'iPhone : sa `version` commence par les 7 caractères du tag.
7. Noter dans le journal : la sauvegarde restaurée, le tag, le nom du `data/` mis de côté. Le supprimer quand tout va bien : `sudo rm -r "$HIPPO_DIR/copies/data-abandonnee-<date>"`.

### Tester une restauration

À faire une fois, pendant la QA du change `nightly-backup` ([ADR-0039](adr/0039-sauvegardes-sur-le-nas.md)) : sur une base de test, le vrai `data/` mis de côté puis remis en place. Hors de 2 h à 4 h 30 (batch, sauvegarde et mise à jour de nuit) ; aucune capture réelle pendant le test : elle finirait dans la base de test.

1. Mettre le vrai `data/` de côté et démarrer sur un `data/` vide (NAS) :

   ```bash
   R="data-reelle-$(date +%F-%H%M)" && sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" stop hippo && sudo mv -n "$HIPPO_DIR/data" "$HIPPO_DIR/copies/$R" && sudo mkdir "$HIPPO_DIR/data" && sudo chown 65532:65532 "$HIPPO_DIR/data" && echo "vrai data : $R" && sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" up -d
   ```

   Noter le nom du vrai `data/` dans le journal.

2. Deux captures fictives **privées** (jamais envoyées à l'IA, RG-12), chacune avec un `client_id` fixe, depuis le Mac (`HIPPO_TOKEN` comme à la section 4, point 8 ; l'image de la section 5, point 3) :

   ```bash
   curl -sS -w '\nHTTP %{http_code}\n' https://hippo.<tailnet>.ts.net/api/items -H "Authorization: Bearer $HIPPO_TOKEN" -H 'Content-Type: application/json' -d '{"note":"Note fictive de test de restauration","is_private":true,"client_id":"01K9NASREST000000000000001"}'
   ```

   ```bash
   curl -sS -w '\nHTTP %{http_code}\n' https://hippo.<tailnet>.ts.net/api/items -H "Authorization: Bearer $HIPPO_TOKEN" -F image=@"$HOME/Desktop/test-hippo.png" -F is_private=true -F client_id=01K9NASREST000000000000002
   ```

   Attendu : `HTTP 201` pour les deux. Noter l'`id` de chaque élément et, pour l'image, l'`id` de son image (`assets`).

3. Une sauvegarde de cette base : section 7, point 5. Noter `<nom>`.
4. La restaurer : « Restaurer une sauvegarde », points 3 à 6 (le tag ne change pas : `backend_version` est la version en place).
5. Vérifier depuis le Mac. Rejouer chaque capture du point 2 telle quelle : `HTTP 200` (et non `201`) avec le même `id` (RG-08). Puis l'image :

   ```bash
   curl -sS -o "$HOME/Desktop/test-hippo-restauree.png" -w 'HTTP %{http_code}\n' https://hippo.<tailnet>.ts.net/api/assets/<id-image> -H "Authorization: Bearer $HIPPO_TOKEN" && cmp "$HOME/Desktop/test-hippo.png" "$HOME/Desktop/test-hippo-restauree.png" && echo identique
   ```

   Attendu : `HTTP 200` puis `identique`.

6. Remettre le vrai `data/`. Le test `sudo test ! -e` empêche de ranger le vrai `data/` **dans** un `data/` resté en place ; sans `sudo`, il ne verrait rien du dossier du projet, fermé au compte administrateur. NAS :

   ```bash
   sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" stop hippo && sudo mv -n "$HIPPO_DIR/data" "$HIPPO_DIR/copies/data-test-restauration-$(date +%F-%H%M)" && sudo test ! -e "$HIPPO_DIR/data" && sudo mv -n "$HIPPO_DIR/copies/<vrai data, noté au point 1>" "$HIPPO_DIR/data" && sudo ls -ldn "$HIPPO_DIR/data" && sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" up -d
   ```

   Attendu : `data` appartient à `65532 65532`. Puis `/healthz` depuis l'iPhone.

7. Nettoyer : les deux bases de test, `copies/data-abandonnee-<date>` (mise de côté au point 4) et `copies/data-test-restauration-<date>` (`sudo rm -r "$HIPPO_DIR/copies/<nom>"`), puis la sauvegarde de test (`sudo rm -r "$SAUVEGARDES/<nom>"`) ; sans elle, la sauvegarde suivante lie de nouveau ses images à la dernière vraie sauvegarde. Sur le Mac, `test-hippo-restauree.png`. Noter le résultat dans le journal.

## 9. Sauvegardes

Chaque nuit à `BACKUP_SCHEDULE` (3 h, heure de Paris), et avant chaque mise à jour (section 7, point 5, ou par la mise à jour automatique, section 11), Hippo copie sa base et ses images dans `/<volume>/Sauvegardes/hippo` (`BACKUP_HOST_DIR`) ([RG-98](metier.md#données-et-multi-utilisateur), [ADR-0039](adr/0039-sauvegardes-sur-le-nas.md)). Une nuit manquée (NAS éteint) n'est pas rattrapée.

**Ce qu'une sauvegarde contient** : un dossier par sauvegarde, nommé d'après l'heure de Paris de son début (`2026-11-13T030000+0100`), avec :

- `hippo.db` : une copie cohérente de la base, faite Hippo en marche, sans rien écrire dans la base en service ; la copie reçoit sa propre époque de la base, pour que l'appli resynchronise tout après une restauration (section 8) ;
- `assets/` : les images ; une image inchangée depuis la sauvegarde précédente n'est pas recopiée, mais liée en dur (le même fichier sur le disque) ;
- `manifest.json` : versions, nombres, tailles ; aucun nom de fichier, aucun contenu d'élément.

Tous les éléments y sont, privés compris, sur le NAS seulement. Un élément supprimé reste dans les sauvegardes jusqu'à leur effacement (RG-98). Ni `tailscale/state` (le nœud se réenrôle avec une clé neuve, section 10), ni `.env` (ses secrets sont dans le gestionnaire de mots de passe) ne sont sauvegardés.

Le dossier contient aussi `.lock` (le verrou, à laisser) et, pendant une sauvegarde, un dossier `.partial-<nom>`, renommé à la fin. **Ne jamais modifier un fichier d'une sauvegarde** : une image liée est la même dans toutes les sauvegardes qui la contiennent. Supprimer un dossier de sauvegarde entier ne touche pas les autres.

**Conservation** : après chaque sauvegarde réussie, celles de plus de 14 jours sont effacées, sauf les 3 plus récentes, toujours gardées. Seuls les dossiers nommés comme une sauvegarde sont effacés ; rien d'autre du dossier n'est touché.

**Place occupée** : à peu près les images une fois, plus une base par sauvegarde (14 à 28 bases). NAS :

```bash
sudo du -sh "$SAUVEGARDES"
```

`du` compte une seule fois un fichier lié dans plusieurs sauvegardes ; l'explorateur de fichiers d'UGOS peut l'additionner à chaque sauvegarde et afficher plus.

**Lire la sauvegarde de la nuit**, le matin (NAS) :

```bash
sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" logs --since 24h hippo | grep -E '"msg":"(backup|purge tombstones)|"schedule":"backup"'
```

Attendu : une ligne `backup` vers 3 h avec `"trigger":"nightly"` et `"outcome":"ok"`. Ses champs : `backup` (le nom), `backend_version`, `migration_version`, `database_bytes`, `images`, `images_copied`, `images_linked`, `images_gone` (une image supprimée pendant la sauvegarde : sans gravité ; la base de cette sauvegarde peut garder l'élément sans son image), `image_bytes_written`, `duration_ms`, `backups_removed`, `leftovers_removed`. Les autres `outcome` :

| `outcome` | Sens |
| --- | --- |
| `skipped` | la sauvegarde de nuit a trouvé une autre sauvegarde en cours (`hippo backup`) : rien d'écrit, la suivante part la nuit prochaine |
| `locked` | `hippo backup` a attendu 10 minutes une sauvegarde en cours |
| `no_room` | pas assez de place sur le volume : rien d'écrit |
| `name_taken` | une sauvegarde porte déjà ce nom (deux sauvegardes dans la même seconde) |
| `failed` | erreur, lue dans `error` (jamais un chemin) ; rien ne reste de cette sauvegarde |
| `stopped` | Hippo s'est arrêté pendant la sauvegarde ; rien ne reste de cette sauvegarde |

Une ligne `backup retention` (`error`) signale un effacement impossible : la sauvegarde existe quand même.

Juste avant, une ligne `purge tombstones` : les suppressions de plus de 30 jours effacées pour de bon, pour que la sauvegarde ne les garde pas. Les articles de veille et les éditions de plus de 30 jours sont effacés au même moment (section 12). En `"level":"ERROR"`, la purge a échoué ; la sauvegarde est faite quand même, et la purge est retentée au prochain démarrage ou la nuit suivante. `hippo backup` ne purge pas.

**Risques acceptés** par Ghislain le 12 novembre 2026 ([ADR-0039](adr/0039-sauvegardes-sur-le-nas.md)) : un vol, un incendie, une surtension ou un rançongiciel qui atteint le NAS emporte Hippo et ses sauvegardes ensemble ; une image abîmée sur le disque l'est dans toutes les sauvegardes qui la lient. Le RAID 1 couvre la panne d'un disque, pas ces risques.

## 10. En cas de problème

| Symptôme | Piste |
| --- | --- |
| `docker compose` : « set HIPPO_IMAGE_TAG in infra/.env » ou « set API_TOKEN… » | variable vide ou absente dans `.env` (section 2) |
| `docker compose` : « set BACKUP_HOST_DIR in infra/.env » | `BACKUP_HOST_DIR` vide ou absente dans `.env` : section 1 point 4 (dossier), puis section 2 |
| `up` : « bind source path does not exist » | le dossier de `BACKUP_HOST_DIR` n'existe pas, ou le chemin est mal recopié : `sudo ls -ldn "$SAUVEGARDES"`, section 1 point 4. Docker ne le crée pas, exprès |
| `hippo-hippo-1` redémarre en boucle, log « hippo: backup folder: … » (« permission denied », « no such file or directory », « not a directory ») | Hippo refuse de démarrer sans un dossier des sauvegardes où il peut écrire : propriétaire 65532 et absence de `+` (`sudo ls -ldn "$SAUVEGARDES"`, section 1 point 4) |
| Log « BACKUP_DIR must be outside DATA_DIR… » ou « BACKUP_SCHEDULE: … » au démarrage | `BACKUP_DIR` ou `DATA_DIR` changées dans l'image ou dans le compose à la main (le compose ne lit pas ces variables dans `.env`) : reprendre les fichiers au SHA (section 1) ; `BACKUP_SCHEDULE` qui n'est pas de la forme `M H * * *` : la corriger (section 2) |
| `hippo backup` ou la ligne de nuit : `"outcome":"no_room"` | le volume est presque plein ; rien n'a été écrit. Libérer de la place (`df -h /<volume>`) ; une vieille sauvegarde peut s'effacer à la main (`sudo rm -r "$SAUVEGARDES/<nom>"`), jamais la plus récente |
| `hippo backup` : `"outcome":"locked"` | une autre sauvegarde a tenu le verrou 10 minutes (celle de la nuit, ou un autre `exec`) : attendre la ligne `backup` de celle-ci, puis relancer |
| Aucune ligne `backup` la nuit alors que `backup scheduled` est au démarrage | `LOG_LEVEL` au-dessus d'`info` dans `.env` masque la ligne d'une sauvegarde réussie : remettre `info` (la commande `hippo backup`, elle, imprime toujours sa ligne) |
| `hippo backup` : `"outcome":"name_taken"` | deux sauvegardes lancées dans la même seconde : relancer |
| Un dossier `.partial-…` dans `$SAUVEGARDES` alors qu'aucune sauvegarde ne tourne | laissé par un arrêt brutal pendant une sauvegarde : la suivante le supprime, n'y rien toucher |
| Au démarrage, `"msg":"orphan scan skipped"` (`"level":"WARN"`, `"files"`) | la base n'a aucune image alors que `data/assets` contient des fichiers d'images : Hippo n'a rien retiré. Vérifier que le volume monté est le bon (`sudo ls -ln "$HIPPO_DIR/data"`), que la base n'a pas été remplacée par une base neuve ; une restauration remet la base et les images ensemble (section 8) |
| `"msg":"orphan images not removed"` ou `"msg":"delete item: file not removed"` (`"level":"WARN"`) | une image n'a pas pu être retirée de `data/assets`, le plus souvent un fichier qui n'appartient pas à 65532 : `sudo ls -lnR "$HIPPO_DIR/data/assets"`. L'élément est quand même supprimé ; le fichier est retenté à chaque démarrage |
| `"msg":"orphan scan failed"` ou `"msg":"purge tombstones"` en `"level":"ERROR"` | le dossier des images ou la base n'a pas pu être lu, ou la base a refusé la purge ; rien n'a été retiré et Hippo tourne quand même. Lire `error`, puis les droits de `data/` (section 1 point 3) ; c'est retenté au démarrage suivant |
| Pas de ligne `backup` le matin | NAS éteint ou Hippo arrêté à 3 h (pas de rattrapage) ; une ligne `scheduled run missed` avec `"schedule":"backup"` ; sinon chercher `backup scheduled` au dernier démarrage (section 9) |
| Après un `exec -u root`, Hippo n'arrive plus à ouvrir ou à écrire sa base | des fichiers `hippo.db-wal` ou `hippo.db-shm` appartiennent à root : `sudo sh -c 'chown 65532:65532 "$1"/data/hippo.db*' sh "$HIPPO_DIR"` (le `*` doit s'étendre en root), puis redémarrer ; ne jamais lancer `hippo backup` avec `-u root` |
| `pull` : « manifest unknown » | le tag n'existe pas : le relire sur la page du paquet GHCR |
| `hippo-hippo-1` redémarre en boucle, log « open database … » ou « permission denied » | `data/` n'appartient pas à 65532 : `sudo ls -ldn "$HIPPO_DIR/data"`, section 1 point 3 |
| `hippo-hippo-1` `unhealthy` | `sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" logs --tail 50 hippo` |
| `hippo-tailscale-1` : erreur sur `/dev/net/tun` | section 0 point 3 |
| Machine `hippo-1` dans la console | un ancien nœud `hippo` existait, ou `tailscale/state` a été perdu. Supprimer `hippo` et `hippo-1` dans la console, créer une clé neuve (section 3) et la mettre dans `.env`, puis : `sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" down && sudo find "$HIPPO_DIR/tailscale/state" -mindepth 1 -delete && sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" up -d`, puis section 4, points 5 et 6 (expiration de clé, clé effacée) |
| Après l'effacement de `TS_AUTHKEY`, le nœud ne se reconnecte plus | remettre une clé neuve (section 3) dans `.env`, `up -d`, puis la laisser en place (une clé consommée est inoffensive) et le noter dans le journal |
| `/healthz` injoignable depuis l'iPhone | Tailscale actif, LocalDevVPN coupé ? `hippo` connecté dans la console ? Premier appel : attendre le certificat et recharger |
| Le Mac ne résout pas `hippo.<tailnet>.ts.net` | « Use Tailscale DNS » coupé sur le Mac |
| `curl: (6) Could not resolve host` dans la session SSH | les tests `curl` se lancent depuis le Mac, pas depuis le NAS |
| Rien n'est analysé la nuit | `ANTHROPIC_API_KEY` vide ? budget du mois atteint (RG-81) ? NAS éteint à 2 h ? Lire la ligne `analysis pass` (son `outcome`) |
| Des liens ou des images déjà là restent sans vignette | « Couvertures de la nuit », à la fin de cette section |
| L'interface montre `healthy` mais rien ne répond par Tailscale | le conteneur Tailscale a été redémarré seul, ou a planté et été relancé par Docker : redémarrer les deux conteneurs en SSH (section 6) |
| Aucune ligne `news round` depuis plus de 2 heures, ou une ligne `news source failing` | section 12 |
| Aucun reel n'est écouté, ou une ligne `reel voice` avec `unavailable` | section 13 |
| Aucun écran de reel n'est lu, ou une ligne `reel screen` avec `unavailable` ou `unreadable` | section 13, « L'écran des reels » |
| Aucun lien entre deux fiches, ou une ligne `related items` avec `stopped_by` | section 14 |
| Aucun « Trouvé sur le web » sous les nouvelles fiches, ou une ligne `web supplement` avec `stopped_by` | section 15 |
| Pas de ligne `news edition made` le matin | section 12, « L'édition du matin » |
| Pas de ligne de la nuit dans le journal de mise à jour | NAS éteint à 4 h (pas de rattrapage) ; ligne cron ou script effacés par une mise à jour d'UGOS, ou `cron` arrêté : section 11, « Après chaque mise à jour d'UGOS » ; sinon le script s'est arrêté avant d'écrire : le lancer à la main (section 11, « Mettre en marche », point 2) et lire ce qu'il affiche |
| `failed` dans le journal de mise à jour | le tableau des `reason`, section 11 |
| Hippo arrêté ou `unhealthy` un matin | lire le journal de mise à jour (section 11) ; après `up_failed` ou `unhealthy` : section 8, « Après une mise à jour automatique » |
| `sudo: /usr/local/sbin/hippo-update: command not found`, ou « Permission denied » | script absent (effacé par une mise à jour d'UGOS ?) ou pas exécutable : section 11, « Installer le script » (`-rwx------`, propriétaire `0 0`) |
| Le script lancé à la main refuse de tourner et parle de propriétaire, de droits, de lien symbolique ou d'ACL | le dossier du projet n'est plus réservé à root : section 11, « Vérifications », point 4 |
| Le script lancé à la main affiche `hippo-update: cannot copy docker-compose.yml and .env into /var/lib/hippo-update/run.` | le disque système du NAS est sans doute plein : `df -h /var/lib`, libérer de la place, relancer. Rien n'a changé |
| Une nouvelle version a démarré sans ligne `updated` ni sauvegarde | `docker compose pull`, ou `up -d` sans tag `latest` local, avec `HIPPO_IMAGE_TAG=latest` : section 11, « Avec `latest` » ; revenir en arrière si besoin (section 8) |

**Couvertures de la nuit** (RG-147), le matin (NAS) :

```bash
sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" logs --since 24h hippo | grep -E '"msg":"item cover"|"schedule":"covers"'
```

Attendu : à partir de 2 h 15, 40 lignes `item cover` au plus, les images capturées d'abord (20 au plus), puis les liens (20 au plus), avec `"outcome":"kept"` (gardée), `"none"` (pour de bon : la page d'un lien n'a pas d'image utilisable ; une image capturée ne se lit pas, `undecodable`, `too_many_pixels` ou `too_large`, ou est trop fine une fois réduite, `too_small`) ou `"later"` (nouvel essai une autre nuit, trois en tout). Pour une image, `copy_failed` (copie tuée, par exemple faute de mémoire) et `timeout` (plus de 30 s) sont essayés de nouveau ; `duration_ms` compte aussi l'attente de son tour derrière les images d'un reel. Une image capturée sans couverture reste entière dans sa fiche ; seules les listes gardent son motif. `storage_unavailable` pour une image : son fichier ne s'ouvre pas, le disque est plein ou la base refuse l'écriture, vérifier la place du volume. 200 liens et 200 images prennent 10 nuits. Une ligne `scheduled run missed` : le NAS dormait à 2 h 15 (section 0, point 5). Aucune ligne la nuit : NAS éteint, ou tout a déjà été cherché. Les liens Instagram sont laissés à une autre nuit tant qu'un reel attend son extraction ou son analyse. Dans la journée, une ligne `item cover` suit chaque lien et chaque image capturés.

## 11. Mise à jour automatique

Chaque nuit à 4 h, heure de Paris, une ligne cron de root lance le script `/usr/local/sbin/hippo-update`, avec le dossier du projet en argument. Il installe ce que `main` a publié : l'image `latest` et les fichiers de déploiement du même commit (`docker-compose.yml`, `tailscale/config/serve.json`, `.env.example` et le script lui-même) ([RG-99](metier.md#données-et-multi-utilisateur), [ADR-0040](adr/0040-mise-a-jour-automatique-de-nuit.md)). Un passage, dans l'ordre :

0. Il vérifie que le dossier du projet n'est modifiable que par root (« Vérifications », point 4) ; sinon il refuse de tourner, avec un message à l'écran et sans ligne au journal.
1. Frein à main serré (`HIPPO_IMAGE_TAG` n'est pas `latest`) : il note `paused` et s'arrête.
2. Il tire `latest` et récupère les fichiers de son commit, sans toucher à Hippo. Même image et mêmes fichiers que ceux en place : il note `up-to-date` et s'arrête.
3. Il refuse des fichiers qui ne conviennent pas au `.env` : une variable manquante, un compose qui ne se lit pas.
4. Il tire les autres images (Tailscale) ; Hippo tourne encore.
5. Il sauvegarde avec la version en place, comme la section 7, point 5 (`exec`, jamais `run`).
6. Il met les nouveaux fichiers en place (les anciens vont dans `/var/lib/hippo-update/previous/`), puis lance `docker compose up -d`.
7. Il attend 3 minutes au plus que Hippo soit `healthy` : `updated`, sinon `failed`.

Un échec avant le point 6 ne change rien : Hippo continue sur l'ancienne version, la nuit suivante réessaie. Un échec aux points 6 ou 7 laisse tout en l'état, sans retour arrière automatique : section 8, « Après une mise à jour automatique ». Le script n'écrit jamais dans `.env`.

Fichiers sur le NAS, tous à root et hors du dossier du projet : aucun partage d'UGOS ne les atteint. Ne rien y modifier à la main :

| Chemin | Rôle |
| --- | --- |
| `/etc/cron.d/hippo-update` | la ligne cron |
| `/usr/local/sbin/hippo-update` | le script, hors du dossier du projet ; remplacé par celui du nouveau commit après chaque mise à jour réussie, et seulement alors |
| `/var/lib/hippo-update/` | l'état du script (`0700`), créé par lui |
| `/var/lib/hippo-update/run/` | le temps d'un passage, les copies de `docker-compose.yml` et de `.env` (`0600`) que reçoit Compose ; vidé au début et effacé à la fin de chaque passage. Après une coupure de courant ou un `kill -9`, la copie de `.env`, avec ses secrets, reste sur le disque système jusqu'au passage suivant |
| `/var/lib/hippo-update/update.log`, `update.log.1` | le journal de mise à jour, et le précédent, tourné au-delà de 1 Mio |
| `/var/lib/hippo-update/previous/` | les fichiers de déploiement d'avant la dernière mise à jour |
| `/var/lib/hippo-update/staging/` | les fichiers récupérés par le dernier passage |
| `/var/lib/hippo-update/lock`, `/var/lib/hippo-update/installing` | le verrou (un passage à la fois), et la marque d'une installation en cours |

**Avec `latest`**, deux règles. Sans elles, Docker peut démarrer une version que le script n'a pas installée, donc sans sauvegarde :

- jamais `docker compose pull` à la main ;
- avant une intervention à la main qui finit par `docker compose up -d` (changer le `.env`, une mise à jour à la main, une restauration), serrer le frein à main.

### Vérifications (une fois)

1. `flock`, dont le script a besoin (NAS) :

   ```bash
   command -v flock
   ```

   Attendu : `/usr/bin/flock`. Rien : s'arrêter et le signaler.

2. Fuseau horaire de l'hôte : cron lance la ligne à l'heure locale du NAS (NAS) :

   ```bash
   timedatectl
   ```

   Attendu : `Time zone: Europe/Paris`, ou un autre fuseau à la même heure que Paris toute l'année (même décalage, CET/CEST, mêmes changements d'heure). Sinon, régler le fuseau dans UGOS › Panneau de configuration › Date et heure (libellés indicatifs), redémarrer cron (`sudo systemctl restart cron`) et revérifier.

3. cron en marche (NAS) :

   ```bash
   systemctl is-active cron
   ```

   Attendu : `active`.

4. **Droits du dossier du projet.** Chaque nuit, root lit ces fichiers et démarre le compose qu'ils décrivent : un compte qui pourrait les modifier (le compte administrateur par SMB depuis le Mac, une appli d'UGOS) deviendrait root à 4 h. Le script refuse donc de tourner si l'un d'eux, son état `/var/lib/hippo-update` ou le script lui-même est un lien symbolique, n'appartient pas à root, est modifiable par le groupe ou les autres, ou porte une ACL. Il entre dans le dossier du projet avant de le contrôler et ne lit que ce dossier-là, même renommé ; Compose ne reçoit que des copies de `docker-compose.yml` et de `.env`, faites dans `/var/lib/hippo-update/run/`. Reste une course sur les montages (`./data`, `./tailscale/…`) : le partage parent, `docker`, reste modifiable par le compte administrateur, qui pourrait y renommer le dossier du projet au moment où les conteneurs sont créés. Ce point 4 ne la ferme pas ; elle est décrite dans l'[ADR-0040](adr/0040-mise-a-jour-automatique-de-nuit.md#conséquences). NAS :

   ```bash
   sudo ls -ldn "$HIPPO_DIR" "$HIPPO_DIR/tailscale" "$HIPPO_DIR/tailscale/config" "$HIPPO_DIR/docker-compose.yml" "$HIPPO_DIR/.env" "$HIPPO_DIR/.env.example" "$HIPPO_DIR/tailscale/config/serve.json"
   ```

   Attendu, sur chaque ligne :
   - premier caractère `d` ou `-`, jamais `l` (un lien symbolique, avec `->`) ;
   - propriétaire (3e colonne) `0` ;
   - aucun `w` en 6e ni en 9e caractère (`drwx------`, `drwxr-xr-x`, `-rw-r--r--` et `-rw-------` conviennent) ;
   - pas de `+` à la fin des droits.

   Puis l'essai qui fait foi, sans `sudo` : section 1, point 5, dernière étape (`touch` refusé).

   Un `+` (l'ACL d'UGOS), un `w` en trop, un propriétaire qui n'est pas `0`, ou un `touch` qui réussit : refaire le réglage dans UGOS (section 1, point 5), puis ces deux commandes, puis la vérification et l'essai. Sur UGOS, le `chmod` remplace l'ACL par les droits Linux et fait disparaître le `+`. Elles ne touchent que ces sept chemins, sans `-R` : **jamais** `data/` (à l'utilisateur de l'image, 65532, qui garde son `+`), `tailscale/state/`, `copies/` ni le dossier des sauvegardes. NAS :

   ```bash
   sudo chown 0:0 "$HIPPO_DIR" "$HIPPO_DIR/tailscale" "$HIPPO_DIR/tailscale/config" "$HIPPO_DIR/docker-compose.yml" "$HIPPO_DIR/.env" "$HIPPO_DIR/.env.example" "$HIPPO_DIR/tailscale/config/serve.json"
   ```

   ```bash
   sudo chmod 700 "$HIPPO_DIR" "$HIPPO_DIR/tailscale" && sudo chmod 755 "$HIPPO_DIR/tailscale/config" && sudo chmod 600 "$HIPPO_DIR/docker-compose.yml" "$HIPPO_DIR/.env" "$HIPPO_DIR/.env.example" && sudo chmod 644 "$HIPPO_DIR/tailscale/config/serve.json"
   ```

   Ensuite, le compte administrateur ne peut plus entrer dans le dossier du projet, ni l'ouvrir dans le gestionnaire de fichiers d'UGOS ou par SMB : c'est voulu.

   Un `l` (lien symbolique) : s'arrêter et le signaler. Ne jamais vérifier ces droits avec `test -w` ou `setpriv … test -w` : ils ne voient pas l'ACL d'UGOS (le 24 novembre 2026, ils disaient « modifiable » alors que `touch` était refusé).

   Après le premier passage (« Mettre en marche », point 2), l'état du script (NAS) :

   ```bash
   sudo ls -ldn /var/lib/hippo-update
   ```

   Attendu : `drwx------`, propriétaire `0 0`, sans `+`. Sinon : `sudo chown 0:0 /var/lib/hippo-update && sudo chmod 700 /var/lib/hippo-update` ; un `l` : s'arrêter et le signaler.

### Installer le script (une fois)

Par `curl` depuis GitHub, comme les fichiers de la section 1 ; `scp` échoue sur UGOS. Le script va dans `/usr/local/sbin`, sur le système du NAS, **hors du dossier du projet** : aucun partage d'UGOS ne l'atteint. `SHA` : section 1, point 1 ; celui d'un commit de `main`. Ensuite, le script se remplace seul après chaque mise à jour réussie. NAS :

```bash
sudo curl -fsSL -o /usr/local/sbin/hippo-update "https://raw.githubusercontent.com/ghislain95/hippo/$SHA/infra/hippo-update.sh" && sudo chown 0:0 /usr/local/sbin/hippo-update && sudo chmod 700 /usr/local/sbin/hippo-update && sudo ls -ln /usr/local/sbin/hippo-update
```

Attendu : `-rwx------`, propriétaire `0 0`, sans `+` à la fin. `curl: (22)` avec `404` : ce commit n'a pas de script (il est antérieur au change `nightly-update`) ; prendre un commit plus récent. `curl: (23)` : `/usr/local/sbin` n'existe pas ; s'arrêter et le signaler.

### Ligne cron (une fois)

La commande écrit `/etc/cron.d/hippo-update`, avec en argument du script le chemin réel du dossier du projet, tiré de `HIPPO_DIR` (section 1, point 1). Ce chemin ne doit contenir aucune espace. NAS :

```bash
[ -n "$HIPPO_DIR" ] && printf 'SHELL=/bin/bash\nPATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin\n0 4 * * * root /usr/local/sbin/hippo-update %s >/dev/null 2>&1\n' "$HIPPO_DIR" | sudo tee /etc/cron.d/hippo-update >/dev/null
```

Puis vérifier (NAS) :

```bash
sudo chmod 644 /etc/cron.d/hippo-update && sudo ls -ln /etc/cron.d/hippo-update && cat /etc/cron.d/hippo-update
```

Attendu : `-rw-r--r--`, propriétaire `0 0`, et trois lignes ; la dernière est `0 4 * * * root /usr/local/sbin/hippo-update <chemin du dossier du projet> >/dev/null 2>&1`. cron lit le fichier seul, sans redémarrage. La sortie du script ne va nulle part : tout est dans le journal de mise à jour.

Tant que `HIPPO_IMAGE_TAG` épingle un `sha-…`, chaque nuit note `paused`. Pour le vérifier tout de suite, lancer le script à la main (« Mettre en marche », point 2) : attendu `"outcome":"paused"`.

### Mettre en marche

Hippo tourne (`healthy`, section 4, point 2) ; hors de 2 h à 4 h 30.

1. Passer `HIPPO_IMAGE_TAG` à `latest` (NAS) :

   ```bash
   sudo sed -i 's/^HIPPO_IMAGE_TAG=.*/HIPPO_IMAGE_TAG=latest/' "$HIPPO_DIR/.env" && sudo grep -n '^HIPPO_IMAGE_TAG=' "$HIPPO_DIR/.env" && sudo ls -ln "$HIPPO_DIR/.env"
   ```

   Attendu : une seule ligne, `HIPPO_IMAGE_TAG=latest`, et `.env` toujours en `-rw-------`, propriétaire `0 0`, sans `+` (sinon `sudo chmod 600 "$HIPPO_DIR/.env"` : le script refuse un `.env` qui porte un `+`). Ne lancer ni `docker compose pull` ni `docker compose up -d` : le passage s'en charge, après la sauvegarde.

2. Un passage à la main, sans attendre 4 h (NAS) :

   ```bash
   sudo /usr/local/sbin/hippo-update "$HIPPO_DIR"; echo "code de sortie : $?"
   ```

   Attendu, après quelques minutes au plus : la ligne JSON du passage (la même que dans le journal de mise à jour), avec `"outcome":"updated"` (nouvelle version ou nouveaux fichiers, installés après une sauvegarde) ou `"outcome":"up-to-date"`, puis `code de sortie : 0`. Autre chose : « Lire le journal de mise à jour » ci-dessous. Un message sans ligne JSON : le script a refusé de tourner avant d'écrire au journal, souvent pour les droits (« Vérifications », point 4).

3. L'état du script : « Vérifications », point 4, dernière commande. Après `updated` : section 7, point 7 (`healthy`, `/healthz` avec la nouvelle `version`), et l'appli Docker d'UGOS montre toujours les deux conteneurs (section 6). Le script lance Compose sur des fichiers de `/var/lib/hippo-update` : les étiquettes Compose des conteneurs pointent vers `/var/lib/hippo-update/staging/docker-compose.yml` (en place jusqu'au passage suivant) et, sans doute, vers `/var/lib/hippo-update/run/.env`, effacé à la fin du passage. Un `docker compose` lancé à la main avec `-f "$HIPPO_DIR/docker-compose.yml"` retrouve le projet par son nom. Noter dans le journal d'exploitation la date, `new_revision` et `backup`. Refaire aussi « Vérifications », point 4 : les fichiers installés par le script ne portent pas de `+` (vérifié le 25 novembre 2026, après la première mise à jour automatique).
4. Le lendemain matin, une ligne de 4 h dans le journal de mise à jour.

### Lire le journal de mise à jour

NAS :

```bash
sudo tail -n 5 /var/lib/hippo-update/update.log
```

Une ligne JSON par issue : `time` (heure locale du NAS), `msg` (`update`), `outcome`, et seulement quand ils s'appliquent : `reason`, `old_revision` et `new_revision` (des commits de 40 caractères, ou `unknown`), `backup` (le nom de la sauvegarde, section 9), `missing` (des noms de variables), `duration_s`. Jamais un secret, une valeur du `.env` ni un contenu d'élément ; une valeur qui n'a pas sa forme attendue est remplacée par `invalid`. Le fichier précédent : `/var/lib/hippo-update/update.log.1`.

| `outcome` | Sens | Que faire |
| --- | --- | --- |
| `paused` | frein à main serré : rien n'a été fait | rien ; pour reprendre, « Mettre en marche » |
| `up-to-date` | rien de nouveau : ni sauvegarde ni redémarrage | rien |
| `updated` | nouvelle version ou nouveaux fichiers installés, Hippo `healthy` | rien ; au besoin, noter `new_revision` et `backup` dans le journal d'exploitation |
| `interrupted` | un passage a été coupé pendant l'installation (redémarrage du NAS, arrêt) ; `new_revision` dit laquelle | lire la ligne suivante : le passage a continué, et sa sauvegarde et son `up -d` réparent l'installation ; puis `sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" ps` |
| `locked` | un autre passage tournait (par exemple un passage lancé à la main vers 4 h) ; rien n'a été fait | rien si c'est une fois ; plusieurs nuits de suite, `sudo pgrep -af hippo-update` montre un passage bloqué : le signaler |
| *(aucune ligne de la nuit)* | le script n'a pas tourné (ligne cron ou script effacés, NAS éteint à 4 h), ou s'est arrêté avant d'écrire : droits du dossier du projet refusés (« Vérifications », point 4), copie de `docker-compose.yml` et `.env` impossible dans `/var/lib/hippo-update/run` (disque système plein ?), `flock` absent, `/var/lib/hippo-update` qui est un lien symbolique | `sudo ls -ln /etc/cron.d/hippo-update /usr/local/sbin/hippo-update`, puis lancer le script à la main (« Mettre en marche », point 2) : un arrêt avant le journal affiche sa raison à l'écran |
| `failed` | échec, expliqué par `reason` | tableau suivant |

| `reason` | Ce qui s'est passé | Hippo | Que faire |
| --- | --- | --- | --- |
| `no_image_tag` | `.env` absent, ou sans ligne `HIPPO_IMAGE_TAG` | inchangé | section 2, point 4 |
| `hippo_not_running` | aucun conteneur `hippo` en marche | déjà arrêté | `sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" ps -a`, puis ses logs et la section 10 |
| `pull_failed` | GHCR, ou Docker Hub pour Tailscale, n'a pas répondu, ou une image n'existe pas | inchangé | rien : la nuit suivante réessaie. Plusieurs nuits de suite : vérifier l'accès à Internet du NAS et la page du paquet GHCR |
| `bad_revision` | l'image publiée n'a pas d'étiquette de révision valable | inchangé | le signaler : la publication de l'image est à corriger |
| `fetch_failed` | un fichier n'a pas pu être récupéré sur GitHub, à ce commit | inchangé | rien : la nuit suivante réessaie. Plusieurs nuits de suite : le signaler |
| `missing_variables` | le nouveau `.env.example` a une variable que `.env` n'a pas ; `missing` la nomme | inchangé | l'ajouter au `.env` (ci-dessous), puis relancer à la main |
| `compose_invalid` | le nouveau compose ne se lit pas avec le `.env` actuel | inchangé | lire l'erreur (ci-dessous), corriger le `.env`, puis relancer à la main |
| `backup_failed` | la sauvegarde d'avant la mise à jour a échoué | inchangé | une sauvegarde à la main (section 7, point 5), et lire son `outcome` (sections 9 et 10) |
| `install_failed` | le passage a commencé à installer (point de non-retour), mais n'a pas pu écrire un fichier du dossier du projet (disque plein, droits) ; la sauvegarde est faite | inchangé ou à moitié installé : certains fichiers peuvent être nouveaux | `sudo df -h "$HIPPO_DIR"`, puis relancer à la main : le passage suivant reprend tout, avec une nouvelle sauvegarde |
| `up_failed` | les nouveaux fichiers sont en place, `docker compose up -d` a échoué | sans doute arrêté | relancer `sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" up -d` et lire l'erreur ; sinon section 8, « Après une mise à jour automatique » |
| `unhealthy` | la nouvelle version a démarré, mais n'est pas `healthy` après 3 minutes | nouvelle version, lente ou en panne | `sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" ps` : `healthy` un peu plus tard (une longue migration), rien à faire ; sinon ses logs (section 10), puis section 8, « Après une mise à jour automatique » |

Un `up_failed` ou un `unhealthy` n'est noté qu'**une nuit** : la nuit suivante, si la nouvelle version tourne avec les nouveaux fichiers, le passage note `up-to-date`, même si elle n'est toujours pas `healthy`. Lire le journal le matin d'après une fusion, et `sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" ps` en cas de doute.

**Variable manquante** : le nouveau `.env.example` est dans `/var/lib/hippo-update/staging/`, avec le commentaire de la variable. En remplaçant `<NOM>` par un nom de `missing` (NAS) :

```bash
sudo grep -n -B 8 '^<NOM>=' /var/lib/hippo-update/staging/.env.example
```

L'ajouter au `.env` avec la valeur qui convient (`sudo vi "$HIPPO_DIR/.env"`, section 2, point 4), puis relancer à la main (« Mettre en marche », point 2).

**Compose qui ne se lit pas** : la même vérification que le script, qui affiche l'erreur. Elle peut citer une valeur du `.env` : ne la copier nulle part. NAS :

```bash
sudo docker compose --project-directory "$HIPPO_DIR" --env-file "$HIPPO_DIR/.env" -f /var/lib/hippo-update/staging/docker-compose.yml config --quiet
```

### Frein à main

**Serrer** : mettre dans `HIPPO_IMAGE_TAG` le tag de la version en place, `sha-` suivi des 7 premiers caractères de la `version` de `/healthz` (section 4, point 7), ou du `new_revision` de la dernière ligne `updated`. En remplaçant `<7 caractères>` (NAS) :

```bash
sudo sed -i 's/^HIPPO_IMAGE_TAG=.*/HIPPO_IMAGE_TAG=sha-<7 caractères>/' "$HIPPO_DIR/.env" && sudo grep -n '^HIPPO_IMAGE_TAG=' "$HIPPO_DIR/.env"
```

Attendu : une seule ligne, avec le bon tag ; vérifier qu'il existe (section 2, point 3). Puis `sudo ls -ln "$HIPPO_DIR/.env"` : `-rw-------`, `0 0`, sans `+` (sinon `sudo chmod 600 "$HIPPO_DIR/.env"`), car le script refuse un `.env` qui porte un `+`. Rien d'autre à faire : Hippo continue sur la même version, et chaque passage note `paused`. Un `docker compose up -d` plus tard recrée peut-être le conteneur sur la même image, sans effet.

**Desserrer** : « Mettre en marche ». Le premier passage installe ce qui a été publié entre-temps, après une sauvegarde.

**Arrêter pour de bon** : `sudo rm /etc/cron.d/hippo-update` ; `/usr/local/sbin/hippo-update` et `/var/lib/hippo-update/` peuvent rester.

### Après chaque mise à jour d'UGOS

Une mise à jour d'UGOS peut effacer la ligne cron, le script ou son état sans prévenir : ils sont sur le système du NAS, pas sur le volume des données. Le lendemain matin d'une mise à jour d'UGOS (NAS) :

```bash
sudo ls -ln /etc/cron.d/hippo-update /usr/local/sbin/hippo-update
```

```bash
systemctl is-active cron
```

```bash
sudo tail -n 1 /var/lib/hippo-update/update.log
```

Attendu : les deux fichiers (`-rw-r--r--` et `-rwx------`, propriétaire `0 0`), `active`, et une ligne dont `time` est 4 h la nuit précédente. Ligne cron absente : « Ligne cron » ci-dessus ; script absent : « Installer le script » ; journal absent : lancer le script à la main (« Mettre en marche », point 2), puis vérifier son état (« Vérifications », point 4). Refaire aussi « Vérifications », points 2 (fuseau horaire) et 4 (droits du dossier du projet) : une mise à jour d'UGOS peut changer les droits de ses partages.

### Effacer les vieilles images

Chaque mise à jour laisse l'image d'avant sur le disque, sans tag (environ 25 Mo chacune). De temps en temps (NAS) :

```bash
sudo docker image prune
```

Répondre `y`. Seules les images sans tag et sans conteneur s'effacent, jamais celle en marche. Un retour arrière retélécharge l'ancienne image par son tag `sha-…`.

## 12. Veille : relevé des sources et édition du matin

Toutes les 2 heures, aux heures impaires de Paris, Hippo lit les flux de ses sources de veille et garde leurs articles 30 jours, sans IA ([RG-110 à RG-113](metier.md#veille)). Rien à installer ni à régler : le compose de production le met en marche (`NEWS_ENABLED=true`), et le `.env` n'a pas de ligne pour lui. L'appli montre l'édition du matin dans Aujourd'hui ([ce qu'elle dit](spec-v1.md#lédition-dans-lappli)), et dans [Ta veille](spec-v1.md#ta-veille-dans-lappli) les sources en panne et le coût des éditions du mois. Le détail des relevés et des appels à l'IA se lit dans les logs. Une heure manquée est rattrapée au réveil du NAS.

**Lire les relevés des dernières 24 heures** (NAS) :

```bash
sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" logs --since 24h hippo | grep -E '"msg":"(news |purge news)'
```

Attendu : au démarrage, une ligne `news choices started` la première fois, `news sources synchronised` ensuite ; puis une ligne `news round` par heure impaire, avec `"outcome":"ok"`. Ses champs : `read` (sources lues), `unchanged` (rien de nouveau), `partial` (flux lus en partie), `failed` (sources en échec), `added` et `updated` (articles), `ignored` (entrées sans titre, lien ou date), `duration`. Les sources y sont nommées par leur clé (`le-monde`, ou `own-` et 12 caractères pour une source hors du catalogue), jamais par leur adresse.

| Ligne | Sens | Que faire |
| --- | --- | --- |
| `news choices started` | Hippo a donné la liste de départ : `topics` (thèmes suivis), `added` (sources ajoutées), `links` (liens entre les deux), `changed` (sources corrigées). Sur ce NAS, qui a déjà ses 44 sources : `"topics":5`, `"added":0`, `"links":44`, `"changed":44` | Rien. Elle ne vient qu'une fois. Une seconde fois : la base est neuve, ou une sauvegarde d'avant cette mise à jour a été restaurée |
| `news sources synchronised` | Un démarrage ordinaire ; `changed` : sources corrigées par la mise à jour | Rien |
| `news source search` | Hippo a cherché ou relu un flux, pour une source à ajouter ou une nouvelle adresse. `outcome` : `found` (trouvé), `no_feed` (site sans flux), `unreachable` (pas de réponse utilisable), `not_public` (adresse locale ou privée) ou `invalid` (pas une adresse) ; `duration`. Ni l'adresse ni le site n'y sont | Rien : l'appli dit pourquoi et quoi faire. Un ajout par adresse en écrit deux, la recherche puis la relecture |
| `news source added` | L'utilisateur a ajouté une source : `feed` (sa clé), `link_only` (en lien seul), `topics` (nombre de thèmes reliés). Les sources reçues en suivant un thème n'ont pas de ligne | Rien |
| `news round` avec `"outcome":"network"` | Aucun site n'a répondu : le réseau du NAS est en cause | Rien si elle est isolée : Hippo réessaie dans les 15 minutes. Sinon, vérifier la connexion du NAS |
| `news source failing` | Une source vient de tomber en échec ; `reason` dit pourquoi ([classes](spec-v1.md#relevé-des-sources-de-veille)) | Rien tout de suite : elle est redemandée à chaque relevé pendant 24 heures, puis une fois par jour |
| `news source recovered` | Elle répond de nouveau | Rien |
| `news source read in part` | Flux cassé ou trop long : les articles lus en entier sont gardés | Rien, sauf si elle revient à chaque relevé |
| Aucune ligne `news round` | Hippo arrêté, `LOG_LEVEL` au-dessus d'`info`, ou relevé coupé | Section 6 pour l'état du conteneur, section 2 pour `LOG_LEVEL` |

La ligne `news source failing` n'est écrite qu'une fois, au début de la panne. Une source qui reste en échec plusieurs jours a sans doute changé d'adresse. Cela se règle dans l'appli, sans PR : Ta veille, « Sources », « À regarder », puis « Réessayer maintenant », « Changer l'adresse » ou « Couper cette source ». Une PR ne sert qu'à corriger le catalogue lui-même (`backend/internal/news/catalogue.go`) ; elle ne touche pas une adresse que l'utilisateur a changée. **Retirer une source du catalogue ne l'arrête pas** : elle reste à l'utilisateur, qui peut la couper dans l'appli.

**L'édition du matin** ([RG-114 à RG-121](metier.md#veille)) : la commande ci-dessus montre aussi une ligne `news edition made` par jour, d'ordinaire entre 5 h et 5 h 30. Ses champs : `date`, `unread`, `considered` (articles pris), `general` et `tech` (nombre d'événements de chaque section, 10 au plus), `articles` (articles gardés), `told` (événements racontés par l'IA), `cut` (phrases retirées pour la longueur), `duration`. Si le NAS dormait à 5 h, la ligne vient à son réveil ; après midi, il n'y a pas d'édition ce jour-là.

| Ligne | Sens | Que faire |
| --- | --- | --- |
| `news edition made` avec `"unread":false` | L'édition est faite. `general` et `tech` à 0 : un jour calme | Rien |
| `news edition made` avec `"unread":true` (`"level":"WARN"`) | Aucune source n'a pu être lue depuis l'édition précédente (48 heures au plus) : l'édition est faite, et dit que ses sources n'ont pas pu être lues | Vérifier la connexion du NAS, et les lignes `news round` |
| `news edition made` avec `"told":0` | Édition de titres, sans texte de l'IA | Lire les lignes `news edition call` du matin, ci-dessous. Aucune : pas de clé Anthropic, ou aucun article à envoyer |
| `news edition postponed` | L'IA n'a pas répondu, ou aucun site n'a pu être lu : rien n'est enregistré | Rien : Hippo réessaie 15 minutes après la fin de l'essai. À partir de 6 h, ou après 3 envois d'une même demande, il fait l'édition avec ce qu'il a |
| `news edition call not settled` | La base n'a pas enregistré le vrai coût d'un appel : le plus élevé possible reste compté | Rien si elle est isolée. Sinon, lire `error` |
| `news edition failed` | La base a refusé l'édition, ou l'enregistrement du coût d'un appel | Rien si une ligne `news edition made` suit : Hippo réessaie dans les 15 minutes, jusqu'à midi. Sinon, lire `error` |
| Ni `made` ni `failed` à midi | Aucune source à lire (RG-114), NAS éteint ou en veille toute la matinée, Hippo arrêté, `LOG_LEVEL` au-dessus d'`info`, ou relevé coupé | Comme pour une ligne `news round` absente |

**L'IA de l'édition** — un matin normal donne une ligne `news edition sites` (les sites qui laissent lire leurs pages à l'IA), puis quatre lignes `news edition call` avec `"outcome":"ok"` : le tri (`"kind":"sort"`) et la rédaction (`"write"`) de chaque section. `cost_usd` est le coût de l'appel, 0,02 à 0,03 $ pour les quatre. Le modèle et le plafond sont dans le code : rien à régler dans le `.env`.

| `outcome` | Sens | Que faire |
| --- | --- | --- |
| `cap` | Plafond des éditions atteint : cet appel pourrait faire passer les éditions du mois au-delà de 1,50 $. Il n'est pas parti | Les éditions n'ont que des titres jusqu'au 1er du mois. Un mois de matins chargés coûte environ 0,90 $ avec les cinq thèmes de départ : chercher des lignes `silent`, qui comptent au coût le plus élevé |
| `budget` | Même chose pour le budget du mois (`MONTHLY_BUDGET_USD`), captures comprises | Section 2 pour le relever ; sinon, attendre le 1er |
| `silent` | Aucune réponse de l'IA : service en panne, réseau coupé, ou plus de 3 minutes d'attente. L'appel a pu être facturé | Rien si elle est isolée : Hippo réessaie jusqu'à 6 h, 3 fois par demande au plus. Ensuite, il fait l'édition avec ce que l'IA a donné. Plusieurs matins de suite : vérifier la connexion du NAS et l'état du service d'Anthropic |
| `refused` | Le service a refusé l'appel, qui ne coûte rien ; `status` et `error_type` disent pourquoi | `429` : rien, trop de demandes. `401` ou `403` : la clé (section 5). `400` : le crédit prépayé, sur la console Anthropic ; s'il en reste, c'est un défaut de Hippo |
| `invalid` | La réponse n'a pas la forme attendue ; la demande est refaite une fois | Rien si un `ok` suit |
| `cut` | La réponse a atteint sa limite de longueur ; la demande est refaite une fois | Rien si un `ok` suit. Plusieurs matins de suite : c'est un réglage de Hippo à revoir (`maxSortTokens`, `maxWriteTokens` ou l'effort, dans `backend/internal/newswriting`) |
| `sends` | La demande est déjà partie 3 fois ce jour-là | Rien : elle repart le lendemain |

**Arrêter les textes**, et garder l'édition de titres : par une PR qui ne donne plus de `Writer` à l'édition, dans `backend/cmd/hippo/news.go`. La mise à jour de nuit l'installe. Il n'y a pas de réglage pour cela sur le NAS : retirer la clé Anthropic arrêterait aussi l'analyse des captures.

**Couper le relevé**, et l'édition avec lui : mettre `NEWS_ENABLED=false` dans `infra/docker-compose.yml` par une PR ([`infra/CLAUDE.md`](../infra/CLAUDE.md#invariants-vérifiés-par-make-check-infra) dit quoi changer avec). La mise à jour de nuit l'installe. Ne pas modifier le compose sur le NAS : la mise à jour suivante le remplace. Les articles et les éditions déjà gardés s'effacent quand même après 30 jours. L'appli, elle, dit encore quelques jours que l'édition n'est pas arrivée ou qu'il n'y en a pas ; elle ne montre plus rien de l'édition quand la dernière a plus de 7 jours.

**Place occupée** : environ 32 Mo de plus dans la base, 68 Mo au pire (estimation du 15 décembre 2026), recopiés dans chaque sauvegarde (section 9).

## 13. Voix des reels

Juste avant d'analyser un reel public, Hippo en télécharge la vidéo, en sort le son et l'envoie à Mistral, qui en écrit la transcription (RG-106, [ADR-0047](adr/0047-voix-des-reels-par-voxtral.md)). Il lui faut une clé, facultative : la mise à jour de nuit ne l'attend jamais.

### La clé, dans la console de Mistral (une fois)

1. Une clé **pour le NAS seul** (nommée par exemple `hippo-nas`), avec **sa propre limite de dépense**. La ranger dans le gestionnaire de mots de passe.
2. Crédits prépayés, **sans recharge automatique**.
3. Admin › Privacy : l'utilisation des données pour l'entraînement **coupée**. Mistral garde tout de même le son 30 jours, pour surveiller les abus ; accepté, ce sont des reels publics.
4. Supprimer la clé qui a servi aux essais.

### Poser la clé

**Le mieux est avant la mise à jour** qui apporte la voix : le compose en place ignore une ligne qu'il ne connaît pas. NAS :

```bash
sudo vi "$HIPPO_DIR/.env"
```

Ajouter une ligne à la fin : `MISTRAL_API_KEY=<la clé>`. Puis vérifier que le fichier est resté à root seul :

```bash
sudo ls -ln "$HIPPO_DIR/.env"
```

Attendu : `-rw-------`, propriétaire `0 0`, sans `+`. Rien à redémarrer : la mise à jour de 4 h installe le nouveau compose, et les reels sont écoutés à partir de la nuit suivante.

**Si la mise à jour est déjà passée** : la même ligne, puis, comme pour tout `up -d` à la main, le frein à main d'abord (section 11). Dans `.env`, `HIPPO_IMAGE_TAG=sha-<7 caractères de la version en place>`, puis :

```bash
sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" up -d && sleep 20 && sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" logs --tail 20 hippo
```

Attendu : `hippo started`, et **plus** la ligne `no MISTRAL_API_KEY: the voice of reels is not listened to`. Remettre ensuite `HIPPO_IMAGE_TAG=latest`, sans relancer `up -d`.

**Pour arrêter d'écouter** : effacer la ligne, puis la même commande. Les transcriptions déjà écrites restent.

### Lire les lignes

```bash
sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" logs --since 24h hippo | grep '"msg":"reel voice"'
```

Une ligne par reel écouté : `outcome` dit comment, `reason` pourquoi, `seconds` et `cost_usd` ce que l'écoute a compté. Le reel est analysé dans tous les cas, sur sa légende quand la voix manque.

| `outcome`, `reason` | Sens | Que faire |
| --- | --- | --- |
| `read`, `no_speech`, `no_video`, `too_long`, `too_large` | définitif : voix lue, rien de dit, pas de vidéo, plus de 5 minutes, plus de 80 Mio | rien |
| `unavailable`, `service_status` avec `http_status` 401 | clé refusée : les autres reels de la nuit ne sont pas écoutés | vérifier la ligne du `.env`, en poser une neuve |
| `unavailable`, `service_status` avec `http_status` 402 ou 429 | crédits épuisés, limite de dépense de la clé atteinte, ou service saturé | la console de Mistral |
| `unavailable`, `service_status` avec un autre 4xx, toutes les nuits | le modèle a changé de nom ou de comportement : c'est une préversion publique | le signaler : il est livré avec l'image |
| `unavailable`, `service_timeout`, `service_no_answer`, ou `http_status` 5xx | panne de Mistral : une seule attente et un seul coût par nuit | rien ; les reels sont réécoutés à leur prochaine analyse |
| `unavailable`, `service_down` ou `instagram_down` | pas demandé : le service, ou Instagram, avait déjà refusé cette nuit-là | lire la première ligne de la nuit |
| `unavailable`, `instagram_login` ou `instagram_wait` | Instagram demande un compte ou d'attendre | rien la première fois ; chaque nuit, le signaler |
| `unavailable`, `page_…` ou `video_…` | page ou vidéo pas lue | rien ; plusieurs nuits de suite, le signaler |
| `unavailable`, `no_time_left` | plus assez de temps pour ce reel, ou pour cette nuit (30 minutes en tout) | rien |
| `unreadable`, `sound_…` ou `service_undecodable` | son que Hippo ou Mistral ne sait pas lire | le signaler avec la ligne : elle ne contient ni adresse, ni texte |
| `budget` | l'écoute aurait fait atteindre le budget du mois (RG-81) | rien, ou augmenter `MONTHLY_BUDGET_USD` |
| `failed`, `item_cost_not_added` | la base a refusé une écriture | section 10, et vérifier la place du volume |

Un reel `unavailable`, `unreadable` ou `budget` n'est réécouté qu'à sa prochaine analyse, jamais tout seul : « Analyser maintenant » ou « Relancer » dans l'appli.

### L'écran des reels

Juste après la voix, depuis la même vidéo, Hippo tire sur le NAS une image par seconde, et l'IA d'analyse (la clé `ANTHROPIC_API_KEY`, rien d'autre à poser) choisit puis lit ce qui est écrit et montré à l'écran (RG-107, [ADR-0050](adr/0050-images-des-reels.md)). Sans clé Mistral, l'écran est lu quand même. Les images ne quittent jamais le NAS que réencodées, sans rien sur l'élément, et ne sont jamais gardées.

```bash
sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" logs --since 24h hippo | grep '"msg":"reel screen"'
```

Une ligne par reel regardé : `outcome` dit comment, `reason` pourquoi, `frames`, `chosen` et `cost_usd` ce que la lecture a compté. Le reel est analysé dans tous les cas, sur ce qu'il a quand l'écran manque.

| `outcome`, `reason` | Sens | Que faire |
| --- | --- | --- |
| `read`, `cover`, `blank`, `no_video`, `too_long`, `too_large` | définitif : écran lu, couverture lue, rien à l'écran, pas de vidéo ni d'image, plus de 5 minutes, plus de 80 Mio | rien |
| `read` avec `partial` | décodage arrêté à 45 s : la fin de la vidéo n'est pas vue | rien ; si c'est fréquent, le signaler avec la ligne (`decode_ms`, `peak_bytes`) |
| `read` avec `cut` | lecture coupée à son plafond : la fin du texte manque | rien ; si c'est fréquent, le signaler |
| `unreadable`, `grab_…` | vidéo que Hippo ne sait pas lire (`grab_codec`, `grab_too_large`, `grab_damaged`, `grab_memory`, `grab_timeout`…) | le signaler avec la ligne : elle ne contient ni adresse, ni texte |
| `unreadable`, `read_status` avec `http_status` 400 | une image refusée par l'IA | rien ; réessayé à la prochaine analyse |
| `unavailable`, `choose_status` ou `read_status` avec `http_status` 401, 402, 403 ou 429 | clé refusée, crédit épuisé, limite de dépense atteinte ou service saturé : les autres écrans de la nuit ne sont pas lus | la console d'Anthropic ; la même clé que l'analyse |
| `unavailable`, `…_no_answer`, `…_unreadable`, ou `http_status` 5xx | panne d'Anthropic : une seule attente et un seul coût par nuit | rien ; les reels sont regardés de nouveau à leur prochaine analyse |
| `unavailable`, `service_down` ou `instagram_down` | pas demandé : l'IA, ou Instagram, avait déjà refusé cette nuit-là | lire la première ligne de la nuit |
| `unavailable`, `cover_…` | couverture pas téléchargée (adresse locale, redirection en `http`, statut) | rien ; plusieurs nuits de suite, le signaler |
| `unreadable`, `cover_…` | couverture de plus de 8 Mio (`cover_too_large`), ou que la copie refuse : pas une image, abîmée, trop grande | rien ; réessayé à la prochaine analyse ; souvent, le signaler avec la ligne |
| `unavailable`, `read_empty` | l'IA n'a rendu aucun texte | rien ; réessayé à la prochaine analyse |
| `unavailable`, `no_time_left` | plus assez de temps pour ce reel (3 minutes), pour cette nuit (30 minutes en tout), ou pour un appel entier | rien |
| `unavailable`, `grab_unavailable` ou `…storage_unavailable` | l'enfant `hippo grab-frames` ne démarre pas, ou le disque n'a pas la place (144 Mio et la marge) | section 10, et vérifier la place du volume |
| `budget` | un appel aurait fait atteindre le budget du mois (RG-81) | rien, ou augmenter `MONTHLY_BUDGET_USD` |
| `failed`, `item_cost_not_added` | la base a refusé une écriture | section 10, et vérifier la place du volume |

Un écran `unavailable`, `unreadable` ou `budget` n'est relu qu'à la prochaine analyse du reel, jamais tout seul : « Analyser maintenant » ou « Relancer » dans l'appli. « Analyser maintenant » sur un reel peut prendre jusqu'à 6 min 15 s (20 à 30 secondes de plus d'habitude).

## 14. Liens entre deux fiches

Ajoutée le 23 décembre 2026 par le change `related-items` (RG-144, [ADR-0053](adr/0053-relier-deux-fiches.md)). Après chaque analyse, au suivi suivant (toutes les 15 minutes), Hippo demande à l'IA d'analyse si l'élément parle de la même chose qu'une fiche déjà là. Rien à configurer : c'est la clé `ANTHROPIC_API_KEY`, et le budget du mois. Sur le NAS :

```bash
sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" logs --since 24h hippo | grep '"msg":"related items"'
```

Une ligne par suivi qui a comparé des fiches : `comparisons` et `links` disent combien, `without_link` celles qui ne parlent pas de la même chose ou n'apportent rien, `dropped` les réponses écartées par les contrôles, `refused` les demandes refusées par Anthropic, `waiting` les éléments qui attendent encore, `cost_usd` le prix. Aucune ligne : aucune fiche ne partageait de sujet, ce qui est courant.

| `stopped_by` | Sens | Que faire |
| --- | --- | --- |
| absent | tout ce qui attendait a été comparé | rien |
| `no_time` | la première minute du suivi est passée : le reste part au suivant | rien |
| `daily_bound` | 40 comparaisons en 24 heures : le reste attend le lendemain | rien |
| `budget_reached` | une comparaison aurait fait atteindre le budget du mois (RG-81) | rien, ou augmenter `MONTHLY_BUDGET_USD` |
| `rejected` ou `billing`, avec `status` 401, 402, 403, 404 ou 429 | clé refusée, crédit épuisé, modèle inconnu ou limite atteinte ; plus aucune comparaison pendant 6 heures | la console d'Anthropic ; la même clé que l'analyse |
| `rejected`, avec un autre `status` (400, 413…) | trois demandes refusées de suite : plus aucune comparaison pendant 6 heures, rien n'est perdu | si cela revient, le signaler avec la ligne |
| `server_error` ou `no_answer` | panne ou surcharge d'Anthropic ; reprise seule après 6 heures | rien |
| `stopped` | le service s'arrêtait | rien ; repris au démarrage |
| `failed` | la base a refusé une écriture | section 10, et vérifier la place du volume |

Une ligne `comparison over its reserve` dit qu'un appel a coûté plus que ce que Hippo avait réservé pour lui (tokens, coût et réserve, sans contenu) : la signaler, l'estimation est à revoir.

`no_time`, `daily_bound` et `budget_reached` ne donnent une ligne que si une comparaison est partie avant dans le même suivi.

## 15. Le web

Ajoutée le 23 décembre 2026 par le change `web-supplement` (RG-143, [ADR-0055](adr/0055-complement-web-a-part.md)). Après l'analyse d'un lien public qui laisse une question, au suivi suivant (toutes les 15 minutes), Hippo la fait chercher sur internet par l'IA d'analyse et montre ce qu'elle trouve à part, sous la fiche. C'est la même clé `ANTHROPIC_API_KEY`. Une recherche coûte 0,01 $, et une fiche complétée environ 0,015 $ avec ses tokens (mesuré le 24 décembre 2026) ; 3 $ au plus par mois.

### Une fois : la console et le budget

1. **La console d'Anthropic** : <https://platform.claude.com/settings/capabilities>. « Web search » doit être activé ; il l'est d'office. Au même endroit, vérifier que le crédit prépayé suffit et que la limite de dépense du mois, s'il y en a une, est d'au moins 7 $. La recharge automatique reste coupée ([ADR-0021](adr/0021-garde-fous-couts.md)).
2. **Le budget du NAS** passe de 5 à 7 $. En SSH sur le NAS, de préférence avant la mise à jour de 4 h qui apporte le change :

   ```bash
   HIPPO_DIR=/<volume>/docker/hippo
   sudo sed -i 's/^MONTHLY_BUDGET_USD=.*/MONTHLY_BUDGET_USD=7/' "$HIPPO_DIR/.env"
   sudo grep -n '^MONTHLY_BUDGET_USD=' "$HIPPO_DIR/.env"
   sudo ls -ln "$HIPPO_DIR/.env"
   ```

   Attendu : une seule ligne, `MONTHLY_BUDGET_USD=7` ; puis `-rw-------`, `0 0`, sans `+`. Aucune ligne trouvée : rien à faire, 7 est la valeur par défaut. Rien à redémarrer : la prochaine mise à jour lance la nouvelle version avec cette valeur. Le lendemain, Réglages › Coût du mois dit « … sur 7 $ ».

   Si la mise à jour est déjà passée, la valeur est prise à la suivante. Pour l'avoir tout de suite : le frein à main (section 11), puis `up -d`, comme pour la clé de Mistral (section 13, « Poser la clé »).
3. **L'essai de la consigne** est fait (23 et 24 décembre 2026) : rien à lancer. Il ne se rejoue que si la consigne change, sur accord ; le seuil est dans [`eval-set.md`](prompt/eval-set.md#lessai-de-la-recherche-sur-internet).

### Lire les lignes

Sur le NAS :

```bash
sudo docker compose -f "$HIPPO_DIR/docker-compose.yml" logs --since 24h hippo | grep '"msg":"web supplement"'
```

Une ligne par suivi qui a cherché, ou qu'un plafond a arrêté : `calls` dit combien d'éléments ont été cherchés, `searches` combien de recherches sont facturées, `supplements` combien de fiches ont un complément, `empty` les réponses qui n'ont rien trouvé de sûr, `cut` celles que l'IA a coupées ou refusé d'écrire (un nombre qui revient à chaque suivi est une anomalie), `left_out` celles dont toutes les phrases ont été écartées par les contrôles, `waiting` les éléments qui attendent, `cost_usd` le prix. Aucune ligne : aucune analyse n'a laissé de question, ce qui est courant.

| `stopped_by` | Sens | Que faire |
| --- | --- | --- |
| absent | tout ce qui attendait a été cherché | rien |
| `no_time` | les 30 premières secondes de l'étape sont passées : le reste part au suivi suivant | rien |
| `daily` | 10 recherches en 24 heures : le reste attend | rien |
| `cap` | le web aurait dépassé 3 $ ce mois-ci : plus aucune recherche jusqu'au 1er | rien ; les analyses continuent |
| `budget` | il reste moins de 1 $ du budget du mois, gardé pour les analyses | rien, ou augmenter `MONTHLY_BUDGET_USD` |
| `outage`, avec `status` 400, 401, 402, 403, 404 ou 429 | recherche désactivée dans la console, clé refusée, crédit épuisé ou limite atteinte ; plus aucune recherche pendant 6 heures | la console d'Anthropic, point 1 ci-dessus |
| `outage`, sans `status` ou avec 500 et plus | panne ou surcharge d'Anthropic, ou recherche indisponible (`error_type`) ; reprise seule après 6 heures | rien |
| `stopped` | le service s'arrêtait | rien ; repris au démarrage |
| `failed` | la base a refusé une écriture | section 10, et vérifier la place du volume |

### Un document privé partagé par lien

Un document en ligne ouvert « à toute personne qui a le lien » est, pour Hippo, une page publique : capturé sans « Privé », il est lu, analysé et peut laisser une question, cherchée sur internet avec le titre et le texte de sa fiche. Hippo ne peut pas le deviner. **Cocher « Privé » à la capture** : rien ne part alors, ni à l'analyse, ni à la recherche (RG-12). Coché après coup, plus rien ne part, mais ce qui est déjà parti ne se rattrape pas.
