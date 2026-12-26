BEGIN;
ALTER TABLE "sessions" ADD COLUMN "familyId" TEXT;
CREATE INDEX "sessions_familyId_idx" ON "sessions"("familyId");
COMMIT;
