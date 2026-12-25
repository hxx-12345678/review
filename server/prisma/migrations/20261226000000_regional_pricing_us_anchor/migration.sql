-- US anchor pricing (2026-12-26): the US goes back to $29 / $59 / $99 / $249
-- (Pro 5,000 credits / 15 seats). Canada and the UK are the US price at
-- today's rate rounded down to a local price ending in 9: C$39 / C$79 /
-- C$129 / C$339 and £19 / £39 / £69 / £189. India (INR) is unchanged.
-- Supersedes the prices in 20261225000000_regional_pricing.
--
-- Rows that do not exist yet are inserted by seedDefaultPlans at boot.
-- "razorpayPlanId" is cleared so checkout creates a plan at the new price.

UPDATE "SubscriptionPlan" SET
  "name" = 'Starter',
  "price" = 2900,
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
  "price" = 29000,
  "sortOrder" = 11,
  "creditsLimit" = 300,
  "businessLimit" = 1,
  "teamSeats" = 2,
  "features" = ARRAY['1 business location', '300 AI credits / month', 'Everything in Starter monthly', 'Save 2 months free ($58 saved)', 'Billed annually']::TEXT[],
  "description" = 'Billed annually. Save $58 vs monthly.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'starter-yearly-usd' AND "currency" = 'USD';

UPDATE "SubscriptionPlan" SET
  "name" = 'Growth',
  "price" = 5900,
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
  "price" = 59000,
  "sortOrder" = 13,
  "creditsLimit" = 1500,
  "businessLimit" = 3,
  "teamSeats" = 5,
  "features" = ARRAY['Up to 3 locations', '1,500 AI credits / month', 'Everything in Growth monthly', 'Save 2 months free ($118 saved)', 'Billed annually']::TEXT[],
  "description" = 'Billed annually. Save $118 vs monthly.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'growth-yearly-usd' AND "currency" = 'USD';

UPDATE "SubscriptionPlan" SET
  "name" = 'Pro',
  "price" = 9900,
  "sortOrder" = 14,
  "creditsLimit" = 5000,
  "businessLimit" = 10,
  "teamSeats" = 15,
  "features" = ARRAY['Up to 10 locations', '5,000 AI credits / month', 'Everything in Growth', 'Multi-location dashboards', 'Feedback-to-resolution workflow', 'Priority support']::TEXT[],
  "description" = 'For multi-location businesses.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'pro-usd' AND "currency" = 'USD';

UPDATE "SubscriptionPlan" SET
  "name" = 'Pro (Yearly)',
  "price" = 99000,
  "sortOrder" = 15,
  "creditsLimit" = 5000,
  "businessLimit" = 10,
  "teamSeats" = 15,
  "features" = ARRAY['Up to 10 locations', '5,000 AI credits / month', 'Everything in Pro monthly', 'Save 2 months free ($198 saved)', 'Billed annually']::TEXT[],
  "description" = 'Billed annually. Save $198 vs monthly.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'pro-yearly-usd' AND "currency" = 'USD';

UPDATE "SubscriptionPlan" SET
  "name" = 'Restaurant Group',
  "price" = 24900,
  "sortOrder" = 16,
  "creditsLimit" = 15000,
  "businessLimit" = 5,
  "teamSeats" = 20,
  "features" = ARRAY['Up to 5 restaurant locations', '15,000 AI credits / month', 'Task workflow with 24h/48h follow-up targets', 'Touchpoint attribution analytics', 'Per-location review inbox', 'Priority support']::TEXT[],
  "description" = 'For 2–5 unit restaurant groups.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'restaurant-group-usd' AND "currency" = 'USD';

UPDATE "SubscriptionPlan" SET
  "name" = 'Restaurant Group (Yearly)',
  "price" = 249000,
  "sortOrder" = 17,
  "creditsLimit" = 15000,
  "businessLimit" = 5,
  "teamSeats" = 20,
  "features" = ARRAY['Up to 5 restaurant locations', '15,000 AI credits / month', 'Everything in Restaurant Group monthly', 'Save 2 months free ($498 saved)', 'Billed annually']::TEXT[],
  "description" = 'Billed annually. Save $498 vs monthly.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'restaurant-group-yearly-usd' AND "currency" = 'USD';

UPDATE "SubscriptionPlan" SET
  "name" = 'Starter',
  "price" = 3900,
  "sortOrder" = 20,
  "creditsLimit" = 300,
  "businessLimit" = 1,
  "teamSeats" = 2,
  "features" = ARRAY['1 business location', '300 AI credits / month', 'AI reply drafting', 'AI review insights', 'Touchpoint attribution & QR', 'Priority support']::TEXT[],
  "description" = 'For single-location businesses ready to grow.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'starter-cad' AND "currency" = 'CAD';

UPDATE "SubscriptionPlan" SET
  "name" = 'Starter (Yearly)',
  "price" = 39000,
  "sortOrder" = 21,
  "creditsLimit" = 300,
  "businessLimit" = 1,
  "teamSeats" = 2,
  "features" = ARRAY['1 business location', '300 AI credits / month', 'Everything in Starter monthly', 'Save 2 months free (C$78 saved)', 'Billed annually']::TEXT[],
  "description" = 'Billed annually. Save C$78 vs monthly.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'starter-yearly-cad' AND "currency" = 'CAD';

UPDATE "SubscriptionPlan" SET
  "name" = 'Growth',
  "price" = 7900,
  "sortOrder" = 22,
  "creditsLimit" = 1500,
  "businessLimit" = 3,
  "teamSeats" = 5,
  "features" = ARRAY['Up to 3 locations', '1,500 AI credits / month', 'Everything in Starter', 'Google Business Profile sync', 'Task & resolution workflow', 'Priority support']::TEXT[],
  "description" = 'For growing businesses and small chains.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'growth-cad' AND "currency" = 'CAD';

UPDATE "SubscriptionPlan" SET
  "name" = 'Growth (Yearly)',
  "price" = 79000,
  "sortOrder" = 23,
  "creditsLimit" = 1500,
  "businessLimit" = 3,
  "teamSeats" = 5,
  "features" = ARRAY['Up to 3 locations', '1,500 AI credits / month', 'Everything in Growth monthly', 'Save 2 months free (C$158 saved)', 'Billed annually']::TEXT[],
  "description" = 'Billed annually. Save C$158 vs monthly.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'growth-yearly-cad' AND "currency" = 'CAD';

UPDATE "SubscriptionPlan" SET
  "name" = 'Pro',
  "price" = 12900,
  "sortOrder" = 24,
  "creditsLimit" = 5000,
  "businessLimit" = 10,
  "teamSeats" = 15,
  "features" = ARRAY['Up to 10 locations', '5,000 AI credits / month', 'Everything in Growth', 'Multi-location dashboards', 'Feedback-to-resolution workflow', 'Priority support']::TEXT[],
  "description" = 'For multi-location businesses.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'pro-cad' AND "currency" = 'CAD';

UPDATE "SubscriptionPlan" SET
  "name" = 'Pro (Yearly)',
  "price" = 129000,
  "sortOrder" = 25,
  "creditsLimit" = 5000,
  "businessLimit" = 10,
  "teamSeats" = 15,
  "features" = ARRAY['Up to 10 locations', '5,000 AI credits / month', 'Everything in Pro monthly', 'Save 2 months free (C$258 saved)', 'Billed annually']::TEXT[],
  "description" = 'Billed annually. Save C$258 vs monthly.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'pro-yearly-cad' AND "currency" = 'CAD';

UPDATE "SubscriptionPlan" SET
  "name" = 'Restaurant Group',
  "price" = 33900,
  "sortOrder" = 26,
  "creditsLimit" = 15000,
  "businessLimit" = 5,
  "teamSeats" = 20,
  "features" = ARRAY['Up to 5 restaurant locations', '15,000 AI credits / month', 'Task workflow with 24h/48h follow-up targets', 'Touchpoint attribution analytics', 'Per-location review inbox', 'Priority support']::TEXT[],
  "description" = 'For 2–5 unit restaurant groups.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'restaurant-group-cad' AND "currency" = 'CAD';

UPDATE "SubscriptionPlan" SET
  "name" = 'Restaurant Group (Yearly)',
  "price" = 339000,
  "sortOrder" = 27,
  "creditsLimit" = 15000,
  "businessLimit" = 5,
  "teamSeats" = 20,
  "features" = ARRAY['Up to 5 restaurant locations', '15,000 AI credits / month', 'Everything in Restaurant Group monthly', 'Save 2 months free (C$678 saved)', 'Billed annually']::TEXT[],
  "description" = 'Billed annually. Save C$678 vs monthly.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'restaurant-group-yearly-cad' AND "currency" = 'CAD';

UPDATE "SubscriptionPlan" SET
  "name" = 'Starter',
  "price" = 1900,
  "sortOrder" = 30,
  "creditsLimit" = 300,
  "businessLimit" = 1,
  "teamSeats" = 2,
  "features" = ARRAY['1 business location', '300 AI credits / month', 'AI reply drafting', 'AI review insights', 'Touchpoint attribution & QR', 'Priority support']::TEXT[],
  "description" = 'For single-location businesses ready to grow.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'starter-gbp' AND "currency" = 'GBP';

UPDATE "SubscriptionPlan" SET
  "name" = 'Starter (Yearly)',
  "price" = 19000,
  "sortOrder" = 31,
  "creditsLimit" = 300,
  "businessLimit" = 1,
  "teamSeats" = 2,
  "features" = ARRAY['1 business location', '300 AI credits / month', 'Everything in Starter monthly', 'Save 2 months free (£38 saved)', 'Billed annually']::TEXT[],
  "description" = 'Billed annually. Save £38 vs monthly.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'starter-yearly-gbp' AND "currency" = 'GBP';

UPDATE "SubscriptionPlan" SET
  "name" = 'Growth',
  "price" = 3900,
  "sortOrder" = 32,
  "creditsLimit" = 1500,
  "businessLimit" = 3,
  "teamSeats" = 5,
  "features" = ARRAY['Up to 3 locations', '1,500 AI credits / month', 'Everything in Starter', 'Google Business Profile sync', 'Task & resolution workflow', 'Priority support']::TEXT[],
  "description" = 'For growing businesses and small chains.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'growth-gbp' AND "currency" = 'GBP';

UPDATE "SubscriptionPlan" SET
  "name" = 'Growth (Yearly)',
  "price" = 39000,
  "sortOrder" = 33,
  "creditsLimit" = 1500,
  "businessLimit" = 3,
  "teamSeats" = 5,
  "features" = ARRAY['Up to 3 locations', '1,500 AI credits / month', 'Everything in Growth monthly', 'Save 2 months free (£78 saved)', 'Billed annually']::TEXT[],
  "description" = 'Billed annually. Save £78 vs monthly.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'growth-yearly-gbp' AND "currency" = 'GBP';

UPDATE "SubscriptionPlan" SET
  "name" = 'Pro',
  "price" = 6900,
  "sortOrder" = 34,
  "creditsLimit" = 5000,
  "businessLimit" = 10,
  "teamSeats" = 15,
  "features" = ARRAY['Up to 10 locations', '5,000 AI credits / month', 'Everything in Growth', 'Multi-location dashboards', 'Feedback-to-resolution workflow', 'Priority support']::TEXT[],
  "description" = 'For multi-location businesses.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'pro-gbp' AND "currency" = 'GBP';

UPDATE "SubscriptionPlan" SET
  "name" = 'Pro (Yearly)',
  "price" = 69000,
  "sortOrder" = 35,
  "creditsLimit" = 5000,
  "businessLimit" = 10,
  "teamSeats" = 15,
  "features" = ARRAY['Up to 10 locations', '5,000 AI credits / month', 'Everything in Pro monthly', 'Save 2 months free (£138 saved)', 'Billed annually']::TEXT[],
  "description" = 'Billed annually. Save £138 vs monthly.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'pro-yearly-gbp' AND "currency" = 'GBP';

UPDATE "SubscriptionPlan" SET
  "name" = 'Restaurant Group',
  "price" = 18900,
  "sortOrder" = 36,
  "creditsLimit" = 15000,
  "businessLimit" = 5,
  "teamSeats" = 20,
  "features" = ARRAY['Up to 5 restaurant locations', '15,000 AI credits / month', 'Task workflow with 24h/48h follow-up targets', 'Touchpoint attribution analytics', 'Per-location review inbox', 'Priority support']::TEXT[],
  "description" = 'For 2–5 unit restaurant groups.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'restaurant-group-gbp' AND "currency" = 'GBP';

UPDATE "SubscriptionPlan" SET
  "name" = 'Restaurant Group (Yearly)',
  "price" = 189000,
  "sortOrder" = 37,
  "creditsLimit" = 15000,
  "businessLimit" = 5,
  "teamSeats" = 20,
  "features" = ARRAY['Up to 5 restaurant locations', '15,000 AI credits / month', 'Everything in Restaurant Group monthly', 'Save 2 months free (£378 saved)', 'Billed annually']::TEXT[],
  "description" = 'Billed annually. Save £378 vs monthly.',
  "razorpayPlanId" = NULL
WHERE "slug" = 'restaurant-group-yearly-gbp' AND "currency" = 'GBP';

