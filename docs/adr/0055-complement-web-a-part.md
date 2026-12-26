# ADR-0055 — Compléter une fiche par une recherche sur internet, à part

- **Statut** : Accepté
- **Date** : 2026-12-22
- **Amende** : [ADR-0021](0021-garde-fous-couts.md), sur le budget par défaut et la part du web
- **Amendé par** : [ADR-0061](0061-demandes-de-la-note.md) : la question qu'une note demande de chercher peut porter les mots du passage qui demande

## Contexte

Un contenu nomme souvent un outil sans dire sa licence, son prix, ni s'il est encore maintenu. La fiche le dit honnêtement, puisque l'IA n'invente rien (RG-37), et Ghislain finit la recherche lui-même.

Le 22 décembre 2026, Ghislain décide : Hippo peut compléter une fiche en cherchant sur internet quand l'IA le juge utile, et le budget peut monter à 7 $ par mois. Il veut aussi voir ce qui vient d'où. Depuis le change `analysis-prompt-13`, chaque analyse d'un lien peut laisser une question à chercher.

Faits lus le 22 décembre 2026 : l'API d'Anthropic a un outil de recherche que Claude Haiku 5.5 sait utiliser, à 10 $ les 1 000 recherches, tokens en plus, au même prix en batch. Chaque passage repris porte l'adresse de sa page ([outil de recherche](https://platform.claude.com/docs/en/agents-and-tools/tool-use/web-search-tool), [tarifs](https://platform.claude.com/docs/en/about-claude/pricing)).

Trois dangers sont nouveaux : une page peut mentir ou donner des ordres à l'IA ; les mots d'une recherche vont plus loin qu'Anthropic ; et une recherche coûte dix fois une analyse.

## Décision

- **Un complément à part, jamais dans la fiche.** Un second appel, après l'analyse, écrit au plus six phrases. Elles s'affichent sous la fiche, sous « Trouvé sur le web », avec leur date et la mention de l'IA. La fiche, le statut et la position de lecture ne bougent pas.
- **La question vient de l'analyse** : pas de question, pas de recherche. Rien de trouvé, rien d'affiché.
- **Une phrase n'est gardée que si elle cite sa page.** L'adresse vient de la citation, jamais du texte de l'IA ; le site est nommé par son adresse, jamais par le titre qu'il se donne ; un chiffre, une version ou un nom à majuscule, sauf en tête de phrase, absent de l'extrait cité et du titre de la page comme de la question et de la fiche fait tomber la phrase, et un prix doit venir de la page.
- **Seuls le titre, la question et la fiche d'un lien public partent.** L'élément est relu dans la transaction qui réserve le coût, puis avant d'écrire la réponse. Un mot que seule la note de capture contient ne part jamais : la question est écartée, la ligne de la fiche reste au NAS.
- **L'outil de recherche d'Anthropic, deux recherches au plus**, appelé directement, sans lecture de pages entières.
- **Un appel direct dans le suivi des analyses**, après les comparaisons de l'ADR-0053 (`related-items`) et sur son modèle : file en base, coût le plus élevé réservé, 10 par jour, pause de 6 heures quand le service ne répond pas.
- **Le web cède la place aux captures** : 3 $ par mois au plus, et plus rien dès qu'il ne reste que 1 $ du budget. Le budget par défaut passe de 5 à 7 $.
- **Une réanalyse garde le complément** ; au-delà de 30 jours, elle le fait chercher de nouveau. Retiré par l'utilisateur, il ne revient jamais.

## Conséquences

- Environ 1,9 à 2,4 $ par mois pour 600 éléments (estimation) : c'est la première dépense d'IA de Hippo. En tout, 4 à 6 $ par mois.
- Le coût le plus élevé n'est plus une borne exacte : l'API ne limite pas les tokens que les pages rapportent. Le vrai coût est toujours enregistré, même au-dessus.
- Un chemin de plus vers l'IA, avec son propre test obligatoire de RG-12.
- Une intention de la note redite en d'autres mots par la fiche peut passer : aucun code ne la voit.
- Une page qui ment donne une phrase fausse, signée de son site. Le retrait est le seul recours, puisqu'une fiche ne se modifie pas (RG-44).
- Le complément vieillit : sa date est toujours affichée, rien ne le rafraîchit seul.
- Sur le NAS, le budget écrit dans la configuration l'emporte sur le nouveau défaut : Ghislain le change lui-même. À 5 $, le web s'arrête à 4 $.

## Alternatives écartées

- **Donner la recherche à l'analyse elle-même** : la fiche mêlerait le contenu et le web (RG-37), le contrôle des faits (RG-39) ne voudrait plus rien dire, une page piégée atteindrait la fiche et le classement, et le jeu de test serait à repayer.
- **Compléter la fiche par la seconde passe** : le lecteur ne saurait plus ce que dit l'article.
- **Chercher pour chaque lien, sans question** : beaucoup d'appels pour ne rien trouver sur une recette ou une astuce.
- **Un bouton « Chercher sur le web »** : Ghislain veut que Hippo le fasse de lui-même. Possible plus tard, avec le même appel.
- **Un batch** : les recherches y coûtent le même prix ; 0,001 $ de gagné par complément, contre un second cycle d'envoi et des heures entre la relecture de « Privé » et la réponse.
- **Un autre moteur de recherche**, avec nos propres téléchargements : un compte, une clé et des pages à nettoyer, pour le même prix.
- **Lire les pages entières** : plus complet, mais l'IA choisirait une adresse à ouvrir. À revoir si les passages ne suffisent pas.
