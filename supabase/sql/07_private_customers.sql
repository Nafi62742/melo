-- ============================================================================
-- MELO — Private orders and customers (Supabase SQL)
-- Run once in Supabase → SQL Editor after 06_secure_orders.sql. Safe to run again.
-- Needs SUPABASE_SERVICE_ROLE_KEY on the server (the site uses it for every order and
-- customer read or write from now on).
--
-- Before this script, anyone with the public website key could read every order (names, phones,
-- addresses) and read or change the customers table. After it, only the server can:
-- - customers see their own orders through /api/customer/orders (signed in),
-- - anyone can track one order by its number through /api/orders/track (details masked),
-- - a bKash TrxID is added through /api/orders/payment.
-- ============================================================================

-- Orders: no public access at all.
DROP POLICY IF EXISTS "Allow public insert orders" ON public.orders;
DROP POLICY IF EXISTS "Allow admin read/update orders" ON public.orders;
DROP POLICY IF EXISTS "Allow public read and admin manage orders" ON public.orders;
DROP POLICY IF EXISTS "Public can read orders" ON public.orders;
DROP POLICY IF EXISTS "Customers can add payment details" ON public.orders;
REVOKE ALL ON public.orders FROM anon, authenticated;

-- Customers: no public access at all (this also hides the password hashes).
DROP POLICY IF EXISTS "Allow customer registration and login" ON public.customers;
REVOKE ALL ON public.customers FROM anon, authenticated;

ALTER TABLE public.orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.customers ENABLE ROW LEVEL SECURITY;

-- Check: this should return no rows.
SELECT tablename, policyname FROM pg_policies WHERE schemaname = 'public' AND tablename IN ('orders', 'customers');
