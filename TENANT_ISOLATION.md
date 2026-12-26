# Tenant isolation audit

Phase 6 covers the API feature modules and public portal on top of Phase 5. Protected
requests use the active account's verified tenant. Platform administration requires
an explicit role. Public institution routes resolve a slug and reject suspended tenants.
The payment callback uses a verified checkout. These are application controls on a
shared database. The database does not enforce tenant equality on every foreign key.

## Module decisions and regression coverage

Each module below has a corresponding test in `apps/api/test/isolation`. Tests share
two synthetic institutions but use separate administrator and student identities.
The existing authentication tests cover sign-in, sessions and platform access.

| Module | Scope and cases checked |
| --- | --- |
| Students | Scope profile and linked user writes. Check local enrollment and reject foreign student and batch IDs. |
| Admissions | Resolve the public institution before accepting a course. Scope approval, rejection and linked student writes. Exclude password hashes from returned users. |
| Fees | Validate courses, targeted discounts and invoice assignments. Restrict overdue updates and nested payment history. Check that listing invoices leaves the other institution unchanged. |
| Payroll | Require a local staff profile and linked account. Check payslips, mixed-ID bulk approval and a deliberately mislinked payroll. Bulk approval counts only eligible local rows. |
| Staff | Scope profile, account and deactivation writes. Confirm a foreign account stays active. |
| Reports | Scope related rows and counts for academic, attendance, enrollment, payroll and SMS reports. Check CSV content, foreign filters, misplaced attendance and usage totals. |
| Categories | Existing scoped detail and update operations reject foreign IDs. |
| Courses | Check category ownership before create and update. Hide courses with inconsistent category links from detail and catalog reads. |
| Batches | Validate the course and instructor before a write. Check role, exclude password hashes and count local students only. |
| Attendance | Validate the entire roster against tenant and batch before writing. Reject duplicate or foreign entries without partial attendance changes. |
| Exams | Use the batch course, reject a conflicting course and check roster membership before result writes. |
| SMS | Scope audience relations, log retries and notification ownership. Check foreign logs and read flags. No external messages are sent by the fixture. |
| Tenants | Use the guard's scope for branding. Check that a supplied tenant ID cannot redirect the update and that platform detail is denied. |
| Public | Check course lists, published results and verification codes across two institutions. Reject misplaced exam links. Keep individual records out of shared caches. |

## Verification and rollout

1. Run the [read-only link audit](packages/db/prisma/audit-tenant-links.sql) on the
   target database using an authorized read-only connection with visibility across
   institutions. It counts mismatches for 32 foreign-key relationships. An empty
   result means no mismatches were found for those relationships in that snapshot.
   Investigate each returned relationship before rollout. A reassigned user can leave
   a historical session mismatch. Confirm ownership from source records before making
   corrections. The query does not repair or delete data.
2. Follow [AGENTS.md](AGENTS.md) to run the PostgreSQL fixture and workspace checks.
   The integrity test adds and removes a synthetic inconsistency. Use only a disposable
   test database. The portal test sends A, B, A requests through the production build,
   checking separate branding cache keys and fresh course responses.
3. Check two staging institutions with distinct branding, enrollment data and reports.
   Verify admissions, attendance, payroll, CSV exports and public results. Purge stale
   portal caches on rollout. No Phase 6 schema change is needed.

The regression suite samples each feature. It does not certify all historic records,
all possible role combinations or writes made outside the API. The SQL check covers
declared relationships, excluding untyped references such as notification links.
If reverting, isolate affected routes first to avoid restoring unsafe writes. Keep
the integrity report and review records created during the deployment window.
