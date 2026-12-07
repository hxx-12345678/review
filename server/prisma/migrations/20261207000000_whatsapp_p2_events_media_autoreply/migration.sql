-- AlterTable
ALTER TABLE "WhatsAppAutomation" ADD COLUMN     "carouselMedia" JSONB,
ADD COLUMN     "eventId" TEXT,
ADD COLUMN     "mediaAssetId" TEXT;

-- AlterTable
ALTER TABLE "WhatsAppAutomationRule" ADD COLUMN     "carouselMedia" JSONB,
ADD COLUMN     "mediaAssetId" TEXT;

-- CreateTable
CREATE TABLE "WhatsAppMediaAsset" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "contactId" TEXT,
    "kind" TEXT NOT NULL,
    "filename" TEXT NOT NULL,
    "mimeType" TEXT NOT NULL,
    "sizeBytes" INTEGER NOT NULL,
    "storageKey" TEXT NOT NULL,
    "sha256" TEXT NOT NULL,
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppMediaAsset_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppEventSource" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "secretCiphertext" TEXT NOT NULL,
    "secretIv" TEXT NOT NULL,
    "secretTag" TEXT NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "lastUsedAt" TIMESTAMP(3),
    "createdBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppEventSource_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppEventMapping" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "templateId" TEXT NOT NULL,
    "delayMinutes" INTEGER NOT NULL DEFAULT 0,
    "variableMap" JSONB,
    "headerVariableMap" JSONB,
    "mediaAssetId" TEXT,
    "carouselMedia" JSONB,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppEventMapping_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppEvent" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "sourceId" TEXT NOT NULL,
    "eventId" TEXT NOT NULL,
    "eventType" TEXT NOT NULL,
    "contactId" TEXT,
    "payloadHash" TEXT NOT NULL,
    "status" TEXT NOT NULL DEFAULT 'RECEIVED',
    "reason" TEXT,
    "automationId" TEXT,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "processedAt" TIMESTAMP(3),

    CONSTRAINT "WhatsAppEvent_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "WhatsAppAutoReplySetting" (
    "id" TEXT NOT NULL,
    "businessId" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "intents" JSONB,
    "maxPerDay" INTEGER NOT NULL DEFAULT 3,
    "escalationPhone" TEXT,
    "escalationEmail" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "WhatsAppAutoReplySetting_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppMediaAsset_storageKey_key" ON "WhatsAppMediaAsset"("storageKey");

-- CreateIndex
CREATE INDEX "WhatsAppMediaAsset_businessId_createdAt_idx" ON "WhatsAppMediaAsset"("businessId", "createdAt");

-- CreateIndex
CREATE INDEX "WhatsAppMediaAsset_businessId_contactId_idx" ON "WhatsAppMediaAsset"("businessId", "contactId");

-- CreateIndex
CREATE INDEX "WhatsAppEventSource_businessId_active_idx" ON "WhatsAppEventSource"("businessId", "active");

-- CreateIndex
CREATE INDEX "WhatsAppEventMapping_businessId_active_idx" ON "WhatsAppEventMapping"("businessId", "active");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppEventMapping_businessId_eventType_key" ON "WhatsAppEventMapping"("businessId", "eventType");

-- CreateIndex
CREATE INDEX "WhatsAppEvent_businessId_receivedAt_idx" ON "WhatsAppEvent"("businessId", "receivedAt");

-- CreateIndex
CREATE INDEX "WhatsAppEvent_businessId_status_idx" ON "WhatsAppEvent"("businessId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppEvent_businessId_eventId_key" ON "WhatsAppEvent"("businessId", "eventId");

-- CreateIndex
CREATE UNIQUE INDEX "WhatsAppAutoReplySetting_businessId_key" ON "WhatsAppAutoReplySetting"("businessId");

-- AddForeignKey
ALTER TABLE "WhatsAppAutomation" ADD CONSTRAINT "WhatsAppAutomation_mediaAssetId_fkey" FOREIGN KEY ("mediaAssetId") REFERENCES "WhatsAppMediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppAutomationRule" ADD CONSTRAINT "WhatsAppAutomationRule_mediaAssetId_fkey" FOREIGN KEY ("mediaAssetId") REFERENCES "WhatsAppMediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppMediaAsset" ADD CONSTRAINT "WhatsAppMediaAsset_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppMediaAsset" ADD CONSTRAINT "WhatsAppMediaAsset_contactId_fkey" FOREIGN KEY ("contactId") REFERENCES "WhatsAppContact"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppEventSource" ADD CONSTRAINT "WhatsAppEventSource_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppEventMapping" ADD CONSTRAINT "WhatsAppEventMapping_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppEventMapping" ADD CONSTRAINT "WhatsAppEventMapping_templateId_fkey" FOREIGN KEY ("templateId") REFERENCES "WhatsAppTemplate"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppEventMapping" ADD CONSTRAINT "WhatsAppEventMapping_mediaAssetId_fkey" FOREIGN KEY ("mediaAssetId") REFERENCES "WhatsAppMediaAsset"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppEvent" ADD CONSTRAINT "WhatsAppEvent_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppEvent" ADD CONSTRAINT "WhatsAppEvent_sourceId_fkey" FOREIGN KEY ("sourceId") REFERENCES "WhatsAppEventSource"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "WhatsAppAutoReplySetting" ADD CONSTRAINT "WhatsAppAutoReplySetting_businessId_fkey" FOREIGN KEY ("businessId") REFERENCES "Business"("id") ON DELETE CASCADE ON UPDATE CASCADE;

