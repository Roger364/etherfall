# Contributing to ÆTHERFALL

Thanks for your interest. This project is a strategy game built with Vite + TypeScript + React, deployed to Cloudflare Workers.

## Getting started

1. Fork and clone the repo.
2. Install [Bun](https://bun.sh).
3. `bun install && bun run dev`.
4. Run checks before committing: `bun run check:i18n && bunx tsc --noEmit && bun run test:engine`.

## Pull requests

- Open an issue first for large changes.
- Keep PRs focused and small.
- Include tests for new engine logic.
- Update i18n strings in both `en` and `fr` when adding UI text.

## Code style

- TypeScript strict mode. No `any` without justification.
- Engine logic is pure and deterministic (see `src/game/rng.ts`).
- All user-facing strings go through the i18n system.

## Reporting bugs

Use the bug report template (`.github/ISSUE_TEMPLATE/bug_report.md`). Include browser/OS, steps to reproduce, and expected vs actual behavior.