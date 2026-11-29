# HANDOFF — WorkBuddy → KiloCode (audit)

> Ce fichier est **généré par WorkBuddy** à chaque commit de travail. KiloCode le lit pour comprendre le contexte avant de lancer `/review` ou l'agent `audit`.
> Ne pas commiter ce fichier (ajouté au `.gitignore` du projet). Il sert de contrat ponctuel.

---

## 1. Ce qui a changé (résumé)

- **Branche** : `agent/workbuddy/etherfall-hardening`
- **Commit de base** : `95f8789` (`main`)
- **Commit tête** : `ebf355e` — moteur: conserver le curseur d'ids sauvegarde et rejeter les pools vides
- **Fichiers modifiés** :
  - scripts/test-engine.ts
  - src/game/engine.ts
  - src/game/rng.ts
- **Lignes ajoutées / supprimées** :

```
 scripts/test-engine.ts | 29 ++++++++++++++++++++++++++++-
 src/game/engine.ts     | 11 +++++++----
 src/game/rng.ts        |  1 +
 3 files changed, 36 insertions(+), 5 deletions(-)
```

## 1b. Diff complet MASQUE (source de verite — NE PAS lancer git diff, il sera refuse)

> 0 secret(s) masque(s) automatiquement. Leur presence est reelle et doit etre signalee ; leur valeur n'est pas communiquee a l'agent.

```diff
diff --git a/scripts/test-engine.ts b/scripts/test-engine.ts
index d2f4308..7f00455 100644
--- a/scripts/test-engine.ts
+++ b/scripts/test-engine.ts
@@ -1,5 +1,6 @@
-import { startGame, reducer, loadGame, saveGame, clearSave, isValidSave, VERSION } from '../src/game/engine';
+import { startGame, reducer, loadGame, saveGame, clearSave, isValidSave, SAVE_KEY, VERSION } from '../src/game/engine';
 import { createIntro } from '../src/game/engine';
+import { randomPick } from '../src/game/rng';
 import type { Action } from '../src/game/types';
 
 // Minimal localStorage mock for bun
@@ -80,5 +81,31 @@ const ticks: Action[] = Array.from({ length: 12 }, () => ({ type: 'tick' }));
 assert(startGame(42).runId === startGame(42).runId, 'runId deterministic for same seed');
 assert(replay(42, ticks) === replay(42, ticks), 'same seed and actions replay identically');
 
+// Test 8: reloading keeps the persisted id cursor
+const seqState = startGame(7);
+store[SAVE_KEY] = JSON.stringify({
+  ...seqState,
+  log: [{ id: 2, sol: 1, text: 'old', kind: 'info' }],
+  toasts: [],
+  idSeq: 50,
+});
+assert(loadGame()?.idSeq === 50, 'loadGame preserves persisted idSeq');
+clearSave();
+
+// Test 9: toast ids also advance the cursor
+store[SAVE_KEY] = JSON.stringify({
+  ...seqState,
+  log: [],
+  toasts: [{ id: 60, text: 'old', kind: 'info' }],
+  idSeq: 50,
+});
+assert(loadGame()?.idSeq === 61, 'loadGame accounts for toast ids');
+clearSave();
+
+// Test 10: an empty random pool fails loudly instead of returning undefined
+let emptyPoolThrew = false;
+try { randomPick(s0, []); } catch { emptyPoolThrew = true; }
+assert(emptyPoolThrew, 'randomPick rejects empty pools');
+
 console.log(failures === 0 ? '\nENGINE TESTS OK' : `\n${failures} FAILURE(S)`);
 process.exit(failures === 0 ? 0 : 1);
\ No newline at end of file
diff --git a/src/game/engine.ts b/src/game/engine.ts
index 38de7e0..7bf6553 100644
--- a/src/game/engine.ts
+++ b/src/game/engine.ts
@@ -1292,10 +1292,13 @@ export function loadGame(): GameState | null {
     const parsed = JSON.parse(raw) as GameState;
     if (!isValidSave(parsed)) return null;
     // Continue ids after the restored log so React keys never collide.
-    const restoredIds = (parsed.log ?? [])
-      .map((entry) => Number(entry?.id))
-      .filter((id) => Number.isFinite(id));
-    parsed.idSeq = Math.max(1, ...restoredIds, 0) + 1;
+    const restoredIds = [
+      ...(parsed.log ?? []).map((entry) => Number(entry?.id)),
+      ...(parsed.toasts ?? []).map((toast) => Number(toast?.id)),
+    ].filter((id) => Number.isFinite(id));
+    const persistedSeq = Number(parsed.idSeq);
+    const baseSeq = Number.isFinite(persistedSeq) ? Math.floor(persistedSeq) : 1;
+    parsed.idSeq = Math.max(baseSeq, 1, ...restoredIds.map((id) => id + 1));
     parsed.rng = Number.isFinite(parsed.rng)
       ? parsed.rng >>> 0
       : ((parsed.seed ^ Math.imul(parsed.sol, 2654435761) ^ parsed.cycle) >>> 0) || 1;
diff --git a/src/game/rng.ts b/src/game/rng.ts
index 91f4b2e..b9b7783 100644
--- a/src/game/rng.ts
+++ b/src/game/rng.ts
@@ -20,5 +20,6 @@ export function randomInt(s: GameState, maxExclusive: number): number {
 }
 
 export function randomPick<T>(s: GameState, values: readonly T[]): T {
+  if (values.length === 0) throw new Error('randomPick: empty pool');
   return values[randomInt(s, values.length)];
 }
```

## 2. Pourquoi (intent)

moteur: conserver le curseur d'ids sauvegarde et rejeter les pools vides

## 3. Commandes lancées (preuves de bon fonctionnement)

```bash
# npm run build
# npm test
# npm run lint

# Résultats : Build=OK Tests=FAIL Lint=FAIL
```

## 4. Doutes / zones fragiles (optionnel)

# Notes de l’auteur — revue du déterminisme

Portée de cette étape : moteur de jeu uniquement — `src/game/engine.ts`, `rng.ts`, `contracts.ts`, `events.ts`, `types.ts` et `scripts/test-engine.ts`.

Hors périmètre volontaire : `src/components/Cosmos.tsx` (étoiles décoratives), `src/game/audio.ts` (bruit de fond) et `src/components/Intro.tsx` (graine choisie par le joueur). Le hasard y est visuel ou d’entrée ; il ne doit pas être déterministe.

Vérification attendue : `bun run test:engine` contient désormais un test de rejeu sur 12 cycles avec la graine 42. Ce test échouait avant la modification (`nextEventIn` 37 contre 43, offres de contrat différentes).

Point à relire en priorité : les anciennes sauvegardes sans `rng` ni `idSeq` reçoivent une graine dérivée de `seed`, `sol` et `cycle`. Confirmer que cette migration ne casse pas la reprise ni la génération des offres.

## Corrections après la première revue

- `loadGame()` conserve désormais l'`idSeq` persisté et prend aussi en compte les ids de toasts ; deux tests dédiés couvrent ces cas.
- `randomPick()` lève une erreur explicite sur un pool vide au lieu de renvoyer `undefined` ; un test couvre ce cas.

## 5. Contraintes pour la revue

- **Ne pas signaler** : style pur, noms de variables, ordre imports (géré par linter)
- **Focus particulier** : (ex. auth, migration DB, parsing entrée utilisateur)
- **Hors scope** : (ex. refactoring prévu dans un autre PR, dette connue documentée)

## 6. Métadonnées

- **Auteur** : WorkBuddy (agent de la session)
- **Modèle utilisé** : le modèle WorkBuddy de la session courante
- **Date** : `2026-11-29T13:03:57+01:00`
- **Session ID** : `<uuid si dispo>`

---

## Checklist pré-revue (WorkBuddy coche avant d'envoyer)

- [x] `git diff` ne contient que les changements intentionnels
- [x] Build passe (`exit 0`) — npm run build
- [ ] Tests passent (`exit 0`) — npm test
- [ ] Lint passe (`exit 0`) — npm run lint
- [x] `REVIEW.md` existe à la racine sur la branche de base
- [x] Aucun secret / clé / token dans le diff
- [ ] Fichiers générés / lockfiles exclus si non pertinents

---

## Résultat attendu de KiloCode

Une liste de constats au format `REVIEW.md`, ou `AUCUN CONSTAT VALIDE`.

WorkBuddy ne corrige que les constats avec **Cause nommée + Preuve reproductible**.
