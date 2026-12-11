-- ============================================================================
-- MELO — Lock the admins table
-- Run once in Supabase → SQL Editor, AFTER the version with /api/admin/login is live
-- on Vercel and SUPABASE_SERVICE_ROLE_KEY is set there (admin sign-in reads this table
-- with that key, which is not affected by these rules).
--
-- Before: anyone with the public (anon) key could run
--   GET /rest/v1/admins?select=*
-- and read every admin email and password.
-- After: the public key gets no rows and cannot write. Safe to run more than once.
-- ============================================================================

-- 1. Remove the policy that let anyone read admin rows.
DROP POLICY IF EXISTS "Allow admin login verification" ON public.admins;

-- 2. Keep row level security on, with no policies: the public key gets nothing.
ALTER TABLE public.admins ENABLE ROW LEVEL SECURITY;

-- 3. Belt and braces: take away table access from the public roles as well.
REVOKE ALL ON public.admins FROM anon, authenticated;

-- 4. Check: this should list no policies for public.admins.
SELECT policyname FROM pg_policies WHERE schemaname = 'public' AND tablename = 'admins';
