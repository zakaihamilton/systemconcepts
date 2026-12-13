# System Concepts

System Concepts is a Next.js application for browsing, researching, playing, editing, and synchronizing a multilingual library of articles and recorded sessions. It is installable as a PWA and can continue serving cached content while offline.

## Requirements

- Node.js 24 (see `.nvmrc`)
- pnpm 10.33.0 (pinned in `package.json`)

```bash
pnpm install --frozen-lockfile
cp .env.example .env.local
pnpm dev
```

Open [http://localhost:3000](http://localhost:3000). The public shell and local/offline features do not require production credentials.

## Architecture

- `app/` contains the Next.js App Router entrypoints, API routes, and offline fallback.
- `src/components/` contains shared application and widget components.
- `src/views/` contains route-level product views.
- `src/storage/` contains concrete local, AWS, and Wasabi storage adapters.
- `src/sync/` contains manifest-based synchronization and migration orchestration.
- `src/util/` contains browser, API, domain, data, authentication, and storage utilities.
- `src/data/languages/` contains per-language copy and content metadata.
- `src/types/` contains shared TypeScript types.

Client navigation uses hash routes for compatibility with installed/offline deployments. Do not change route names, storage paths, or manifest shapes without a migration plan.

## Configuration

Copy `.env.example` to `.env.local` and fill only the services needed for the workflow you are testing.

| Variable | Purpose | Required |
| --- | --- | --- |
| `NEXT_PUBLIC_SITE_URL`, `SITE_URL` | Absolute application URL and internal API verification | Production/RSS |
| `NEXT_PUBLIC_LOG_LEVEL`, `LOG_LEVEL` | Browser and server log thresholds | No |
| `TRUSTED_CLIENT_IP_HEADER` | Client-IP header overwritten by a trusted reverse proxy (defaults to Vercel’s header) | Self-hosted authentication |
| `MONGO_URL`, `MONGO_DB` | Accounts and MongoDB-backed personal data | Authentication/personal data |
| `AWS_REGION`, `AWS_ENDPOINT`, `AWS_BUCKET`, `AWS_ID`, `AWS_SECRET` | S3-compatible storage | AWS storage |
| `WASABI_URL` | Wasabi media/proxy URL | Wasabi storage |
| `RSS_MEDIA_SECRET` | Authorizes public RSS media and transcript links | Production RSS |
| `GMAIL_USER`, `GMAIL_PASSWORD`, `GMAIL_FROM` | Password-reset email | Email delivery |

For self-hosted authentication, set `TRUSTED_CLIENT_IP_HEADER` to the header your reverse proxy overwrites with the client address (for example, `x-real-ip` or `x-forwarded-for`). Prevent direct access to the Next.js server so callers cannot forge that header. Without a resolved client address, requests share the `unknown` rate-limit bucket. `AWS_REGION` defaults to `sfo3` for existing DigitalOcean deployments; set it to the actual region for other storage providers.

Never commit real credentials. Logging redacts common credential and token fields, but secrets should still not be passed as diagnostic context.

## Storage and synchronization

The storage facade dispatches operations to enabled adapters while preserving device-prefixed paths such as `local/...`, `aws/...`, and `wasabi/...`. Synchronization compares local and remote manifests, downloads remote changes, uploads local changes, resolves supported conflicts, and persists manifests and caches locally.

AWS, Wasabi, MongoDB, and email integrations are optional in local development. Features backed by an unconfigured service will be unavailable, while public and cached local content can still run.

## PWA and offline behavior

The TypeScript sources in `src/browser-runtime/` generate the browser theme script and service worker in `public/` during development, builds, and test runs. Production builds generate a build-specific service worker that precaches the application shell, JavaScript, CSS, bundled fonts, and core public assets. Cached local content can be reopened after an offline reload, including hash deep links. Session API responses use network-first caching; authenticated APIs and media URLs are not cached by the worker. Updates activate after existing app tabs close. The service worker provides the offline fallback and runtime caching rules; `/~offline` is the document fallback. Service workers register only in production, so use a production build to test offline behavior.

```bash
pnpm build
pnpm start
```

To inspect production webpack bundle sizes, run `pnpm analyze`. Reports are written to `.next/analyze/` (`client.html`, `nodejs.html`, and `edge.html`) without opening a browser.

## Verification

Linting uses Biome (`biome check .`). Type checking uses `tsc --noEmit`.

```bash
pnpm lint
pnpm typecheck
pnpm test --runInBand
pnpm test:coverage
pnpm build
pnpm test:e2e
```

`pnpm verify` runs the complete sequence. Jest enforces a global coverage gate of **80%** for statements, branches, functions, and lines. Playwright tests use intercepted requests and seeded browser state; they must not depend on production databases, storage accounts, email, or user credentials.

`pnpm audit:dependencies` fails on high-severity dependency advisories. Before deploying a MongoDB-backed environment, run `pnpm db:indexes` with `MONGO_URL` and `MONGO_DB` configured. It is idempotent and provisions the user/session/challenge/rate-limit uniqueness and expiry indexes.

The production CSP allows only the configured site and storage origins. Set `AWS_ENDPOINT` and `WASABI_URL` to their real origins before deploying; broad third-party browser connections are intentionally not allowed.

## Deployment

Deploy the production build to a Node-compatible platform such as Vercel. Configure only the environment variables required by enabled services. CI uses Node from `.nvmrc`, installs from `pnpm-lock.yaml`, and runs lint, dependency audit, type checking, Jest (including the coverage gate), the production build, and deterministic Chromium smoke tests.

## Jobatarium transcription queue

When an authenticated group sync discovers a new session with an .m4a recording, SystemConcepts submits it to the Jobatarium queue as screens.transcriber.process. Submissions use a stable idempotency key, so retries do not create duplicate jobs. The browser sends the session object key and session ID to a same-origin route; the producer credential stays server-side. After the job succeeds, Jobatarium calls `/api/jobatarium/completions` with a signed callback. System Concepts stores the event in the configured AWS-compatible bucket, and the app refreshes that session's metadata and acknowledges the event when the user is signed in and online.

Failed submissions include Jobatarium's HTTP status and error detail in the update log and are kept in a per-user retry list in the browser. Use **Retry** in the update log to resubmit failures, or use the queue action beside a recent audio session to submit it directly. Both paths reuse the stable idempotency key.

Set `JOBATARIUM_ORGANIZATION_ID`, `JOBATARIUM_PRODUCER_TOKEN`, and `JOBATARIUM_CALLBACK_SECRET` in the server environment. The producer token needs only `jobatarium:jobs:submit`. Set `SYSTEMCONCEPTS_JOBATARIUM_CALLBACK_URL` in Jobatarium to this app's `/api/jobatarium/completions` URL and set `SYSTEMCONCEPTS_JOBATARIUM_CALLBACK_SECRET` to the same callback secret. The callback queue uses `AWS_BUCKET`, `AWS_ID`, and `AWS_SECRET`; it is isolated by the authenticated user's ID. The queue submission endpoint is fixed to `https://jobatarium.vercel.app/api/jobs`.

## English session metadata queue

The Sessions page can queue English summaries and tags for every supported non-image session. Image-only sessions are excluded, and only admins can enqueue jobs. The producer submits jobs to the `screens.session-metadata.process` Jobatarium handler with a media `sourceKey`, an optional `transcriptKey`, existing tags, and `targetLanguage: "English"`. The handler must leave source recordings and transcripts unchanged, derive or translate summaries and tags into English, and return `summaryText` and `tags` in its Jobatarium result. Jobatarium's signed System Concepts completion dispatcher must forward those result fields with `completionKind: "metadata"` and `status: "completed"` to `/api/jobatarium/completions`. Failed jobs should also send `status: "failed"`, the original `sourceKey`, and an `error` string so the app can offer a retry. System Concepts rejects generated summary/tag values containing Hebrew characters, writes successful output to a per-session `.english.json` sidecar, and applies it during the normal targeted session refresh. The Jobatarium dispatcher and worker must register this metadata handler for the queue action to run end to end.
