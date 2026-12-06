-- P1 WhatsApp automation: consented segments, per-campaign/per-rule
-- attribution, retry/terminal state, and owner reply snippets.

ALTER TABLE "WhatsAppContact"
  ADD COLUMN "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "WhatsAppMessage"
  ADD COLUMN "campaignBatchId" TEXT,
  ADD COLUMN "automationRuleId" TEXT,
  ADD COLUMN "automationId" TEXT;

ALTER TABLE "WhatsAppAutomation"
  ADD COLUMN "attempts" INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN "maxAttempts" INTEGER NOT NULL DEFAULT 3,
  ADD COLUMN "lastAttemptAt" TIMESTAMP(3),
  ADD COLUMN "nextAttemptAt" TIMESTAMP(3),
  ADD COLUMN "lastErrorCode" TEXT,
  ADD COLUMN "lastErrorClass" TEXT,
  ADD COLUMN "terminalReason" TEXT,
  ADD COLUMN "automationRuleId" TEXT;

CREATE TABLE "WhatsAppReplySnippet" (
  "id" TEXT NOT NULL,
  "businessId" TEXT NOT NULL,
  "title" TEXT NOT NULL,
  "body" TEXT NOT NULL,
  "createdBy" TEXT,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL,

  CONSTRAINT "WhatsAppReplySnippet_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "WhatsAppMessage_businessId_campaignBatchId_idx"
  ON "WhatsAppMessage"("businessId", "campaignBatchId");

CREATE INDEX "WhatsAppMessage_businessId_automationRuleId_idx"
  ON "WhatsAppMessage"("businessId", "automationRuleId");

CREATE INDEX "WhatsAppAutomation_status_nextAttemptAt_idx"
  ON "WhatsAppAutomation"("status", "nextAttemptAt");

CREATE INDEX "WhatsAppAutomation_businessId_automationRuleId_idx"
  ON "WhatsAppAutomation"("businessId", "automationRuleId");

CREATE INDEX "WhatsAppReplySnippet_businessId_updatedAt_idx"
  ON "WhatsAppReplySnippet"("businessId", "updatedAt");

ALTER TABLE "WhatsAppReplySnippet"
  ADD CONSTRAINT "WhatsAppReplySnippet_businessId_fkey"
  FOREIGN KEY ("businessId") REFERENCES "Business"("id")
  ON DELETE CASCADE ON UPDATE CASCADE;
