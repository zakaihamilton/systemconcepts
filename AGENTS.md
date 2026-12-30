# AGENTS.md

## Cursor Cloud specific instructions

System Concepts is a single Next.js 16 (App Router) app — a multilingual, offline-first PWA. There is one service: the Next.js server. See `README.md` for the full command list and `.env.example` for configuration.

### Node version

The repo requires Node 24 (`.nvmrc`). In Cursor Cloud, non-login shells may resolve Node 22 at `/exec-daemon/node` first on `PATH`.

In Cursor Cloud, use `bash -lc '<cmd>'` or run `nvm use 24` first if `node --version` reports the wrong version.

### Running / lint / test / build

Standard scripts live in `package.json` (`dev`, `lint`, `typecheck`, `test`, `build`, `start`, `test:e2e`). Run them under Node 24. `pnpm dev` serves on `http://localhost:3000`.

### Local-only development

The app runs fully locally with no external services. MongoDB, AWS/Wasabi storage, and email are all optional — features backed by an unconfigured service are simply unavailable, while the public UI plus local/offline features (settings, language, theme, tags, groups, storage) work. Copy `.env.example` to `.env.local` (all values optional for local dev).

### Service workers / offline

Service workers register only in a production build (`pnpm build && pnpm start`), not in `pnpm dev`. Test offline/PWA behavior against a production build.

### E2E tests

Playwright (`pnpm test:e2e`) needs a Chromium install first: `pnpm exec playwright install --with-deps chromium` (heavy, not part of the startup update script). It builds and serves a production server on port `3107` itself.
