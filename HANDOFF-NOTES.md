# Notes de l’auteur — suite de l’audit gameplay ERNIE 5.5

Portée : `src/game/engine.ts`, `scripts/test-engine.ts`, `build.ref.json`, docs de build.

Objectif : corriger les deux constats bloquants de la revue gameplay — clés de ressources inconnues dans `grantResources()` et récompenses non routées, puis test de finale silencieusement sauté selon le hasard de la carte.

Détail :
- `grantResources()` ignore désormais toute clé absente de `RESOURCES`, ce qui empêche une propriété `NaN` non clampée.
- Les ordres d’équipage (botaniste/xénologue) et le cargo de mission passent maintenant par `grantResources()` ; les deux assert supplémentaires couvrent le clamp et la clé inconnue.
- Le test de finale cherche deux tuiles libres adjacentes au lieu de dépendre de `1,0` et `0,1` ; l’existence du fixture est désormais assertée, et l’alimentation de la balise est vérifiée avant l’ouverture.
- Le mapping des `PlacementIssue` est rendu exhaustif avec un `switch`, `unknown` étant traité explicitement.

Hors périmètre volontaire : assistant, moteur/sauvegarde, Worker, UI et outillage, déjà audités. Bundle recalculé : `index-C71lNi5i.js`, SHA-256 `df9b254f…2713`.

Point à relire en priorité : `clampResources()` reste appelé après les ordres d’équipage pour la consommation d’eau ; confirmer que ce double passage n’écrase pas une autre récompense.
