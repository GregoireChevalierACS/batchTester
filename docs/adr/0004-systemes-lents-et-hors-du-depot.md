# ADR 0004 — Systèmes lents et systèmes gardés hors du dépôt

**Statut** : acceptée (2026-12-03)

## Contexte

Un système externe peut piloter une vraie application plutôt qu'un modèle : relaisMetier, par exemple, rejoue une semaine de courriels sur sa pile Docker et mesure la durée de traitement. Une itération y dure des minutes, alors que l'adapter externe (ADR 0003) juge bloqué un programme qui ne répond pas en 10 s. Une telle pile ne supporte qu'une itération à la fois, alors que le runner en lance 8 par défaut. Enfin, ce système appartient au projet qu'il teste : le copier dans `systemes/` le séparerait du code qu'il mesure.

## Décision

- `systeme.json` accepte deux réglages facultatifs, des entiers positifs :
  - `delai` : les millisecondes accordées au démarrage et à chaque itération (10 000 par défaut) ;
  - `simultanees` : le nombre d'itérations confiées au programme en même temps (sans limite par défaut).
- La limite est tenue par l'adapter, pas par le runner : les itérations en trop attendent dans une file, et leur délai ne court qu'à partir de leur envoi au programme. Le runner, l'interface et la ligne de commande n'ont rien à savoir.
- Le serveur découvre aussi les dossiers de systèmes listés dans `BATCHTESTER_SYSTEMES`, séparés comme dans `PATH` (`;` sous Windows, `:` ailleurs). Les systèmes du dépôt passent en premier. Un nom déjà pris est rapporté au démarrage, et l'homonyme est fermé ; un dossier illisible est rapporté sans empêcher les autres.

## Conséquences

- Un système lent se déclare lui-même : `{ "commande": "node", "arguments": ["systeme.mjs"], "delai": 900000, "simultanees": 1 }`.
- Un système qui mesure une vraie application ne redonne pas le même résultat pour la même graine (les durées varient). Gardé hors du dépôt, il n'est pas soumis à la suite de contrat ; au rechargement depuis l'historique, l'interface signale que le résultat diffère.
- Un système hors du dépôt exécute le code d'un autre projet : comme le serveur, il n'est fait que pour la machine locale.
