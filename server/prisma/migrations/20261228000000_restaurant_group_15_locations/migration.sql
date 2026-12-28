-- Restaurant Group now covers up to 15 locations (was 5), so it is a clear
-- step up from Pro (10 locations): more locations, 3x the AI credits, custom
-- onboarding. Prices are unchanged. Rows not yet present are seeded at boot.

UPDATE "SubscriptionPlan" SET
  "businessLimit" = 15,
  "features" = ARRAY['Up to 15 locations', '15,000 AI credits / month', 'Task workflow with 24h/48h follow-up targets', 'Touchpoint attribution analytics', 'Per-location review inbox', 'Priority support']::TEXT[],
  "description" = 'For restaurant groups with 11–15 locations or high guest volume.'
WHERE "slug" = 'restaurant-group-usd' AND "currency" = 'USD';

UPDATE "SubscriptionPlan" SET
  "businessLimit" = 15,
  "features" = ARRAY['Up to 15 locations', '15,000 AI credits / month', 'Everything in Restaurant Group monthly', 'Save 2 months free ($498 saved)', 'Billed annually']::TEXT[],
  "description" = 'Billed annually. Save $498 vs monthly.'
WHERE "slug" = 'restaurant-group-yearly-usd' AND "currency" = 'USD';

UPDATE "SubscriptionPlan" SET
  "businessLimit" = 15,
  "features" = ARRAY['Up to 15 locations', '15,000 AI credits / month', 'Task workflow with 24h/48h follow-up targets', 'Touchpoint attribution analytics', 'Per-location review inbox', 'Priority support']::TEXT[],
  "description" = 'For restaurant groups with 11–15 locations or high guest volume.'
WHERE "slug" = 'restaurant-group-cad' AND "currency" = 'CAD';

UPDATE "SubscriptionPlan" SET
  "businessLimit" = 15,
  "features" = ARRAY['Up to 15 locations', '15,000 AI credits / month', 'Everything in Restaurant Group monthly', 'Save 2 months free (C$678 saved)', 'Billed annually']::TEXT[],
  "description" = 'Billed annually. Save C$678 vs monthly.'
WHERE "slug" = 'restaurant-group-yearly-cad' AND "currency" = 'CAD';

UPDATE "SubscriptionPlan" SET
  "businessLimit" = 15,
  "features" = ARRAY['Up to 15 locations', '15,000 AI credits / month', 'Task workflow with 24h/48h follow-up targets', 'Touchpoint attribution analytics', 'Per-location review inbox', 'Priority support']::TEXT[],
  "description" = 'For restaurant groups with 11–15 locations or high guest volume.'
WHERE "slug" = 'restaurant-group-gbp' AND "currency" = 'GBP';

UPDATE "SubscriptionPlan" SET
  "businessLimit" = 15,
  "features" = ARRAY['Up to 15 locations', '15,000 AI credits / month', 'Everything in Restaurant Group monthly', 'Save 2 months free (£378 saved)', 'Billed annually']::TEXT[],
  "description" = 'Billed annually. Save £378 vs monthly.'
WHERE "slug" = 'restaurant-group-yearly-gbp' AND "currency" = 'GBP';
