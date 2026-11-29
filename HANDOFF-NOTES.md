# Notes de l’auteur — revue de la vérité de build

Portée : `MANIFEST.sha256` (régénéré), `build.ref.json` (nouveau), `docs/CLOUDFLARE.md`, `docs/INTEGRATION.md`, `docs/PERFORMANCE.md`, `docs/VOICE.md`, `.github/workflows/ci.yml`.

Objectif : les hashes documentés correspondent au bundle réellement produit, et la CI échoue si le bundle dérive de la référence. Les preuves vocales historiques restent identifiées comme telles au lieu d’être présentées comme valides pour la version courante.

Hors périmètre volontaire : le code de jeu et le Worker, déjà audités aux étapes précédentes.

Vérification attendue : `bun run build` produit `index-BW9y4V9Z.js` dont le SHA-256 est `f856e621bb29883c71812e0fc9bb015f51f6f8c0fe08f50d078197226a008113` ; `sha256sum --check` sur `build.ref.json` passe ; `grep -R "CmV90r1Z\\|61bf5dca" docs/` ne montre plus que les mentions historiques explicitement datées.

Point à relire en priorité : la CI utilise `jq` et `sha256sum --check --status` ; confirmer que ces commandes existent sur `ubuntu-latest` et qu’une dérive fait bien échouer le job.

## Suite de la revue

La checklist 8.1 mentionne désormais `test:engine`, `test:assistant` et `/api/ai-config`, comme le bloc de commandes et la CI.
