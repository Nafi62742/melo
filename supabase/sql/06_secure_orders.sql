-- ============================================================================
-- MELO — Secure orders, order items and stock history (Supabase SQL)
-- Run once in Supabase → SQL Editor after 05_delivery.sql. Safe to run again.
-- Needs SUPABASE_SERVICE_ROLE_KEY on the server (already required for admin login).
--
-- What it does
-- 1. order_items: one row per product in an order, with the price AND the cost at the
--    time of sale, so profit stays right after you change a product's cost.
-- 2. stock_movements: every stock change (order, admin change) with the reason.
-- 3. place_order(): one locked step that re-checks each price and the stock, takes the
--    stock, and saves the order, its items and the stock history. Two customers can no
--    longer buy the same last piece. Only the server can call it.
-- 4. Access rules: the public website key can no longer write products, product types,
--    links or new orders. Orders are created only by the server (/api/orders), which
--    recalculates every total. Customers can still add a bKash TrxID to an order.
-- ============================================================================

-- 1. ORDER ITEMS ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.order_items (
  id BIGSERIAL PRIMARY KEY,
  order_id TEXT NOT NULL REFERENCES public.orders (id) ON DELETE CASCADE DEFERRABLE INITIALLY DEFERRED,
  product_id TEXT REFERENCES public.products (id) ON DELETE SET NULL,
  product_name TEXT NOT NULL,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  unit_price INTEGER NOT NULL CHECK (unit_price >= 0),
  unit_cost NUMERIC CHECK (unit_cost IS NULL OR unit_cost >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_order_items_order ON public.order_items (order_id);
CREATE INDEX IF NOT EXISTS idx_order_items_product ON public.order_items (product_id);

-- 2. STOCK MOVEMENTS --------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.stock_movements (
  id BIGSERIAL PRIMARY KEY,
  product_id TEXT REFERENCES public.products (id) ON DELETE SET NULL,
  delta INTEGER NOT NULL,
  stock_after INTEGER,
  reason TEXT NOT NULL CHECK (reason IN ('order', 'admin')),
  order_id TEXT REFERENCES public.orders (id) ON DELETE SET NULL DEFERRABLE INITIALLY DEFERRED,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_stock_movements_product ON public.stock_movements (product_id, created_at DESC);

-- Server-only tables: row level security on, no public policies.
ALTER TABLE public.order_items ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.stock_movements ENABLE ROW LEVEL SECURITY;

-- Fill order_items for orders placed before this script.
INSERT INTO public.order_items (order_id, product_id, product_name, quantity, unit_price, unit_cost, created_at)
SELECT
  o.id,
  CASE WHEN EXISTS (SELECT 1 FROM public.products p WHERE p.id = i -> 'product' ->> 'id') THEN i -> 'product' ->> 'id' END,
  COALESCE(i -> 'product' ->> 'name', 'Unknown product'),
  GREATEST(1, ROUND(COALESCE((i ->> 'quantity')::NUMERIC, 1)))::INTEGER,
  GREATEST(0, ROUND(COALESCE((i -> 'product' ->> 'priceBDT')::NUMERIC, 0)))::INTEGER,
  NULLIF(i -> 'product' ->> 'costPriceCNY', '')::NUMERIC,
  o."createdAt"
FROM public.orders o
CROSS JOIN LATERAL jsonb_array_elements(COALESCE(o.items, '[]'::jsonb)) AS i
WHERE NOT EXISTS (SELECT 1 FROM public.order_items x WHERE x.order_id = o.id);

-- 3. PLACE ORDER ------------------------------------------------------------
-- p_order: the full order row (camelCase keys, as the orders table uses).
-- p_items: [{ "productId": "...", "quantity": 2, "unitPrice": 240 }]
-- Errors (the server turns them into a message for the customer):
--   missing_product:<id>, price_changed:<id>, out_of_stock:<id>
CREATE OR REPLACE FUNCTION public.place_order(p_order JSONB, p_items JSONB)
RETURNS JSONB
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  it JSONB;
  qty INTEGER;
  prod RECORD;
  new_stock INTEGER;
  stocks JSONB := '{}'::JSONB;
BEGIN
  IF jsonb_typeof(p_items) <> 'array' OR jsonb_array_length(p_items) = 0 THEN
    RAISE EXCEPTION 'empty_order' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.orders SELECT * FROM jsonb_populate_record(NULL::public.orders, p_order);

  -- Lock products in a fixed order so two orders never wait on each other forever.
  FOR it IN SELECT value FROM jsonb_array_elements(p_items) ORDER BY value ->> 'productId' LOOP
    qty := (it ->> 'quantity')::INTEGER;
    SELECT id, name, stock, "priceBDT", "costPriceCNY" INTO prod
      FROM public.products WHERE id = it ->> 'productId' FOR UPDATE;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'missing_product:%', it ->> 'productId' USING ERRCODE = 'P0001';
    END IF;
    IF prod."priceBDT" <> (it ->> 'unitPrice')::INTEGER THEN
      RAISE EXCEPTION 'price_changed:%', prod.id USING ERRCODE = 'P0001';
    END IF;
    IF qty IS NULL OR qty < 1 OR prod.stock < qty THEN
      RAISE EXCEPTION 'out_of_stock:%', prod.id USING ERRCODE = 'P0001';
    END IF;

    UPDATE public.products SET stock = stock - qty WHERE id = prod.id RETURNING stock INTO new_stock;
    stocks := stocks || jsonb_build_object(prod.id, new_stock);

    INSERT INTO public.stock_movements (product_id, delta, stock_after, reason, order_id)
      VALUES (prod.id, -qty, new_stock, 'order', p_order ->> 'id');
    INSERT INTO public.order_items (order_id, product_id, product_name, quantity, unit_price, unit_cost)
      VALUES (p_order ->> 'id', prod.id, prod.name, qty, prod."priceBDT", prod."costPriceCNY");
  END LOOP;

  RETURN jsonb_build_object('stock', stocks);
END;
$$;

REVOKE ALL ON FUNCTION public.place_order(JSONB, JSONB) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.place_order(JSONB, JSONB) TO service_role;

-- 4. ACCESS RULES -----------------------------------------------------------
-- Catalogue and links: everyone may read, only the server writes.
DROP POLICY IF EXISTS "Allow admin upsert products" ON public.products;
DROP POLICY IF EXISTS "Admin can manage product types" ON public.product_types;
DROP POLICY IF EXISTS "Allow insert and update store links" ON public.store_links;

-- Orders: no public inserts (the server creates them). Reading stays public for now because
-- the account page still looks orders up from the browser — moving that to the server is next.
DROP POLICY IF EXISTS "Allow public insert orders" ON public.orders;
DROP POLICY IF EXISTS "Allow admin read/update orders" ON public.orders;
DROP POLICY IF EXISTS "Allow public read and admin manage orders" ON public.orders;
DROP POLICY IF EXISTS "Public can read orders" ON public.orders;
DROP POLICY IF EXISTS "Customers can add payment details" ON public.orders;
CREATE POLICY "Public can read orders" ON public.orders FOR SELECT USING (true);
CREATE POLICY "Customers can add payment details" ON public.orders FOR UPDATE USING (true) WITH CHECK (true);

-- The update policy above only reaches these columns: a customer can add a bKash TrxID or link
-- the order to their account, never change prices, totals or status.
REVOKE INSERT, UPDATE, DELETE ON public.orders FROM anon, authenticated;
GRANT UPDATE ("trxId", "bkashSenderNumber", "customerId") ON public.orders TO anon, authenticated;
REVOKE INSERT, UPDATE, DELETE ON public.products, public.product_types, public.store_links FROM anon, authenticated;
