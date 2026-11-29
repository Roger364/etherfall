# ÆTHERFALL

> 🇬🇧 English · [🇫🇷 Français](README.fr.md)

Strategy and base-building game on the hostile exoplanet Xylos-9: expand your colony, master energy, uncover the secret of the signal. Part of Bisse Studio.

## About

ÆTHERFALL is a xenno-architectural strategy game: build the first human colony on Xylos-9, manage resources and energy, and decode an alien signal. Runs entirely in the browser; deployable to Cloudflare Workers.

## Stack

- Vite, TypeScript, React
- Cloudflare Workers (wrangler)
- Package name: `aetherfall` (see `package.json`)

## Development

Prerequisites: [Bun](https://bun.sh) (latest).

```bash
bun install
bun run dev          # http://localhost:5173
bun run build        # tsc --noEmit && vite build
bun run preview      # preview the production build
bun run test:engine  # engine tests
bun run check:i18n   # i18n consistency
```

Deploy (Cloudflare Workers):

```bash
bun run build
npx wrangler deploy
```

## License

MIT — see [LICENSE](LICENSE).

## Security

See [SECURITY.md](SECURITY.md).

## Contributing

Issues and pull requests are welcome. Please open an issue first for large changes.

## Contact

contact@bissestudio.ch
