# Notes de l’auteur — revue du repli daily et de la limite distribuée

Portée : `src/game/assistant.ts`, `scripts/test-assistant-text.ts`, `docs/AI-TEXT.md`, `build.ref.json` et les docs de build (`CLOUDFLARE`, `INTEGRATION`, `PERFORMANCE`, `VOICE`).

Objectif : garantir l’équité des daily challenges en interdisant tout appel LLM dès que `state.daily` est posé, puis documenter la règle Cloudflare de limitation de débit à poser côté dashboard (hors dépôt).

Hors périmètre volontaire : le code de jeu, le Worker, l’UI et la CI, déjà audités. Le hash du bundle a été recalculé après cette modification.

Vérification attendue : `bun run test:assistant` contient `daily challenge forces a local answer` ; `bun run build` produit `index-BnWf5ypH.js` dont le SHA-256 est `48dd65d189c268232e5830709982ecc77bf8b22b75acdced889086a14b9fda19`.

Point à relire en priorité : `askAria()` refuse la requête en daily, donc l’UI passe dans son `catch` et affiche `localAnswer()` avec le badge `local`. Confirmer que ce badge n’est pas trompeur pour le joueur.
