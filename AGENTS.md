# Repository guide

These conventions describe the `phase-6` branch. Check `git status --short` before editing.
If source directories are missing, inspect the committed version with
`git show HEAD:path/to/file` and preserve local deletions.

## Workspace and commands

- Use Node.js 20+ and pnpm 9 (pinned to 9.12.3). Run commands from the repository root.
- In a complete checkout, run `pnpm install --frozen-lockfile` and `pnpm db:generate`.
  Compare local configuration with the applicable `.env.example` files. Keep secrets local.
- Use `pnpm dev` for the workspace or `pnpm --filter @repo/api dev` for the API.
  Turbo builds dependencies first with `pnpm build`. Run `pnpm lint` and `pnpm typecheck`
  separately. Check each package's scripts for narrower runs.
- `pnpm db:migrate` runs Prisma migrate dev. `pnpm db:seed` writes seed data.
  Verify the database target before either command. The schema uses pooled PostgreSQL
  via `DATABASE_URL` at runtime and `DIRECT_URL` for migrations.

## Where changes belong

- `apps/admin` and `apps/public` use Next.js App Router. Keep routes under `src/app`,
  reusable UI in `src/components/ui`, and API helpers in `src/lib/api.ts`.
  Admin uses Axios and TanStack Query. Public server fetches forward the tenant slug.
  Preserve tenant-specific cache keys and keep English and Bengali messages aligned.
- `apps/api` runs NestJS on Fastify under `/api/v1`. Follow the feature module,
  controller and service layout. Register modules in `src/app.module.ts`. Keep HTTP
  handling and route metadata in controllers and business logic and Prisma calls in services.
- `packages/shared` exposes types and Zod schemas through `@repo/shared`. Reuse these
  contracts and validate external input at the boundary. Update the package exports as needed.
- `packages/db/prisma/schema.prisma` defines the database. Use the injected PrismaService
  in the API. Edit TypeScript sources rather than generated JS, declarations or build output.
- Follow Prettier settings (two spaces, single quotes, semicolons, trailing commas,
  100 columns, LF, Tailwind sorting). Limit formatting to touched files.

## Authentication and tenant boundaries

- Login uses Zod and bcryptjs. Admin reads the access cookie and sends a bearer JWT.
  Access tokens default to 15 minutes. Refresh uses an HttpOnly cookie and rotates
  a seven-day opaque token backed by a Session row.
- Scope the HttpOnly refresh cookie to `/api/v1/auth`. Only the API should set or
  clear it. The admin middleware cannot read this cookie on dashboard requests.
  Browser requests share one pending refresh per tab and retry at most once.
- Each sign-in creates a session family. Keep its root row until every replacement
  expires. Rotation and logout lock that row in a PostgreSQL transaction. Revoke
  the old token and insert its replacement atomically. Logout revokes the family,
  leaving other sign-ins intact. Existing bearer tokens expire on their normal schedule.
- Institution login sends `tenantSlug` with email and password to `POST /api/v1/auth/login`.
  The API also accepts `x-tenant-slug` or the API host subdomain. Selectors must agree.
  Unscoped requests only match a single platform administrator with no tenant.
  Never resolve an account by email alone. Refresh must preserve the original tenant.
- Login failures bypass the Axios refresh interceptor. Clear the previous query cache
  on successful sign-in. Keep the English and Bengali sign-in messages synchronized.
- Global guards run in order JwtAuthGuard, RolesGuard, TenantGuard. Use `@Roles(...)`
  for role restrictions and `@CurrentUser()` for the principal. Platform users must
  have no tenant and require an explicit SUPER_ADMIN role on the route.
- TenantGuard verifies active account membership and role against the signed claims.
  Protected tenant routes accept requests without a slug. Both the header and host
  subdomain must match the account tenant when supplied. Suspended tenants are denied.
  Read the validated scope with `@CurrentTenant('id')`.
- Use `@PublicTenant()` for public institution routes. It resolves `x-tenant-slug`
  before the host subdomain. Plain `@Public()` skips JWT and tenant resolution.
- Tenants share PostgreSQL tables. Services supply `tenantId` explicitly. Prisma does
  not automatically scope queries. Check reads, writes, aggregates and related IDs
  within the same tenant. In `packages/db/src/tenant-filter.ts`, `withTenant` sets
  the trusted tenant ID last. Validate all other fields independently.
- Check both ends of every new relation. Include the tenant in mutation predicates,
  nested collections, filtered counts and report queries. Select only required user
  fields. Keep [the module audit](TENANT_ISOLATION.md) and the read-only relationship
  check current when adding new tenant-owned links.

## Online fee payments

- Store the expected amount, currency, institution, invoice, store and mode in
  PaymentCheckout before requesting a gateway link. Keep checkout IDs unique.
- Treat callbacks as untrusted. Verify through the server-side SSLCommerz validator
  before settling. Keep network calls outside database transactions. Claim the
  checkout, update the matching invoice and issue one receipt in the same transaction.
- Keep the gateway password, validator URL and raw responses out of logs. The browser
  redirect never authorizes settlement. See [payment rollout](PAYMENTS.md).

## Verification

Module tests in `apps/api/test/isolation` run with the PostgreSQL fixture. Exercise
both a permitted request and a foreign identifier. Check persisted state after rejected
writes. After building, run `pnpm --filter @repo/public exec node --test test/tenant-cache.cjs`
to verify caching against the built Next.js portal and a local API stub.

Run `pnpm db:generate` after the frozen install, then
`pnpm typecheck`, `pnpm test`, `pnpm lint` and `pnpm build`. Turbo builds upstream
declarations before typecheck and tests. The API compiles with tsc to preserve Nest
metadata. The runner discovers colocated `src/**/*.spec.ts` files and executes their
compiled output with `node:test`. Follow the existing describe/it style.

Without `TEST_DATABASE_URL`, the four unit suites run and the integration check skips.
For the full run use a disposable PostgreSQL 16 database named `institute_test` on
`127.0.0.1`. Set `TEST_DATABASE_URL` to its PostgreSQL connection string without query
parameters. In a dedicated test shell set `DATABASE_URL` and `DIRECT_URL` to that same
disposable URL for `pnpm --filter @repo/db exec prisma db push --skip-generate`.
Never run db push against a shared database. See `.github/workflows/ci.yml`.
Admin tests compile the Axios client and use a mocked adapter to check retries and logout.
The Fastify tests check signed profiles, student isolation, platform access, public
lookup, password login, suspension, refresh scope and settlement with mocked provider
responses. Real gateway confirmation is outside this fixture. Report which checks ran.
For authorization changes, exercise two tenants, conflicting and missing slugs,
role denial and legitimate same-tenant access. For session changes, verify refresh,
reuse rejection and logout with a cookie-aware client.
