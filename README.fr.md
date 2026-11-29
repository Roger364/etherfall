# ÆTHERFALL

> 🇫🇷 Français · [🇬🇧 English](README.md)

Jeu de stratégie et de construction de base sur l'exoplanète hostile Xylos-9 : étendez votre colonie, maîtrisez l'énergie, percez le secret du signal. Fait partie de Bisse Studio.

## À propos

ÆTHERFALL est un jeu de stratégie xéno-architectural : construisez la première colonie humaine sur Xylos-9, gérez ressources et énergie, décodez un signal alien. Fonctionne entièrement dans le navigateur ; déployable sur Cloudflare Workers.

## Stack

- Vite, TypeScript, React
- Cloudflare Workers (wrangler)
- Nom du package : `aetherfall` (voir `package.json`)

## Développement

Prérequis : [Bun](https://bun.sh) (dernière version).

```bash
bun install
bun run dev          # http://localhost:5173
bun run build        # tsc --noEmit && vite build
bun run preview      # prévisualiser le build de production
bun run test:engine  # tests du moteur
bun run check:i18n   # cohérence i18n
```

Déploiement (Cloudflare Workers) :

```bash
bun run build
npx wrangler deploy
```

## Licence

MIT — voir [LICENSE](LICENSE).

## Sécurité

Voir [SECURITY.md](SECURITY.md).

## Contribuer

Issues et pull requests bienvenus. Ouvrez une issue d'abord pour les gros changements.

## Contact

contact@bissestudio.ch
