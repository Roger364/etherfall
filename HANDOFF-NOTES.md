# Notes de l’auteur — revue de la sauvegarde

Portée de cette étape : `src/game/engine.ts` (`isValidSave`, `loadGame`), `src/game/store.tsx` et `scripts/test-engine.ts`.

Objectif : une sauvegarde corrompue ou partielle ne doit jamais figer le jeu sur un événement introuvable ; les valeurs dérivées sont recalculées au chargement ; la sauvegarde est vidée avant fermeture ou changement de visibilité, et immédiatement sur les états décisifs (event, finale, fin de partie).

Hors périmètre volontaire : le déterminisme du moteur, déjà audité et validé à l’étape précédente, et les commits docs ajoutés par Hermes.

Vérification attendue : `bun run test:engine` couvre l’id d’événement inconnu, les nombres non finis, le clamp de la balise, le recalcul de la puissance, le rejet d’un id d’événement mal formé et la reprise d’une sauvegarde pré-RNG.

Point à relire en priorité : `recompute(parsed)` est appelé en fin de chargement et écrase volontairement les caches dérivés (`power`, `jobs`, `eff`, `offline`) ; confirmer qu’aucune valeur sauvegardée utile n’est ainsi perdue.
