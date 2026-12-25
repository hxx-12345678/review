-- SMS opt-out suppression list.
--
-- Idempotent on purpose: the table may already exist if the schema was pushed
-- with `prisma db push` during local development.

CREATE TABLE IF NOT EXISTS "SmsOptOut" (
    "id" TEXT NOT NULL,
    "e164" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'OPTED_OUT',
    "source" TEXT NOT NULL DEFAULT 'inbound_stop',
    "businessId" TEXT,
    "keyword" TEXT,
    "reason" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "SmsOptOut_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "SmsOptOut_e164_key" ON "SmsOptOut"("e164");
CREATE INDEX IF NOT EXISTS "SmsOptOut_status_idx" ON "SmsOptOut"("status");
CREATE INDEX IF NOT EXISTS "SmsOptOut_businessId_idx" ON "SmsOptOut"("businessId");
