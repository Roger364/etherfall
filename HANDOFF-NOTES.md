# Notes de l’auteur — revue des correctifs de gameplay

Portée : `src/game/placement.ts` (nouveau), `src/game/engine.ts`, `src/components/Board.tsx`, `scripts/test-engine.ts`.

Objectif : une tuile mise en évidence sur le plateau ne peut plus être refusée par le réducteur ; toutes les récompenses passent par un octroi borné ; la finale exige une balise encore présente et alimentée.

Hors périmètre volontaire : les réglages texte d’Aria, le Worker et la documentation de build, déjà audités. Les hashes de build seront régénérés en fin d’étape 5, ces changements modifiant le bundle.

Vérification attendue : `bun run test:engine` couvre la doctrine partagée, le plafond de ressources, l’absence de finale sans balise et l’ouverture avec balise alimentée.

Point à relire en priorité : `placementIssue` inclut désormais l’argent : le plateau ne mettra plus en évidence une tuile que le joueur ne peut pas payer. Confirmer que le message de refus reste pertinent.

## Suite de la revue

- Le `useMemo` du plateau dépend maintenant de `s.resources` et `s.doctrine`, que `canPlace` lit.
- Le test de doctrine exclut les tuiles à point d’intérêt, sinon `placementIssue` renvoyait `landmark` avant `doctrine`.
