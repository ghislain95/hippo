# ADR-0047 — La voix des reels, transcrite par Voxtral

- **Statut** : Accepté — complété par [ADR-0050](0050-images-des-reels.md) (une vidéo pour la voix et l'écran)
- **Date** : 2026-12-17

## Contexte

La légende ne suffit pas pour dix des quatorze reels de l'essai. Écouter la voix demande un second service d'IA, ou un modèle sur le NAS. Essai payant du 17 décembre 2026 sur douze reels : onze voix lisibles sur onze, musique de fond comprise, et sept fiches incomplètes sur dix complétées.

## Décision

- La voix est transcrite par **Voxtral Mini Transcribe 3** (Mistral), par son **point d'accès européen**.
- **Le son seul quitte le NAS.** Hippo copie la piste de son hors de la vidéo, sans la décoder, avec son propre code dans un processus enfant borné, et refuse une vidéo dont le son et les images se chevauchent. Ni ffmpeg, ni librairie.
- **Jamais un élément privé** (RG-12). Rien sur Ghislain n'accompagne le son : ni légende, ni adresse, ni note.
- **Dans le budget de 5 $** : le coût le plus élevé est réservé avant l'envoi. Crédits prépayés sans recharge automatique, et une limite de dépense sur la clé.
- Le modèle et son prix sont dans le code, livrés avec l'image.
- Sans clé, ou si le service échoue, l'analyse se fait sur la légende.

## Conséquences

- Mistral garde le son **30 jours** pour surveiller les abus. La rétention zéro ne couvre pas un modèle en préversion publique. Accepté : ce sont des reels publics.
- Le modèle est en **préversion publique** : son prix, son nom ou son comportement peuvent changer. La fiche dit alors que la voix manque.
- Une transcription contient des erreurs. La fiche signale une quantité douteuse, et la transcription se lit dans l'appli.
- La voix coûte plus que l'analyse : 0,0039 $ pour une minute, sans tarif de nuit.
- La vidéo est téléchargée au moment de l'analyse : c'est la seule exception à l'[ADR-0008](0008-extraction-et-reanalyse.md).

## Alternatives écartées

- **Un modèle de parole sur le NAS** : rien ne sortirait, mais il demande un second conteneur de 1,5 à 2 Go. Refusé par Ghislain.
- **Qwen** : moins bon en français (5,68 % d'erreurs contre 3,29 % pour Scribe v2 dans le même test), sans région européenne trouvée, pour environ 4 centimes économisés par mois.
- **Envoyer la vidéo entière** : les images partiraient aussi.
- **ffmpeg** : 134 Mo et un programme en C devant des fichiers hostiles, pour copier une piste.
- **Écouter dès la capture** : un appel à l'IA avant que Ghislain ait pu cocher Privé, et des reels supprimés le jour même payés pour rien.
