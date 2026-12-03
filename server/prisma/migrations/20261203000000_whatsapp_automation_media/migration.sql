-- Static media for media-header templates in scheduled automations.
-- Only public HTTPS URLs are accepted by the service layer; per-customer
-- dynamic files still require an order/EHR integration that uploads a fresh
-- Meta media ID at send time.

ALTER TABLE "WhatsAppAutomation"
  ADD COLUMN "mediaUrl" TEXT,
  ADD COLUMN "mediaType" TEXT,
  ADD COLUMN "mediaFilename" TEXT;

ALTER TABLE "WhatsAppAutomationRule"
  ADD COLUMN "mediaUrl" TEXT,
  ADD COLUMN "mediaType" TEXT,
  ADD COLUMN "mediaFilename" TEXT;
