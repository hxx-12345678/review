-- Where feedback notifications for a business are sent.
-- NULL keeps the previous behaviour: the owner's account email.

ALTER TABLE "Business" ADD COLUMN "notificationEmail" TEXT;
