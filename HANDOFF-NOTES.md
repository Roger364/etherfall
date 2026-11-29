# Notes de l’auteur — revue du repli daily et du handoff

Portée : `src/game/assistant.ts`, `src/components/Assistant.tsx`, `src/game/i18n.ts`, `scripts/test-assistant-text.ts`, `generate-handoff.sh`, `docs/AI-TEXT.md`, `docs/INTEGRATION.md`, `docs/PERFORMANCE.md`, `docs/CLOUDFLARE.md`, `docs/VOICE.md`, `build.ref.json`.

Objectif : garantir l’équité des daily challenges, rendre le badge local honnête dans ce cas, corriger le faux signal `Tests=FAIL Lint=FAIL` du handoff généré, et documenter la règle Cloudflare de limitation de débit à poser côté dashboard (hors dépôt).

Hors périmètre volontaire : le code de jeu, le Worker et la CI, déjà audités. Le hash du bundle est recalculé après ces changements.

Vérification attendue : `bun run test:assistant` prouve le message d’erreur `AI disabled` et l’absence d’appel à `fetch` en daily ; `bun run check:i18n` annonce 835 clés ; `bun run build` produit `index-MHf8EPPS.js` (SHA-256 `8591e92e…3546`). Le prochain `HANDOFF.md` doit afficher `Tests=OK Lint=N/A` au lieu de `Tests=FAIL Lint=FAIL`.

Point à relire en priorité : le badge `MODE LOCAL · DAILY` repose sur `state.daily` au moment du `catch` ; confirmer qu’un changement de run en cours de requête ne peut pas afficher le mauvais badge.
