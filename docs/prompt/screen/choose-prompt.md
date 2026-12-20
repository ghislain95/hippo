# Consigne du repérage

- **Version** : 1 (`prompt_version = 1`), celle du [dossier](README.md)
- **Appel** : le repérage, quand la vidéo a plus de 16 images ; `max_tokens` 2 000
- **Place** : le dernier bloc de texte du message, après les planches (« Planche 1 », sa planche, …)

## Partie fixe

```text
Ces planches montrent la vidéo en petites vignettes, numérotées dans l'ordre. Choisis au plus 16 vignettes à lire en grand ensuite : celles où apparaît un texte nouveau ou complété (encadré, liste, tableau, commande, adresse, quantité, recette écrite), en prenant la vignette où ce texte est le plus complet, et celles qui montrent une étape nouvelle. Évite les doublons et les vignettes où il n'y a qu'un visage ou un sous-titre. Si rien ne mérite d'être lu, choisis-en peu. Réponds seulement en JSON : {"choix": [{"n": 12, "raison": "tableau de commandes"}]}
```
