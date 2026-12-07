## En bref

Exemple fictif. Spring Boot 3.2 peut exécuter les requêtes sur des **virtual threads** de Java 21 avec une seule propriété. Le gain vient surtout des services qui attendent des entrées-sorties.

## Ce qui change

- Nouvelle propriété `spring.threads.virtual.enabled`.
- Tomcat et Jetty utilisent un exécuteur de virtual threads quand elle est activée.

## Activer les virtual threads

Il faut **Java 21** au minimum. La propriété s'ajoute dans `application.properties`.

```properties
spring.threads.virtual.enabled=true
```

*Active les virtual threads pour le serveur web et les tâches planifiées.*

## Versions

- Spring Boot 3.2
- Java 21

## Pièges

- Un bloc `synchronized` long épingle le virtual thread à son thread porteur.

## Liens

- [Notes de version (exemple)](https://example.com/spring-boot-3.2)
