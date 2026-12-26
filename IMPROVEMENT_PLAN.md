# Institute management application improvement plan

Phase 0 was run against `c642f16`. Phase 1 is on local branch `phase-1` at
`85034e0`. Phase 2 is on `phase-2` at `ba7300a`. Phase 3 is implemented on
`phase-3` with provider sandbox acceptance pending. Phase 4 is implemented on
`phase-4`. Phase 5 is implemented on `phase-5`. Phase 6 is implemented on `phase-6`.
Keep each change independently reviewable. Include regression tests with each fix.
Use synthetic institutions and a disposable PostgreSQL database for integration tests.

## Phase 0 — Establish a reproducible baseline

- [x] Preserve the 169 local deletions and use a separate clean checkout of the reviewed
  commit (the local main branch tip). Reconfirm the intended branch before merging changes.
- [x] Install with the frozen lockfile, generate Prisma Client and run lint, typecheck
  and build. Record existing failures separately from new failures.

### Baseline results

Windows, Node 26.15.1, pnpm 9.12.3 via npm exec, CI mode. The independent clone
started clean at `c642f16f58dbc13b611e06750c775876a6ceaa10`. No local environment
files were copied. No migrations, seeding or runtime tests were performed.

Run each command separately in this order in a fresh checkout of that commit.
If pnpm is unavailable, replace `pnpm` with `npm exec --yes --package=pnpm@9.12.3 -- pnpm`.

| Command | Observed result |
| --- | --- |
| `pnpm install --frozen-lockfile` | Passed. All six workspace projects installed without a lockfile change. |
| `pnpm db:generate` | Passed. Prisma Client 5.22.0 generated. |
| `pnpm lint` | Failed (exit 2). The root ESLint config imports the missing package `typescript-eslint`. |
| `pnpm typecheck` | Failed (exit 2). API could not resolve `@repo/db` and `@repo/shared` before their declarations were built. |
| `pnpm build` | Passed all five tasks. Both Next.js builds still logged the ESLint error. The public app also logged dynamic rendering diagnostics for routes using headers. |
| `pnpm run typecheck --force --continue` | Passed all five tasks after build, bypassing the Turbo cache. |

Only the two tracked frontend `tsconfig.tsbuildinfo` files changed in the clone.
Phase 1 addresses the ESLint dependency and clean typecheck failures on its branch.

## Phase 1 — Make tests runnable

- [x] Wire the four existing Node test files into API and root `pnpm test` scripts
  through Turbo. Configure TypeScript execution and add a CI job.
- [x] Add a minimal Fastify integration fixture with two tenants, one user per tenant
  and a platform administrator. Keep test credentials separate from local settings.

**Verified locally** in a fresh Windows clone with Node 26.15.1 and PostgreSQL 16.
Frozen install, Prisma generation, typecheck before build, tests (17 passed, no skips),
lint and production build passed. Lint warnings and public dynamic rendering diagnostics
remain. The workflow targets Ubuntu and Node 22. Its first hosted run is pending.
Use the Phase 1 branch as the base for Phase 2. The original checkout remains on main.

## Phase 2 — Enforce tenant identity on protected routes

- [x] After JWT validation, derive tenant scope from the authenticated account.
  Reject conflicting slugs, missing account scope and suspended tenants.
  Preserve slug-free admin requests when the JWT supplies a valid active tenant.
- [x] Define explicit platform-route exceptions. Keep public tenant lookup separate.
  Make the trusted tenant ID take precedence in `withTenant`.

**Verified locally** with PostgreSQL 16. All 23 tests passed, including same-tenant
student access, blocked foreign reads and writes, conflicting headers and hosts,
role checks, public lookup and suspension. Typecheck, lint and build passed.
Use `phase-2` as the base for Phase 3. The service-level audit remains in Phase 6.

## Phase 3 — Verify payment callbacks

- [x] Tie payment initiation to a stored transaction, tenant, invoice, amount and currency.
  Verify the provider response server-side before applying a payment.
- [x] Make duplicate processing safe under concurrency. Return a minimal acknowledgement.
  Uniqueness applies only to the new checkout table. Existing payments remain unchanged.
- [ ] Confirm a real sandbox payment and reconcile earlier links before deployment.
  Follow [payment rollout](PAYMENTS.md).

**Local verification** passed all 28 tests with PostgreSQL 16 and mocked gateway
responses. The additive SQL reproduced the target Prisma schema in the test database.

**Done when** sandbox confirmation credits the correct invoice once, including concurrent
retries. Unverified, mismatched and timed-out confirmations leave balances unchanged.
Reconcile unresolved transactions before retrying them.

## Phase 4 — Make login tenant-aware

- [x] Coordinate the admin login client and API so institution logins resolve a tenant
  before credential lookup. Reserve unscoped login for platform administrators.
- [x] Remove the first-match fallback and reject suspended institutions consistently.

**Verified locally** with 35 passing tests on PostgreSQL 16. Two institutions and a
platform administrator shared one email. Tests covered correct account selection,
wrong passwords, conflicting selectors, duplicate platform identities, suspension
and refresh after reassignment. Deploy the admin and API changes together. Existing
institution clients must supply a tenant slug. No schema change is required for Phase 4.

## Phase 5 — Fix logout and refresh rotation

- [x] Scope the refresh cookie to cover refresh and logout. Clear the old path during
  rollout and document whether existing sessions must sign in again.
- [x] Revoke the old session and create its replacement atomically. Exercise concurrent
  refreshes and the admin client's retry behavior.

**Verified locally** with 41 API tests and one admin client test. The suite covers
cookie paths, concurrent rotation, rollback after a failed insert, logout racing a
refresh, replay rejection, other-device access and client retries. Typecheck, lint
and production build passed. The migration matched Prisma on disposable PostgreSQL 16.

### Phase 5 rollout

1. Back up the Phase 4 database. Apply `packages/db/prisma/phase5-sessions.sql` once
   through the direct PostgreSQL connection before deploying the API. This standalone
   script adds a nullable family ID and index. Skip it on fresh databases created
   from the Phase 5 schema. Regenerate Prisma Client and build both apps.
2. Drain old API instances before switching traffic. Legacy sessions have no family
   ID and cannot refresh. Users sign in again when their current access token expires.
   Login, successful rotation and logout clear the old refresh-only cookie path.
   Logout removes browser credentials and revokes refresh access. A previously issued
   bearer token remains valid until expiry (15 minutes by default).
3. Verify login, refresh, logout and independent device sessions in staging. On rollback
   pause authentication and revoke outstanding refresh sessions before routing to an
   older API that does not check family IDs. Keep the additive column and index.
   Require a fresh sign-in and retest cookie paths before reopening traffic.

## Phase 6 — Extend isolation coverage one module at a time

- [x] Start with students and admissions, then fees, payroll, reports and remaining
  modules. Open a separate change for each module. Review reads, writes, linked
  records, aggregates and exports against the authorized tenant.
- [x] Add positive and negative integration cases for each module. Include public
  results and tenant-specific caching where applicable.

**Verified locally** with 57 API tests, one admin test and one post-build portal cache
test. See [the module audit](TENANT_ISOLATION.md) for the cases covered, deployment
checks and limitations. No Phase 6 schema migration is required. Production data has
not been checked. Hosted CI and Phase 3 provider acceptance remain outstanding.

## Delivery order and release checks

Start with phases 0 and 1. Phases 2 and 3 can proceed independently after the test
baseline. Prioritize phase 3 immediately if live payments are enabled. Phase 4 uses
the tenant rules from phase 2. Follow with phases 5 and 6.

Before each release, run the affected tests, lint, typecheck and build. Compare with
the baseline, verify the changed flow in staging and record rollback steps for any
schema or session change. Update `AGENTS.md` when conventions or commands change.
