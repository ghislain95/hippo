## Objectif

Exemple fictif. Faire redémarrer un conteneur dont l'application ne répond plus.

## Prérequis

- Docker Compose v2
- Un service qui expose une route de santé

## Étapes

### 1. Déclarer le healthcheck

Ajouter le bloc `healthcheck` au service.

```yaml
healthcheck:
  test: ["CMD", "/app", "healthcheck"]
  interval: 30s
  retries: 3
```

### 2. Vérifier l'état

La colonne `STATUS` de `docker compose ps` affiche `healthy` après le premier contrôle réussi.

## Résultat attendu

Le conteneur passe en `healthy`, et en `unhealthy` après trois échecs.

## Dépannage

- Une image sans shell ne peut pas lancer `CMD-SHELL` : utiliser la forme `CMD`.
