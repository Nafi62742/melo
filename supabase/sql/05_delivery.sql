-- ============================================================================
-- MELO — Delivery tracking (Supabase SQL)
-- Run once in Supabase → SQL Editor after 01–04. Safe to run again.
--
-- 1. orders."courierCost": what the courier actually charged for a parcel
--    (delivery + COD charge, BDT). Filled in from admin → Delivery.
-- 2. store_content 'delivery_settings': customer delivery prices, free-delivery
--    threshold, COD fee and each courier's real merchant rates. Edited in
--    admin → Delivery → Rates & couriers. The defaults below match what the
--    store charged before this page existed.
-- 3. store_content writes: only the server (service role key) may change it.
--    Before this, anyone with the public anon key could rewrite the homepage
--    text — and now delivery prices — directly. Admin saves already go through
--    /api/admin/*, which uses SUPABASE_SERVICE_ROLE_KEY and is not affected.
-- ============================================================================

ALTER TABLE public.orders
  ADD COLUMN IF NOT EXISTS "courierCost" INTEGER CHECK ("courierCost" IS NULL OR "courierCost" >= 0);

INSERT INTO public.store_content (key, content)
VALUES (
  'delivery_settings',
  '{
    "zones": {
      "inside_dhaka": { "fee": 60, "days": "1–2 days" },
      "outside_dhaka": { "fee": 120, "days": "3–4 days" }
    },
    "freeDeliveryFrom": 1500,
    "codFee": 10,
    "defaultCourier": "steadfast",
    "couriers": [
      { "key": "steadfast", "name": "Steadfast Courier", "enabled": true, "insideDhaka": 70, "outsideDhaka": 130, "codPercent": 1 },
      { "key": "pathao", "name": "Pathao Courier", "enabled": true, "insideDhaka": 60, "outsideDhaka": 110, "codPercent": 1 },
      { "key": "redx", "name": "RedX", "enabled": true, "insideDhaka": 65, "outsideDhaka": 120, "codPercent": 1 },
      { "key": "paperfly", "name": "Paperfly", "enabled": false, "insideDhaka": 0, "outsideDhaka": 0, "codPercent": 1 },
      { "key": "sundarban", "name": "Sundarban Courier", "enabled": false, "insideDhaka": 0, "outsideDhaka": 0, "codPercent": 0 }
    ]
  }'::jsonb
)
ON CONFLICT (key) DO NOTHING;

-- Public may still read store content (the storefront needs it); only the service role writes.
DROP POLICY IF EXISTS "Allow insert and update store content" ON public.store_content;
