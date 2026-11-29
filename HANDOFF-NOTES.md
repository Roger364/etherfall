# Notes de l’auteur — revue du déterminisme

Portée de cette étape : moteur de jeu uniquement — `src/game/engine.ts`, `rng.ts`, `contracts.ts`, `events.ts`, `types.ts` et `scripts/test-engine.ts`.

Hors périmètre volontaire : `src/components/Cosmos.tsx` (étoiles décoratives), `src/game/audio.ts` (bruit de fond) et `src/components/Intro.tsx` (graine choisie par le joueur). Le hasard y est visuel ou d’entrée ; il ne doit pas être déterministe.

Vérification attendue : `bun run test:engine` contient désormais un test de rejeu sur 12 cycles avec la graine 42. Ce test échouait avant la modification (`nextEventIn` 37 contre 43, offres de contrat différentes).

Point à relire en priorité : les anciennes sauvegardes sans `rng` ni `idSeq` reçoivent une graine dérivée de `seed`, `sol` et `cycle`. Confirmer que cette migration ne casse pas la reprise ni la génération des offres.

## Corrections après la première revue

- `loadGame()` conserve désormais l'`idSeq` persisté et prend aussi en compte les ids de toasts ; deux tests dédiés couvrent ces cas.
- `randomPick()` lève une erreur explicite sur un pool vide au lieu de renvoyer `undefined` ; un test couvre ce cas.
- Les deux chemins refusés de `upgrade()` utilisent désormais un brouillon au lieu de muter l'état d'entrée ; trois tests couvrent la pureté et le rejeu.
