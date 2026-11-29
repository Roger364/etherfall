# Notes de l’auteur — revue du durcissement HTTP et du bundle

Portée : `public/_headers`, `index.html`, `wrangler.jsonc`, `vite.config.ts`, `build.ref.json`, `docs/CLOUDFLARE.md`, `docs/INTEGRATION.md`, `docs/PERFORMANCE.md`, `docs/VOICE.md`, `.github/workflows/ci.yml`.

Objectif : headers HTTP de sécurité (CSP exacte, HSTS, nosniff, referrer, permissions), observabilité Cloudflare activée, séparation React/application pour supprimer le warning Vite, metadata SEO de base, et références de build recalculées sur les trois assets réels.

Hors périmètre volontaire : le code de jeu, le modèle Aria, le Worker chat et les tests, déjà audités.

Vérification attendue : `bun run build` produit `react-BdZgHC1P.js`, `index-BIH1tvbb.js` et `style-B8HIwzB2.css` avec les hashes de `build.ref.json` ; la CI itère sur les trois assets.

Point à relire en priorité : la CSP HTTP et la CSP meta se cumulent ; confirmer que l’intersection reste compatible avec l’application (Google Fonts, Hugging Face, same-origin, blob/media). La limitation de débit reste en mémoire par isolate : non traitée ici.

## Suite de la revue

- La CI vérifie d’abord avec Bun que `assets` est un tableau non vide : un `build.ref.json` invalide fait maintenant échouer le job au lieu d’être avalé par une boucle vide. Aucune dépendance à `jq`, absent de l’environnement local.
- `Permissions-Policy` ferme aussi le micro : aucun flux `getUserMedia`/`MediaRecorder` n’existe dans l’application livrée.
