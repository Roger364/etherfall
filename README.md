# ÆTHERFALL

> 🇬🇧 English · [🇫🇷 Français](README.fr.md)

Strategy and base-building game on the hostile exoplanet Xylos-9: expand your colony, master energy, uncover the secret of the signal. Part of Bisse Studio.

**Play: [etherfall.bissestudio.ch](https://etherfall.bissestudio.ch)**

## About

ÆTHERFALL is a xenno-architectural strategy game: build the first human colony on Xylos-9, manage resources and energy, and decode an alien signal. Runs entirely in the browser; deployed to Cloudflare Workers.

## AI assistant (ARIA)

ARIA is the in-game guide. Its replies come from the same-origin `/api/chat` route, which tries three free providers in order:

1. **Pollinations** — anonymous tier; the optional `POLLINATIONS_TOKEN` secret raises its limits.
2. **Workers AI** — the `AI` binding declared in `wrangler.jsonc` (10,000 Neurons/day on the Free plan, no key).
3. **BlockRun** — free models, no key.

The first non-empty answer wins. If all three fail, the game answers locally and retries later. The chain is bounded to 19 s and covered by `tests/worker-chat.test.ts`; details are in [`docs/AI-TEXT.md`](docs/AI-TEXT.md). The BlockRun leg was forced from Cloudflare egress on 2026-12-08 (`200`, `X-Chat-Provider: blockrun`), then production returned to the `workers-ai` default; drill and restoration commands are in [`docs/AI-TEXT.md`](docs/AI-TEXT.md) §10.

## Stack

- Vite, TypeScript, React 18
- Cloudflare Workers (Wrangler), bindings `ASSETS` and `AI`
- Package name: `aetherfall` (see `package.json`)

## Development

Prerequisites: [Bun](https://bun.sh) (latest).

```bash
bun install
bun run dev          # http://localhost:5173
bun run build        # tsc --noEmit && vite build
bun run preview      # preview the production build
bun run test         # 295 Vitest tests
bun run test:engine  # engine tests
bun run test:assistant
bun run test:voice
bun run check:i18n   # i18n consistency
```

Deploy (Cloudflare Workers):

```bash
bun run build
bunx wrangler deploy
```

The Worker is `etherfall`; `wrangler.jsonc` attaches the custom domain `etherfall.bissestudio.ch` and the `AI` binding. Deployment, verification and rollback are documented in [`docs/CLOUDFLARE.md`](docs/CLOUDFLARE.md).

## License

MIT — see [LICENSE](LICENSE).

## Security

See [SECURITY.md](SECURITY.md).

## Contributing

Issues and pull requests are welcome. Please open an issue first for large changes.

## Contact

contact@bissestudio.ch
