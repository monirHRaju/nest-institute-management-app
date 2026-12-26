-- CreateTable
CREATE TABLE "payment_checkouts" (
    "tranId" TEXT NOT NULL,
    "tenantId" TEXT NOT NULL,
    "invoiceId" TEXT NOT NULL,
    "amount" DECIMAL(12,2) NOT NULL,
    "currency" TEXT NOT NULL,
    "storeId" TEXT NOT NULL,
    "live" BOOLEAN NOT NULL,
    "validationId" TEXT,
    "completedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_checkouts_pkey" PRIMARY KEY ("tranId")
);

-- CreateIndex
CREATE UNIQUE INDEX "payment_checkouts_validationId_key" ON "payment_checkouts"("validationId");

-- CreateIndex
CREATE INDEX "payment_checkouts_tenantId_invoiceId_idx" ON "payment_checkouts"("tenantId", "invoiceId");

-- AddForeignKey
ALTER TABLE "payment_checkouts" ADD CONSTRAINT "payment_checkouts_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "fee_invoices"("id") ON DELETE CASCADE ON UPDATE CASCADE;
