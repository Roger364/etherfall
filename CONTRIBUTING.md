# Contributing to ÆTHERFALL

Thanks for your interest. ÆTHERFALL is a strategy and base-building (xenno-architectural) game on the hostile exoplanet Xylos-9, part of Bisse Studio. It is built with Vite + TypeScript + React and deployed to Cloudflare Workers.

## Getting started

1. Fork and clone the repo.
2. Install [Bun](https://bun.sh).
3. `bun install && bun run dev`.
4. Run checks before committing: `bun run test && bun run test:engine && bun run test:voice && bun run check:i18n && bunx tsc --noEmit && bun run build`.

## Pull requests

- Open an issue first for large changes.
- Keep PRs focused and small.
- Include tests for new engine logic (add them in `scripts/test-engine.ts`).
- For the AI chat chain, add cases to `tests/worker-chat.test.ts` (provider fallthrough, timeouts, same-origin guard).
- Update i18n strings in all five locales (`fr`, `en`, `it`, `de`, `es`) when adding UI text; `bun run check:i18n` enforces parity.

## Code style

- TypeScript strict mode. No `any` without justification.
- Engine logic is pure and deterministic given a seed (see `src/game/hex.ts`, `mulberry32`).
- All user-facing strings go through the i18n system.

## Reporting bugs

Use the bug report template (`.github/ISSUE_TEMPLATE/bug_report.md`) or the feature request template (`.github/ISSUE_TEMPLATE/feature_request.md`). See `.github/PULL_REQUEST_TEMPLATE.md` for PRs. Include browser/OS, steps to reproduce, and expected vs actual behavior.

## License

MIT — see [LICENSE](LICENSE).

## Security

Report vulnerabilities privately to contact@bissestudio.ch. See [SECURITY.md](SECURITY.md).

## Code of Conduct

Be respectful and constructive. Maintainers may remove contributions that violate this.

## Support

contact@bissestudio.ch · [README.fr.md](README.fr.md) for the French version.