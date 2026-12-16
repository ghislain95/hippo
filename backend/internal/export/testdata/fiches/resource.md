- **Nom** : sqlite-inspect (exemple)
- **Lien** : [https://example.com/sqlite-inspect](https://example.com/sqlite-inspect)

## C'est quoi

Exemple fictif. Un outil en ligne de commande qui affiche le schéma et les index d'une base SQLite.

## Cas d'usage

- Vérifier qu'une migration a créé les bons index.
- Comparer deux bases.

## Quand l'utiliser

Pendant le développement, sur une copie de la base.

## Alternatives

- **sqlite3** : le shell officiel, moins lisible

## Compatibilité

Version 0.4.0, pour macOS et Linux. Lit les bases **SQLite 3.35** ou plus récentes, jamais une base chiffrée.

## Installation et options

L'option `--format` accepte table (par défaut) ou json.

```bash
go install example.com/sqlite-inspect@v0.4.0
sqlite-inspect --format json copie.db
```

*Installer, puis inspecter une copie.*
