# SSLCommerz rollout

## Before enabling checkout

1. Pause new payment links. Reconcile outstanding links against the merchant dashboard.
   Links issued before this change lack a stored checkout and cannot settle automatically.
   Review duplicate historical IDs without modifying old payments.

   ```sql
   SELECT "tranId", count(*) FROM payments
   WHERE "tranId" IS NOT NULL GROUP BY "tranId" HAVING count(*) > 1;
   ```

2. Back up the database. On a database matching Phase 2, apply
   [the additive SQL](packages/db/prisma/phase3-checkouts.sql) once in a transaction
   using the direct database connection. The repository has no baseline migration
   history. This standalone script is not automatically run by Prisma migrate deploy.
   Fresh test databases created from the current Prisma schema already have the table.
   Regenerate Prisma Client and build before starting the updated API.
3. Configure the API with the matching store ID and password, public HTTPS
   `API_PUBLIC_URL` and `ADMIN_APP_URL`. Use `SSLCOMMERZ_IS_LIVE=false` with sandbox
   credentials in an isolated nonproduction environment. Production requires
   `NODE_ENV=production`, live credentials and `SSLCOMMERZ_IS_LIVE=true`.
   Keep outbound validation query strings out of logs and monitoring.
4. In staging, complete an actual sandbox checkout for a synthetic invoice. Verify
   the form POST reaches `/api/v1/fees/sslcommerz/ipn`, exactly one receipt exists,
   the expected invoice is paid and a repeated confirmation leaves the balance
   unchanged. Verify the customer return flow separately. Automated tests use
   mocked responses and cannot confirm merchant configuration or network reachability.

## Reconciliation and rollback

Check outstanding attempts by store, mode and transaction ID against the merchant
dashboard before requesting another payment.

```sql
SELECT "tranId", "tenantId", "invoiceId", amount, currency, "storeId", live, "createdAt"
FROM payment_checkouts WHERE "completedAt" IS NULL ORDER BY "createdAt";
```

This also lists abandoned or failed initializations. A missing completion timestamp
does not establish whether a customer was charged. Hold risky or mismatched transactions
for review. For a timeout, confirm the provider result and request redelivery of the
original notification. For a changed balance or cancellation, reconcile the charge
with the invoice and resolve any overpayment before retrying. Never fabricate callbacks.

If a rollback is necessary, disable link creation and block the old IPN handler
before reverting application code. Retain checkout and payment records for reconciliation.
Restore checkout only after server verification is working again.

Provider reference: [SSLCommerz v4 order validation](https://developer.sslcommerz.com/doc/v4/).
