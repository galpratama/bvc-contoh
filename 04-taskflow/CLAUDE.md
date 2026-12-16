# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

## Working rules

- Always reply to the user in Indonesian.
- Run `npm test` before saying a task is done, and report the result. If it fails, or can't run (for example the RLS tests have no `SUPABASE_SECRET_KEY`), say so instead of claiming the task is finished.
- Never commit `.env` files (`.env`, `.env.local`, `.env.*.local`) or `.secrets.test.local`. Only `.env.example` belongs in git.

TaskFlow is a multi-user daily task manager: Next.js 16.5 (App Router) + TypeScript + Tailwind 4, Supabase (Postgres + Auth) via `@supabase/ssr`, deployed to Cloudflare Workers with OpenNext. Requirements live in `SPEC.md`; the original design rationale is in `PLAN.md` (parts are outdated, e.g. auth ended up as route handlers, not Server Actions, and `middleware.ts` became `src/proxy.ts`). Docs, comments, UI text and error messages are in Indonesian; keep new ones in Indonesian.

## Commands

Node 24+ (`.nvmrc`).

```bash
npm run dev                      # Next.js dev server
npm run lint                     # ESLint
npm test                         # all Vitest tests (unit + RLS)
npx vitest run tests/unit/validation.test.ts   # single file
npx vitest run -t "judul"        # tests matching a name
npm run build:worker             # OpenNext build + secret scan of .open-next/
npm run preview                  # build:worker, then run in local Workers runtime (localhost:8787)
npm run deploy                   # build:worker, then deploy (add `-- --keep-vars` if vars were set in the dashboard)
```

`tests/rls/` creates and deletes real users in the Supabase project pointed to by `.env.local`, so it needs `SUPABASE_SECRET_KEY` and must never target production. Unit tests in `tests/unit/` need no database.

## Hard rules (from SPEC.md)

- **All task data access goes through `/api/tasks` route handlers** using the user's cookie session. Client components never query Supabase directly; they call `src/lib/api/tasks-client.ts`.
- **No secret/service-role key in the app.** Only the publishable key. `tests/unit/no-secret-in-app.test.ts` fails if `SUPABASE_SECRET_KEY`, `service_role`, or `sb_secret_` appears anywhere in `src/` or `next.config.ts`.
- **Never put `SUPABASE_SECRET_KEY` in any `.env*` file.** OpenNext inlines every `.env*` file (including `.env.test.local`) into the Worker bundle. The test secret goes in `.secrets.test.local`, which only `vitest.config.ts` loads. `scripts/check-worker-bundle.mjs` aborts preview/deploy if a secret shows up in `.open-next/`.
- Empty title → 400, no session → 401.
- RLS must stay on for `tasks`. Schema changes go in new numbered migrations (`supabase/migrations/002_...sql`), applied manually in the Supabase SQL Editor. `src/types/database.ts` is hand-written to mirror the migrations; update it alongside any schema change.
- No public signup; accounts are created manually in the Supabase dashboard.

## Architecture

**Auth/session flow.** `src/proxy.ts` (Next 16's replacement for middleware) calls `updateSession` in `src/lib/supabase/proxy.ts`, which refreshes the Supabase session cookie on every request, redirects guests away from `/tasks` and logged-in users away from `/login`, and deliberately does not redirect `/api/*` (handlers return 401 themselves). Don't put code between `createServerClient` and `getClaims()` there. Login/logout are form-POST route handlers (`src/app/auth/login`, `src/app/auth/logout`) that respond with 303 redirects. Server-side identity always comes from `supabase.auth.getClaims()` (JWT-verified), never `getSession()`.

**API layer.** Each handler in `src/app/api/tasks/**` starts with `requireUser()` (`src/lib/api/auth.ts`), which returns either `{ supabase, userId }` or a ready 401 response. Queries rely on RLS for per-user scoping; there are no manual `user_id` filters, and `user_id` is never accepted from the body (DB default `auth.uid()`). Use the helpers in `src/lib/api/responses.ts` (`json`, `readJson`, `validationError`, `dbError`, ...): they set `Cache-Control: no-store` and map Postgres constraint violations to 400. Input is validated with Zod schemas in `src/lib/validation/task.ts`, shared by the client form and the handlers (Zod 4 API: `z.iso.date`, `z.flattenError`, `{ error: ... }`).

**Search.** Title search uses ILIKE through PostgREST via `containsPattern()` in `src/lib/utils/escape-like.ts`. PostgREST turns `*` into `%`, so `*` is mapped to the `_` wildcard and results must be re-filtered with `matchesSearch()` when the query contains `*` (see `GET /api/tasks`).

**Frontend.** `src/app/tasks/page.tsx` re-checks the session server-side, then renders the client `TaskBoard`, which owns state, fetches from `/api/tasks`, and applies optimistic updates followed by a refetch. Feedback goes through `ToastProvider`.

**Database.** `tasks` table with a `task_priority` enum, a free-text `category` (the filter list comes from `/api/tasks/categories`), and a trigger that maintains `updated_at`/`completed_at`. CHECK constraints mirror the Zod limits (title 1–200, description ≤ 5000, category 1–50).

## Cloudflare/OpenNext constraints

- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` are inlined at **build** time. Setting them only as Worker runtime vars is not enough.
- Do not enable `cacheComponents`/partial prefetching in `next.config.ts`: OpenNext doesn't fully support them, and dynamic content stops server-rendering on Workers.
- The proxy runs as Node.js middleware, which OpenNext marks experimental on Cloudflare. Re-test login, redirect, CRUD and logout with `npm run preview` after upgrading `@opennextjs/cloudflare`.
- There are no R2/KV bindings; static assets are served from Workers static assets (`open-next.config.ts`).
