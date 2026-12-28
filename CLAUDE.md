# Rules for AI

This file provides guidance to AI Agent when working with code in this repository.

## Commands

- `npm run dev` — start dev server (Cloudflare workerd runtime)
- `npm run build` — production build (SSR via `@astrojs/cloudflare`)
- `npm run preview` — preview production build
- `npm test` — Vitest (`vitest run`); integration suites write to the Supabase project in `.env` with RLS bypassed and run only when `SUPABASE_TEST_PROJECT=1` is set alongside `SUPABASE_SERVICE_ROLE_KEY` — otherwise they skip. Test files run serially (`fileParallelism: false`): the integration suites share the `digest` table and some assert on its global state.
- `npm run collect` — run the weekly source collection worker (plain Node via `tsx`). Targets, in order: `-- --week=YYYY-MM-DD` if given (the `--` separator is required — see the note below), else the newest digest collection can still finish (`collecting`, or `failed` before ranking completed) from this week or last, else a new digest for the current Monday–Sunday. A week waiting at a human gate never blocks the default; an older failed week is retried with `--week` or the dashboard. Exits 2 when it refuses a digest already past collection.
- `npm run rank` — run the ranking worker (plain Node via `tsx`) on a digest `collect` left in `ranking`: clusters the pool, scores each cluster against the geography rubric, and writes the top-15 shortlist. Targets `-- --digest=<uuid>` if given, else the newest digest in `ranking`. Exits 2 when it refuses a digest not in `ranking`.
- `npm run generate` — run the generation worker (plain Node via `tsx`) on a digest the selection gate left in `generating`: fetches each picked story's source page, adapts it into Polish social copy, holds it to the numeric-integrity gate (FR-014: no figure in the copy that is not in the source; headline/lead figures present; one corrective retry), and transitions the digest to `rendering`. A story that still fails — the gate, a refusal, malformed output, an API error or timeout on that story — is left out (listed as "Not included" on the approval page) as long as at least two stories remain; the cost ceiling or missing configuration fail the digest at once, and an outage that hits every story fails it through the two-story minimum. Targets `-- --digest=<uuid>` if given, else the newest digest in `generating`. Exits 2 when it refuses a digest not in `generating`. Re-running regenerates from scratch rather than resuming.
- `npm run visuals` — run the rendering worker (plain Node via `tsx`) on a digest the generation stage left in `rendering`: duplicates the operator's Google Slides template slide once per story, fills the named `{{PLACEHOLDER}}` text boxes from `generated_copy`, exports each page as a PNG into the private `digest-assets` bucket, deletes the duplicated pages, and transitions the digest to `ready_for_approval`. Targets `-- --digest=<uuid>` if given, else the newest digest in `rendering`; an explicit `--digest` also retries a digest that failed after generation. Exits 2 when it refuses a digest not in `rendering` or when Google credentials or deck ids are unset. Re-running re-renders from scratch rather than resuming. Run `npm run visuals:validate` first after any deck edit.
- `npm run visuals:validate` — check the two Google Slides template decks against the template spec (`context/foundation/slides-template-spec.md`) before the rendering stage runs. Single-post: reports missing, duplicated, misspelled or box-sharing placeholders, the wrong slide count, and a non-square page. Carousel: reads each slide's speaker-notes tag (`role=cover` / `role=story section=barcelona|spain|finance_law`) and reports untagged or mistagged slides, not exactly one cover, a section with no story slide, `{{TITLE}}`/`{{DESCRIPTION}}` not sharing one text box, and a page that is not 4:5. Exits 1 when a deck needs fixing, 2 when Google credentials or deck ids are unset. Requires `GOOGLE_SA_EMAIL`, `GOOGLE_SA_PRIVATE_KEY_B64`, and at least one of `SLIDES_DECK_SINGLE_POST` / `SLIDES_DECK_CAROUSEL`.
- `npm run visuals:preview` — fill the carousel deck's cover and every photo slide with built-in sample stories (short, typical, near the fit limit) and save the PNGs to `visuals-preview/` (gitignored). No database or Storage writes; in the deck it duplicates, fills, exports and deletes exactly as `npm run visuals` does. Run it after any deck edit to see every slide with real-length Polish text. Exits 1 if a slide fails, 2 when Google credentials or `SLIDES_DECK_CAROUSEL` are unset or the deck fails the template spec.
- `npm run worker:watch` — the background worker for a test session on the operator's machine: runs only the `advance` job in a loop until stopped (no collection, reminder or publish jobs). Values in the gitignored `.env.client-test` override `.env`, which is how `OPERATOR_EMAIL` and `DASHBOARD_BASE_URL` point at the client and the hosted link for a session; it prints both on start.
- `npm run remind` — run the FR-021 Monday reminder worker (plain Node via `tsx`) once, on demand: emails the operator naming every digest currently stuck at a human gate (`ready_for_selection` or `ready_for_approval`), linking to the shortlist or the approval page respectively. Sends nothing and exits 0 when nothing is outstanding. This is the same logic the scheduled `approval-reminder` job runs on its own Monday 09:00 `Europe/Warsaw` due-check — this entrypoint exists so it can be verified without waiting for a Monday.
- `npm run linkedin:check-token` — run the LinkedIn token-expiry check once (the scheduled `linkedin-token-expiry` job runs it Mondays 09:00 `Europe/Warsaw`): when the token that needs a human to renew it — the refresh token if `LINKEDIN_CLIENT_ID`/`_SECRET`/`LINKEDIN_REFRESH_TOKEN` are set, else the access token — is within 30 days of `LINKEDIN_REFRESH_TOKEN_EXPIRY`/`LINKEDIN_TOKEN_EXPIRY` or past it, emails renewal steps to `LINKEDIN_EXPIRY_NOTIFY_EMAIL` (comma-separated, default `OPERATOR_EMAIL`). Sends nothing and exits 0 otherwise.
- `RANKING_EVAL=1 npm test` — score the held-out labeled set (`src/lib/ranking/eval/examples.ts`) through the real geography rubric and assert every example lands in its correct tier with every ordering pair intact. Opt-in and must pass before shipping any rubric change (`src/lib/ranking/rubric.ts`) — the labeled set is deliberately held out of the rubric prompt, so this measures generalization, not memorization.
- `COLLECTION_LIVE_SMOKE=1 npx vitest run src/lib/collection/adapters/rss.live.test.ts` — fetch every enabled RSS source for real. Opt-in; catches a source changing its feed format or starting to block us, which fixtures cannot.
- `LLM_LIVE_SMOKE=1 SUPABASE_TEST_PROJECT=1 npx vitest run src/lib/llm/invoke.live.test.ts` — make one real (sub-cent) Anthropic call. Opt-in; the only test that spends money. Catches the real `usage`/response shape drifting from what the harness assumes.
- `SLIDES_LIVE_SMOKE=1 npx vitest run src/lib/visuals/slides.live.test.ts` — duplicate, fill, export and delete one page in the real single-post deck (requires `GOOGLE_SA_EMAIL`, `GOOGLE_SA_PRIVATE_KEY_B64`, `SLIDES_DECK_SINGLE_POST`). Opt-in, and it mutates a document the operator owns: it cleans up in a `finally`, leaves the page prefixed so `npm run visuals` sweeps any leftover, and asserts afterwards that the template slide is untouched. Catches a revoked service-account key, an unshared deck, a renamed placeholder, or a page setup that stopped being square — none of which the faked transport can see.
- `EMAIL_LIVE_SMOKE=1 npx vitest run src/lib/email/send.live.test.ts` — send one real email via Gmail SMTP (requires `GMAIL_USER`, `GMAIL_APP_PASSWORD`, `OPERATOR_EMAIL` set). Opt-in. Catches a bad App Password or Gmail rejecting the connection, which the mocked-transport suite cannot.
- `HEARTBEAT_LIVE_SMOKE=1 npx vitest run src/lib/heartbeat/send.live.test.ts` — ping the real healthchecks.io check once (requires `HEARTBEAT_PING_URL` set). Opt-in. Catches a bad/expired ping URL or the provider's ping API drifting from what the fake-fetch suite assumes.
- `npm run lint` — ESLint with type-checked rules
- `npm run lint:fix` — auto-fix lint issues
- `npm run format` — Prettier (includes prettier-plugin-astro + prettier-plugin-tailwindcss)

**Passing flags to a worker: the `--` separator is mandatory.** `npm run visuals --digest=<uuid>` does
NOT work — npm consumes `--digest=…` as its own config option and the script never sees it, so the
worker silently falls back to its newest-digest default and operates on a different week than you
named. Always `npm run <script> -- --digest=<uuid>`. Running the entrypoint directly
(`npx tsx --env-file=.env src/worker/visuals.ts --digest=<uuid>`) needs no separator.

Pre-commit hooks: husky + lint-staged runs `eslint --fix` on `*.{ts,tsx,astro}` and `prettier --write` on `*.{json,css,md}`.

## Two runtimes — do not cross the boundary

This repo builds for **two** runtimes, and an import crossing between them breaks a build.

- **Astro app** → Cloudflare workerd. `src/pages/`, `src/components/`, `src/layouts/`, `src/middleware.ts`.
- **Pipeline worker** → plain Node, launched by `npm run collect`. `src/worker/`, `src/lib/collection/`, `src/lib/llm/`, `src/lib/email/`, `src/lib/scheduler/`, `src/lib/visuals/`, `src/lib/heartbeat/`. Uses Node-oriented dependencies (`rss-parser`, `@anthropic-ai/sdk`, `nodemailer`, `google-auth-library`) and long-running work the edge runtime is wrong for.

Rules, enforced by `no-restricted-imports` in `eslint.config.js` (both directions):

- App code must **not** import `@/lib/collection/*`, `@/lib/llm/*`, `@/lib/email/*`, `@/lib/scheduler/*`, `@/lib/visuals/*`, `@/lib/heartbeat/*`, or `@/worker/*` — it drags Node built-ins into the workerd bundle. If a page needs pipeline results, read them from the database.
- Worker code must **not** import `astro:env/server`, `@/lib/supabase-admin`, or `@/lib/supabase` — `astro:env/server` is an Astro build-time virtual module that does not resolve in Node. Worker config comes from `src/worker/env.ts`; build the privileged client with `createServiceClient()` from `@/lib/supabase-service`.
- Shared code (`src/lib/digest/`, `src/lib/supabase-service.ts`) takes its Supabase client as a **parameter** rather than constructing one, which is what lets both runtimes use it.

## LLM calls go through the harness (F-03)

Never call `@anthropic-ai/sdk` directly from a pipeline stage. Every model call goes through `invoke()` in `src/lib/llm/invoke.ts`, which enforces the per-digest spend ceiling, accounts the true cost, and reports outcomes in the `LlmResult` idiom.

- **Build the client** with `createLlmClient(env.ANTHROPIC_API_KEY)` (`src/lib/llm/client.ts`). It returns `null` for an empty key; pass that `null` straight to `invoke`, which returns `not_configured`.
- **Call it**: `invoke(llm, db, digestId, request, { ceilingUsd })`. `request` is `{ messages, maxTokens, model?, system?, cacheSystem?, schema? }`. Default model is Sonnet 5 (`DEFAULT_MODEL`). Pass a zod `schema` to get structured output parsed to `T` (via an overload) with one automatic corrective reprompt; omit it for plain text.
- **Branch on the result**: `{ ok: true, data }` or `{ ok: false, reason }` where `reason` ∈ `ceiling_reached | malformed_output | refusal | truncated | context_exceeded | api_error | not_configured`. The harness never throws for these — an unattended run must not die on an uncaught error.
- **The harness does NOT transition the digest.** On `ceiling_reached` (or any failure) the _caller_ decides — typically transition to `failed` with `last_error`, as `collect.ts` does for an empty pool.
- **Cost** accumulates atomically in `digest.cost_usd` via the `increment_digest_cost` RPC. The ceiling is `LLM_COST_CEILING_USD` (env, default 5). Prices live in `src/lib/llm/pricing.ts` as **sticker** rates with a `verified` date — update the date when you check them.
- **Caching**: pass `cacheSystem: true` for a large stable system prefix; check `data.cacheReadTokens` to confirm it engaged (below ~2048 tokens it silently won't cache).

## Outbound email goes through the harness (F-04)

Never call `nodemailer` directly from a pipeline stage. Every notification goes through `sendEmail()` in `src/lib/email/send.ts`, which never throws and reports outcomes in the `EmailResult` idiom.

- **Build the client** with `createEmailClient({ user: env.GMAIL_USER, appPassword: env.GMAIL_APP_PASSWORD })` (`src/lib/email/client.ts`). It returns `null` when config is missing; pass that `null` straight to `sendEmail`, which returns `not_configured`.
- **Call it**: `sendEmail(transport, to, { subject, content })`, where `content` is `{ heading, bodyHtml, bodyText?, cta? }` (`src/lib/email/layout.ts`). Use `renderArticleCards(articles)` to embed a list of item cards (title, optional link, description, meta, and a color-coded `score` tier) into `content.bodyHtml`.
- **Branch on the result**: `{ ok: true }` or `{ ok: false, reason }` where `reason` ∈ `not_configured | invalid_recipient | send_failed`. No retry — one attempt, fail fast.
- **No pipeline stage calls this yet.** F-04 built the capability only; S-04 (digest-ready email) and S-07 (approval-ready email, Monday reminder) are the first real callers.
- **Config**: `GMAIL_USER`, `GMAIL_APP_PASSWORD` (a Gmail **App Password**, not the account password), and `OPERATOR_EMAIL` in `.env` — all optional, so the worker runs fine unconfigured until a caller exists.

## Real posting is opt-in

Unless `PUBLISHING_ENABLED` is exactly `true`, both `buildPublishers` return test publishers (`src/lib/publishing/test-publisher.ts`) and never build a real client, whatever credentials are set. Test mode records a `test-` post id, so the week becomes `published` with nothing posted: delete those weeks before going live. It also shows a banner on every dashboard page and offers "Start a new run" (`/api/digest/start`), which creates the current week's digest for the `advance` job to pick up. **Going live requires setting `PUBLISHING_ENABLED=true` on both the Worker and the Pi.**

## Website articles (WordPress)

Each picked story also becomes two posts on the client's WordPress site, one Polish and one English. Shared, runtime-neutral code is in `src/lib/website/`; off unless all three `WORDPRESS_*` values are set (on the Pi **and** the Worker).

- **Generation** writes both articles from the Spanish source (`src/lib/generation/website-article.ts`), under the same figure gate; English text passes through `toGateNotation()` first. A failure leaves that article out and never fails the week.
- **Photos** (`src/lib/visuals/website-photos.ts`): the rendering stage offers each story six carousel-deck background photos; the default is the one on its slide. Source articles' own photos are not used (copyright).
- **Publishing** (`runWebsitePublish`) runs before the social posts and never blocks them. State is per article in `website_article`, separate from `publication`. A retry finds an existing post by its stored `slug`, so never change a slug after generation. "Publish now" calls `/api/website/publish` and then `/api/publish/trigger` as separate requests, because of the Worker's subrequest limit.
- **The site's server caches GET answers by address, including signed-in ones, and serves them to anyone.** Every lookup must go through `buildWordpressClient()`, which makes each address unique. Never request `/users/me` or other private data by a guessable address.
- **Polylang (free)**: `?lang=` sets a post's language; linking a post to its translation has no API.
- `PUBLISHING_ENABLED` covers the website too: without it, posts are simulated.

## Scheduling goes through the scheduler backbone (F-05)

`npm run scheduled-run` (`src/worker/scheduled-run.ts`) is what the automatic Sunday collection (and, later, S-08's Tuesday publish) plug into. Invoke it at any frequency — manually, via cron, or via the systemd timer in `deploy/systemd/` — its own timing precision doesn't matter, because the in-repo due-check decides whether any work actually happens.

- **Named jobs** live in `SCHEDULED_JOBS` (`src/lib/scheduler/registry.ts`), each with a `JobSchedule`: a `WeeklySchedule` (`dayOfWeek`/`hour`/`minute` in `Europe/Warsaw`) or `{ every: "run" }`. Today: `collection` (Sunday 17:00), `approval-reminder` (S-07/FR-021, Monday 09:00 — a full day before the Tuesday publish), `linkedin-token-expiry` (Monday 09:00), `publish` (Tuesday 17:00), and `advance` (every tick).
- **Due-check**: `isJobDue(schedule, lastFiredAt, now)` in `src/lib/scheduler/schedule.ts` computes DST-correctly whether a job is due, using the same `Intl.DateTimeFormat`-based zoned-math technique as `src/lib/collection/window.ts` — no date library. It compares only against the single most recent scheduled instant, so any length of outage collapses to exactly one catch-up fire, never a backlog of missed weeks.
- **Job state** persists in the `scheduled_job` table via `src/lib/scheduler/store.ts`: `getJobState`, `tryAcquireJob` (atomic claim, backed by the `claim_scheduled_job` RPC — `SETOF`, not a nullable single row, so "no row claimed" is distinguishable from a real row), and `releaseJob` (scoped to the claim's own `started_at`, so a stale-reclaimed slow run can't clobber a fresher invocation's state on late completion). A `running` claim older than `DEFAULT_STALE_AFTER_MS` (3 hours) is treated as a crashed process and safely reclaimed.
- **Branch on the result**: these follow the same `{ ok: true, data }` / `{ ok: false, reason, message }` idiom as `RunStateResult`/`LlmResult`/`EmailResult` — `SchedulerResult`/`SchedulerError` in `src/types.ts`, reason ∈ `job_already_running | database_error`.
- **The "collection" job's action** chains `collect.ts`'s `main()` and, only on success, `rank.ts`'s `main()` — both are plain functions that never call `process.exit` themselves, so they compose directly in-process.
- **The "advance" job's action** (`src/worker/advance.ts`) runs on every tick: any week in `generating`/`rendering` (any age), or `collecting`/`ranking` touched in the last 6 hours, is carried through the next stages by calling the same `main(argv)`s the npm commands run (`--digest=`/`--week=` targeted). A stage that throws or leaves the week where it was moves it to `failed` with the reason — one attempt per operator action, never a retry loop. Older `collecting`/`ranking` weeks are dead runs it leaves alone.
- **The "approval-reminder" job's action** wraps `remind.ts`'s `main()` the same way — a genuine send failure fails the job (recorded on `scheduled_job.last_error`), but a missing Gmail credential does not, matching the F-04 email harness's `not_configured` convention everywhere else it's used.
- **No scheduler-level retry.** A failed run is recovered by the next scheduled fire (or FR-018's existing manual `npm run collect`), not by retry logic in the scheduler itself.
- **OS wiring**: `deploy/systemd/` has the `.timer`/`.service` unit files (`OnCalendar=*:0/5`, `Persistent=true` as an outage backstop) and a deployment runbook — reviewed, but pending verification against the real Raspberry Pi.

## Architecture

**Astro 6 SSR app** with React 19 islands, Tailwind 4, Supabase auth, and shadcn/ui components. Deployed to Cloudflare Workers.

### Rendering mode

Full server-side rendering (`output: "server"` in astro.config.mjs). All pages are server-rendered by default. API routes must export `const prerender = false`.

### Auth flow

- `src/lib/supabase.ts` — creates a Supabase SSR client using `@supabase/ssr` with cookie-based sessions. Uses `astro:env/server` for `SUPABASE_URL` and `SUPABASE_KEY` (server-only secrets declared in astro.config.mjs `env.schema`).
- `src/middleware.ts` — runs on every request, resolves the current user, attaches to `context.locals.user`. Redirects unauthenticated users away from routes listed in `PROTECTED_ROUTES`.
- API endpoints: `src/pages/api/auth/{signin,signup,signout}.ts`
- Auth pages: `src/pages/auth/{signin,signup,confirm-email}.astro`
- Protected page example: `src/pages/dashboard.astro`

### Key conventions

- **Path alias**: `@/*` maps to `./src/*` (tsconfig paths).
- **Astro components** for static content/layout; **React components** only when interactivity is needed.
- **Tailwind class merging**: use the `cn()` helper from `@/lib/utils` (clsx + tailwind-merge) for conditional/merged class names. Do not concatenate class strings manually.
- **shadcn/ui**: components live in `src/components/ui/`, "new-york" style variant. Install new ones with `npx shadcn@latest add [name]`.
- **API routes**: use uppercase `GET`, `POST` exports; validate input with zod. Dashboard API routes (`/api/digests`, `/api/digest/action`, `/api/digest/copy`, `/api/selection/confirm`, …) are outside the middleware's `PROTECTED_ROUTES` — its redirect would break a `fetch()` caller — so each checks `context.locals.operatorAuthenticated` itself before reading the body and answers `401` JSON. Keep their rules in a client-safe `src/lib/**/…rules.ts` (or `week-actions.ts`/`copy-rules.ts`) so islands check the same thing the route enforces.
- **Supabase migrations**: `supabase/migrations/` using naming format `YYYYMMDDHHmmss_short_description.sql`. Always enable RLS on new tables with granular per-operation, per-role policies.
- **React**: no Next.js directives ("use client" etc.). Extract hooks to `src/components/hooks/`.
- **Services/helpers** go in `src/lib/` (or `src/lib/services/` for extracted business logic).
- **Shared types** (entities, DTOs) go in `src/types.ts`.

### Environment

- Node.js v22.14.0 (see `.nvmrc`)
- Env vars: `SUPABASE_URL`, `SUPABASE_KEY`, `SUPABASE_SERVICE_ROLE_KEY` (copy `.env.example` to `.env` for Node, or `.dev.vars` for Cloudflare local dev)
- `SUPABASE_SERVICE_ROLE_KEY` comes from the dashboard (Settings → API → `service_role`). It bypasses RLS, so it is server-only — without it `createServiceClient()` returns `null` and every run-state call fails with `not_configured`.
- Local Supabase: `npx supabase start` (requires Docker)
- Cloudflare local dev: secrets go in `.dev.vars` (gitignored)
- Deploy: `npx wrangler deploy` (requires Cloudflare account + `wrangler` auth)

## CI

GitHub Actions workflow (`.github/workflows/ci.yml`) runs lint + build on every push and PR to main. Requires `SUPABASE_URL` and `SUPABASE_KEY` repository secrets for the build step.
