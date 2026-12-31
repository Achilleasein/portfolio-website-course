# Architecture

The site is a React app, pre-rendered to HTML at build time and served by
Firebase Hosting. Cloud Functions do what needs a server, and Firestore keeps
daily counts.

```mermaid
flowchart LR
  V[Visitor] -->|pages| H[Firebase Hosting]
  H -->|/api/cv| CV[downloadCv] --> B[(CV bucket)]
  H -->|/api/contact| C[sendContact] --> G[Email]
  H -->|/api/hit| R[recordHit] --> FS[(Firestore)]
  H -->|/api/admin/*| A[adminStats] --> FS
  H -->|/.env, /example-trap/*| T[honeypot] --> FS
  BU[Budget alert] -->|Pub/Sub| K[capBilling] -->|unlinks billing| P[Project]
  GH[GitHub Actions] -->|deploys| H
```

## Where things are

| Path | What | Lecture |
| --- | --- | --- |
| `index.html`, `src/index.tsx`, `src/App.tsx` | How a page starts | 1 |
| `src/AppRouter.tsx`, `src/content/`, `src/components/` | Routes, pages, components | 2 |
| `src/content/articles_gen_dir/` | Articles: one file each, found automatically | 2 |
| `src/entry-server.tsx`, `tools/prerender.mjs`, `tools/sitemap.ts` | Pre-rendering, metadata, sitemap | 3 |
| `functions/src/` | The backend. `*Logic.ts` and validation files are pure and tested | 4 |
| `.github/workflows/`, `tools/deploy/`, `tools/smoke-test.mjs` | Deploys and rollback | 5 |
| `tools/checks/`, `e2e/` | Checks before a push and in GitHub ([TESTING.md](TESTING.md)) | 3, 5 |
| `tools/dependabot/` | Updates | 5 |
| `functions/src/capBilling.ts` | The cost cap | 5 |
| `firebase.json`, `firestore.rules` | Routes, security headers, database rules | 1, 6 |
| `src/content/dashboard/`, `functions/src/stats.ts` | Private dashboard and its owner check | 6 |
| `functions/src/honeypot.ts`, `honeypotLogic.ts` | Decoys for AI agents | 6 |

## The build

`npm run build` runs three steps: Vite builds the browser app into `build/`,
then a Node copy into `build-ssr/`, and `tools/prerender.mjs` uses that copy
to write one HTML file per page, plus `404.html`.

## Limits every HTTP function keeps

One instance, one request at a time, 256 MiB, a short timeout. That bounds the
cost, and makes the in-memory `RateLimiter` a global limit.

## Places that must stay in sync

| When you change… | Also update… |
| --- | --- |
| The list of pages | `STATIC_PAGES` in `tools/sitemap.ts` and `functions/src/statsLogic.ts`, `pages` in `src/entry-server.tsx`, `routes` in `AppRouter.tsx`, `Nav.tsx`, `PAGE_MODULES` in `tools/prerender.mjs` |
| A page that isn't pre-rendered | A rewrite in `firebase.json`, or it's a 404 |
| A domain | `ALLOWED_HOSTNAMES` in `functions/src/recaptcha.ts`, `SITE_HOSTS` in `functions/src/statsLogic.ts`, `PRODUCTION_HOSTS` in `src/analytics.ts` |
| A new external script, frame or API | The Content-Security-Policy in `firebase.json` |
| Contact form limits | `LIMITS` in `ContactForm.tsx` and `functions/src/contactValidation.ts` |
| How long a sign-in lasts | `MAX_SESSION_HOURS` in `functions/src/statsLogic.ts` and `src/content/dashboard/session.ts` |
| Workflow or step names | `functions/src/deploysLogic.ts` |

`tools/checks/checks.test.mjs` compares most of these.

## Dependencies

- Only versions at least 14 days old, so a hijacked release has time to be
  noticed. `tools/dependabot/check-update.mjs` checks every version an update
  brings in, not only the one it names.
- GitHub Actions are pinned to commits, with the version in a comment.
- `overrides` in `package.json` hold fixes for packages other packages pin.
