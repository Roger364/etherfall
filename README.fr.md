# ÆTHERFALL

> 🇫🇷 Français · [🇬🇧 English](README.md)

Jeu de stratégie et de construction de base sur l'exoplanète hostile Xylos-9 : étendez votre colonie, maîtrisez l'énergie, percez le secret du signal. Fait partie de Bisse Studio.

**Jouer : [etherfall.bissestudio.ch](https://etherfall.bissestudio.ch)**

## À propos

ÆTHERFALL est un jeu de stratégie xéno-architectural : construisez la première colonie humaine sur Xylos-9, gérez ressources et énergie, décodez un signal alien. Fonctionne entièrement dans le navigateur ; déployé sur Cloudflare Workers.

## Assistante IA (ARIA)

ARIA est la guide du jeu. Ses réponses passent par la route same-origin `/api/chat`, qui essaie trois fournisseurs gratuits dans l'ordre :

1. **Pollinations** — tier anonyme ; le secret optionnel `POLLINATIONS_TOKEN` relève ses limites.
2. **Workers AI** — binding `AI` déclaré dans `wrangler.jsonc` (10 000 Neurons/jour sur le plan Free, aucune clé).
3. **BlockRun** — modèles gratuits, sans clé.

La première réponse non vide gagne. Si les trois échouent, le jeu répond localement et retente plus tard. La chaîne est bornée à 19 s et couverte par `tests/worker-chat.test.ts` ; le détail est dans [`docs/AI-TEXT.md`](docs/AI-TEXT.md). La jambe BlockRun a été forcée depuis l'egress Cloudflare le 2026-12-08 (`200`, `X-Chat-Provider: blockrun`), puis la production est revenue au défaut `workers-ai` ; les commandes de drill et de restauration sont dans [`docs/AI-TEXT.md`](docs/AI-TEXT.md) §10.

## Stack

- Vite, TypeScript, React 18
- Cloudflare Workers (Wrangler), bindings `ASSETS` et `AI`
- Nom du package : `aetherfall` (voir `package.json`)

## Développement

Prérequis : [Bun](https://bun.sh) (dernière version).

```bash
bun install
bun run dev          # http://localhost:5173
bun run build        # tsc --noEmit && vite build
bun run preview      # prévisualiser le build de production
bun run test         # 295 tests Vitest
bun run test:engine  # tests du moteur
bun run test:assistant
bun run test:voice
bun run check:i18n   # cohérence i18n
```

Déploiement (Cloudflare Workers) :

```bash
bun run build
bunx wrangler deploy
```

Le Worker est `etherfall` ; `wrangler.jsonc` attache le custom domain `etherfall.bissestudio.ch` et le binding `AI`. Déploiement, vérification et rollback sont documentés dans [`docs/CLOUDFLARE.md`](docs/CLOUDFLARE.md).

## Licence

MIT — voir [LICENSE](LICENSE).

## Sécurité

Voir [SECURITY.md](SECURITY.md).

## Contribuer

Issues et pull requests bienvenus. Ouvrez une issue d'abord pour les gros changements.

## Contact

contact@bissestudio.ch
