-- Grant table privileges required by scripts/send-push.mjs (GitHub Actions push-dispatch).
-- service_role bypasses RLS policies, not missing SQL table grants.
-- Already executed live in Supabase SQL Editor on 2027-01-01; safe to re-run (idempotent).

grant usage on schema public to service_role;
grant select on table public.profiles to service_role;
grant select, delete on table public.push_subscriptions to service_role;
grant select, insert on table public.notifications to service_role;
