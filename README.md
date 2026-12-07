# HomeFlow

A mobile-first web app (PWA) that helps families share household tasks fairly. It credits both physical chores and
the invisible meta work behind them (planning, remembering, organising), and motivates through shared goals and
rewards instead of control. The app is available in English, Finnish and Swedish.

## Tech stack

| Area         | Technology                                                                  |
| ------------ | --------------------------------------------------------------------------- |
| App          | Vite · React 19 · TypeScript (strict) · React Router · dnd-kit              |
| Data & state | TanStack Query · Zod (validation of external data)                          |
| Styling      | Tailwind CSS v4 · Figtree (Fontsource)                                      |
| PWA          | vite-plugin-pwa · custom service worker (offline, push)                     |
| Backend      | Supabase (Postgres with Row Level Security, Auth, Edge Functions, Realtime) |
| Testing      | Vitest · Testing Library · Playwright + axe                                 |
| Quality      | ESLint · Prettier · knip                                                    |
| Monitoring   | Sentry (errors from the app and Edge Functions, alerts by email and app)    |
| CI & hosting | GitHub Actions · Vercel                                                     |

## Getting started

Requires Node 22 (≥ 22.22.2), 24 (≥ 24.15) or 26+ (see `.nvmrc`).

```sh
npm install
cp .env.example .env.local   # fill in the Supabase URL and anon key
npm run dev
```

## Commands

| Command                       | What it does                                                            |
| ----------------------------- | ----------------------------------------------------------------------- |
| `npm run dev`                 | Start the dev server                                                    |
| `npm run build`               | Type-check and build for production                                     |
| `npm run preview`             | Serve the production build locally                                      |
| `npm run verify`              | Format check, lint, typecheck, dead-code check, tests + coverage, build |
| `npm run lint`                | Lint (`lint:fix` to auto-fix)                                           |
| `npm run format`              | Format with Prettier (`format:check` to only check)                     |
| `npx prettier --write <path>` | Format one file or folder                                               |
| `npm run typecheck`           | TypeScript type check                                                   |
| `npm run knip`                | Find unused files, exports and dependencies                             |
| `npm test`                    | Unit/component tests (`test:watch` for watch mode, `test:coverage`)     |
| `npm run test:hooks`          | Tests for the Claude Code hooks in `.claude/hooks`                      |
| `npm run e2e`                 | Playwright e2e on mobile + desktop (first run `npm run e2e:install`)    |
| `npm run db:start`            | Start local Supabase (requires Docker; `db:stop` to stop)               |
| `npm run db:reset`            | Reset the local database and apply all migrations                       |
| `npm run db:migration`        | Create a new SQL migration                                              |
| `npm run db:test`             | Run database (RLS) tests in `supabase/tests` against local Supabase     |
| `npm run functions:check`     | Type-check the Supabase Edge Functions with Deno                        |

The database tests need [Docker](https://docs.docker.com/get-started/get-docker/) running. For just the database,
like CI does:

```sh
npx supabase db start   # database with all migrations applied
npm run db:test
npm run db:stop
```

## Architecture

```
src/app/            shell, routing, providers
src/features/<x>/   feature code: components, hooks, api.ts, tests
src/components/ui/  shared presentational components
src/lib/            infrastructure (env, Supabase client, auth, i18n, error reporting, push message format)
src/locales/<lang>/ the app's texts, one folder per language (English is the source)
src/sw.ts           service worker: offline cache and push notifications
e2e/                Playwright specs
supabase/           config, SQL migrations, database tests, Edge Functions
```

- **Data flow:** components → hooks (TanStack Query) → feature `api.ts` → Supabase client. Components never call
  Supabase directly, and external data is validated with Zod.
- **Security:** every table has Row Level Security; family data is scoped to the user's household.
- **Edge Functions** (Deno): `add-child` and `child-sign-in` for children without email, `notify-household`,
  `notify-request`, `notify-praise` and `send-reminders` for push notifications.
- **Texts** live in `src/locales/`, never inline in components.
- **Errors:** a crashed screen shows a reload page; crashes, unhandled errors and Edge Function failures are
  reported to Sentry when a DSN is set.

Conventions for contributors and AI agents are in [AGENTS.md](AGENTS.md).

## Services and deployment

- **Supabase** hosts the database, authentication (email + password) and Edge Functions.
- **Sentry** collects errors and sends alerts; the build uploads source maps to it, then deletes them.
- **Vercel** builds the app (settings and SPA routing in `vercel.json`) and deploys `main` to production and every
  PR to a preview URL.
- **GitHub Actions** runs lint, types, dead-code check, unit, database and e2e tests, dependency audit and CodeQL on
  every PR. `main` is protected and only accepts changes through a PR with green CI. Database migrations and Edge
  Functions reach production only through the manual **Deploy database** workflow
  (`.github/workflows/deploy-database.yml`): Actions → Deploy database → Run workflow on `main`.

### Environment variables

| Variable                       | Where                | Purpose                                               |
| ------------------------------ | -------------------- | ----------------------------------------------------- |
| `VITE_SUPABASE_URL`            | `.env.local`, Vercel | Supabase project URL                                  |
| `VITE_SUPABASE_ANON_KEY`       | `.env.local`, Vercel | Supabase anon key (public; access is enforced by RLS) |
| `VITE_VAPID_PUBLIC_KEY`        | `.env.local`, Vercel | Optional; enables push notifications                  |
| `VITE_SENTRY_DSN`              | Vercel               | Optional; reports app errors to Sentry                |
| `SENTRY_AUTH_TOKEN`            | Vercel               | Optional; uploads source maps to Sentry               |
| `SENTRY_ORG`, `SENTRY_PROJECT` | Vercel               | Where the source maps go                              |
| `SENTRY_DSN`                   | Supabase secrets     | Optional; reports Edge Function errors to Sentry      |

### One-time setup

1. **Supabase:** create a project in an EU region.
   - **Auth → Sign In / Providers → Email:** keep it enabled, turn off _Confirm email_ and set the minimum password
     length to 8. **Auth → URL Configuration:** set the Site URL to the production URL.
   - Accept Supabase's DPA (Organization → Legal documents).
2. **GitHub → Settings → Environments:** create `production` and set _Deployment branches_ to `main` only (this
   keeps other branches away from the secrets; adding yourself as required reviewer is optional). Add the secrets
   `SUPABASE_DB_URL` (Supabase → Connect → Session pooler, with the database password filled in and percent-encoded)
   and `SUPABASE_ACCESS_TOKEN` (Supabase → Account → Access Tokens, with only _Edge Functions_ read-write), and the
   variable `SUPABASE_PROJECT_REF`. Then run the **Deploy database** workflow to apply the migrations and deploy the Edge
   Functions.
3. **Vercel:** import the GitHub repo and set the environment variables above for Production and Preview.
4. **GitHub → Settings → Branches:** protect `main`, require a PR and the CI status checks, block force pushes.
5. **Push notifications** (optional):
   1. Generate VAPID keys: `npx web-push@3.6.7 generate-vapid-keys`. Set `VITE_VAPID_PUBLIC_KEY` in Vercel.
   2. **Supabase → Edge Functions → Secrets:** add `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
      (`mailto:` + your email) and `NOTIFY_WEBHOOK_SECRET` (e.g. `openssl rand -hex 32`).
   3. Run the **Deploy database** workflow if the functions aren't deployed yet.
   4. **Supabase → Database Webhooks:** on insert and update of `tasks`, call the `notify-household` function (POST) with
      header `x-webhook-secret` set to the secret; on insert and update of `task_requests`, call `notify-request`
      the same way; on insert of `task_likes` and of `task_comments`, call `notify-praise` the same way.
   5. **Supabase → Integrations → Cron:** every minute (`* * * * *`), call the `send-reminders` function (POST)
      with the same `x-webhook-secret` header.
   6. In the app, turn on notifications on each device (on iPhone, add HomeFlow to the Home Screen first), then
      choose which ones to get.
6. **Error monitoring** (optional):
   1. **Sentry account:** sign up at [sentry.io](https://sentry.io) and choose **EU data storage** (it can't be
      changed later). In **Settings → Security & Privacy**, turn on _Prevent Storing of IP Addresses_ and
      _Data Scrubber_.
   2. **Sentry project:** create one with platform **React** and only the product **Error monitoring** (leave
      Logging, Session replay, Tracing and Metrics off; the app sends none of them). For alerts keep
      **High priority issues** (new, regressed and escalating issues) with **Email**. Skip the SDK setup
      instructions; the code already does it.
   3. **DSN:** copy it from the setup page (`dsn:` in `Sentry.init`) or **Settings → Projects → HomeFlow →
      Client Keys (DSN)**. It looks like `https://…@o123.ingest.de.sentry.io/456`; `.de.` means EU storage. It is
      public by design.
   4. **Auth token** (for readable stack traces): **Settings → Organization Tokens → Create New Token**, named
      e.g. `Vercel source maps (HomeFlow)`; its `org:ci` scope only uploads source maps. Copy it at once, Sentry
      shows it only once.
   5. **Vercel → project → Settings → Environment Variables**, each for **Production** and **Preview** (not
      Development, so local runs send nothing):
      - `VITE_SENTRY_DSN`: the DSN
      - `SENTRY_AUTH_TOKEN`: the auth token, marked **Sensitive**
      - `SENTRY_ORG`: the organization slug, the part after `sentry.io/organizations/` in Sentry's URL
      - `SENTRY_PROJECT`: the project slug, shown in **Settings → Projects**

      Then redeploy (**Deployments → ⋯ → Redeploy**); variables apply only to new builds.

   6. **Supabase → Edge Functions → Secrets:** add `SENTRY_DSN` with the same DSN. Then run the **Deploy database**
      workflow to redeploy the functions.
   7. **Notifications:** alerts arrive by email; install the Sentry mobile app and sign in for push notifications.
