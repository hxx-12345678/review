-- Regional pricing (2026-12-25): USD repriced against US competitors; CAD
-- and GBP get their own plan rows (inserted at boot by seedDefaultPlans).
-- India (INR) is unchanged. Research: docs/REGIONAL-PRICING-2026-12-25.md.
--
-- "razorpayPlanId" is cleared so checkout creates a Razorpay plan at the new
-- price instead of reusing the cached old one. No USD subscription can be
-- live (Razorpay rejected non-INR charges), so no customer is repriced.

UPDATE "SubscriptionPlan" SET
  "name" = 'Starter',
  "price" = 7900,
  "sortOrder" = 10,
  "creditsLimit" = 300,
  "businessLimit" = 1,
  "teamSeats" = 2,
  "features" = ARRAY['1 business location', '300 AI credits / month', 'AI reply drafting', 'AI review insights', 'Touchpoint attribution & QR', 'Priority support']::TEXT[],
  "description" = 'For single-location businesses ready to grow.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'starter-usd' AND "currency" = 'USD';

UPDATE "SubscriptionPlan" SET
  "name" = 'Starter (Yearly)',
  "price" = 79000,
  "sortOrder" = 11,
  "creditsLimit" = 300,
  "businessLimit" = 1,
  "teamSeats" = 2,
  "features" = ARRAY['1 business location', '300 AI credits / month', 'Everything in Starter monthly', 'Save 2 months free ($158 saved)', 'Billed annually']::TEXT[],
  "description" = 'Billed annually. Save $158 vs monthly.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'starter-yearly-usd' AND "currency" = 'USD';

UPDATE "SubscriptionPlan" SET
  "name" = 'Growth',
  "price" = 14900,
  "sortOrder" = 12,
  "creditsLimit" = 1500,
  "businessLimit" = 3,
  "teamSeats" = 5,
  "features" = ARRAY['Up to 3 locations', '1,500 AI credits / month', 'Everything in Starter', 'Google Business Profile sync', 'Task & resolution workflow', 'Priority support']::TEXT[],
  "description" = 'For growing businesses and small chains.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'growth-usd' AND "currency" = 'USD';

UPDATE "SubscriptionPlan" SET
  "name" = 'Growth (Yearly)',
  "price" = 149000,
  "sortOrder" = 13,
  "creditsLimit" = 1500,
  "businessLimit" = 3,
  "teamSeats" = 5,
  "features" = ARRAY['Up to 3 locations', '1,500 AI credits / month', 'Everything in Growth monthly', 'Save 2 months free ($298 saved)', 'Billed annually']::TEXT[],
  "description" = 'Billed annually. Save $298 vs monthly.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'growth-yearly-usd' AND "currency" = 'USD';

UPDATE "SubscriptionPlan" SET
  "name" = 'Restaurant Group',
  "price" = 24900,
  "sortOrder" = 14,
  "creditsLimit" = 15000,
  "businessLimit" = 5,
  "teamSeats" = 20,
  "features" = ARRAY['Up to 5 locations', '15,000 AI credits / month', 'Everything in Growth', 'Task workflow with 24h/48h follow-up targets', 'Per-location review inbox', 'Priority support']::TEXT[],
  "description" = 'For groups running up to 5 locations.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'restaurant-group-usd' AND "currency" = 'USD';

UPDATE "SubscriptionPlan" SET
  "name" = 'Restaurant Group (Yearly)',
  "price" = 249000,
  "sortOrder" = 15,
  "creditsLimit" = 15000,
  "businessLimit" = 5,
  "teamSeats" = 20,
  "features" = ARRAY['Up to 5 locations', '15,000 AI credits / month', 'Everything in Restaurant Group monthly', 'Save 2 months free ($498 saved)', 'Billed annually']::TEXT[],
  "description" = 'Billed annually. Save $498 vs monthly.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'restaurant-group-yearly-usd' AND "currency" = 'USD';

UPDATE "SubscriptionPlan" SET
  "name" = 'Pro',
  "price" = 44900,
  "sortOrder" = 16,
  "creditsLimit" = 25000,
  "businessLimit" = 10,
  "teamSeats" = 25,
  "features" = ARRAY['Up to 10 locations', '25,000 AI credits / month', 'Everything in Restaurant Group', 'Multi-location dashboards', 'Feedback-to-resolution workflow', 'Priority support']::TEXT[],
  "description" = 'For multi-location businesses.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'pro-usd' AND "currency" = 'USD';

UPDATE "SubscriptionPlan" SET
  "name" = 'Pro (Yearly)',
  "price" = 449000,
  "sortOrder" = 17,
  "creditsLimit" = 25000,
  "businessLimit" = 10,
  "teamSeats" = 25,
  "features" = ARRAY['Up to 10 locations', '25,000 AI credits / month', 'Everything in Pro monthly', 'Save 2 months free ($898 saved)', 'Billed annually']::TEXT[],
  "description" = 'Billed annually. Save $898 vs monthly.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'pro-yearly-usd' AND "currency" = 'USD';

-- Canadian and UK businesses are now billed in their own currency.
UPDATE "Business" SET "currency" = 'CAD' WHERE "country" = 'CA' AND "currency" = 'USD';
UPDATE "Business" SET "currency" = 'GBP' WHERE "country" = 'GB' AND "currency" = 'USD';
