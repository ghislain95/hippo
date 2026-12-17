# ADR-0045 — Reels Instagram : la légende, sans compte

- **Statut** : Accepté — outil de la voix choisi par [ADR-0047](0047-voix-des-reels-par-voxtral.md)
- **Date** : 2026-12-17

## Contexte

L'[ADR-0025](0025-reels-instagram.md) prévoyait de récupérer les reels avec yt-dlp et les cookies d'un compte Instagram secondaire : un compte à créer, des cookies à renouveler, un bannissement probable, et Python dans l'image. Or Instagram publie pour chaque reel public une page d'intégration, faite pour être affichée sur d'autres sites, lisible sans compte. Essai du 17 décembre 2026, depuis la maison, avec le client d'Hippo : 14 légendes entières sur 14 reels partagés par Ghislain. La vidéo y est offerte pour 12 d'entre eux.

## Décision

- Hippo lit la légende d'un reel ou d'une publication sur sa **page publique d'intégration**, dont l'adresse est construite à partir du seul identifiant.
- **Aucun compte Instagram, aucun cookie gardé, aucune imitation de navigateur** : Hippo se présente sous son nom.
- Une requête par reel partagé, deux si la légende n'est pas lue. Jamais de nouvel essai en boucle.
- Si la légende ne peut pas être lue, l'élément passe en repli, comme avant (RG-23).
- yt-dlp n'est plus prévu. La voix et les images (E7-04) partiront de la même page ; leur outil fera l'objet de sa propre décision.

## Conséquences

- Aucun compte à perdre, aucun secret, aucune dépendance.
- La page n'est pas une interface documentée : Instagram peut la changer ou la fermer sans prévenir. Les reels repassent alors en repli, et les logs le montrent (`no_caption`).
- Ses conditions d'utilisation interdisent la collecte automatique, même sans compte. Risque accepté pour un usage personnel de quelques reels par jour ; la sanction probable est le blocage de l'adresse de la maison.
- Les reels de comptes privés ne sont pas lus.
- Beaucoup de légendes ne disent pas l'essentiel : ces fiches restent en « contenu partiel » jusqu'à E7-04.

## Alternatives écartées

- **Compte secondaire, cookies et yt-dlp** ([ADR-0025](0025-reels-instagram.md)) : fragile, contraire aux conditions d'utilisation avec un compte en jeu, et lourd.
- **Compte principal** : risque de bannissement du compte personnel.
- **Service tiers de téléchargement** : les reels gardés, privés compris, seraient connus d'un inconnu.
- **En rester à `og:description`** : la légende n'y est pas toujours entière, et le reel compte comme un repli.
