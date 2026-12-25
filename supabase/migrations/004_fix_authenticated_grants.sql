-- Explicitly grant table privileges to the `authenticated` role.
-- 001_init.sql relied on default Postgres grants, which are not enabled on newer
-- Supabase projects. Row Level Security still enforces per-user isolation on every table.

grant usage on schema public to authenticated;

-- Profiles: read own row + update only the 4 member-editable columns (`is_admin` stays locked).
revoke all on public.profiles from anon;
revoke all on public.profiles from authenticated;
grant select on public.profiles to authenticated;
grant update (display_name, nickname, tone, onboarded_at) on public.profiles to authenticated;

-- All other RLS-protected tables in `public` (garments, outfits, outfit_items, wear_logs, trips):
-- grant CRUD to `authenticated` so RLS policies govern row access cleanly.
do $$
declare
  t text;
begin
  for t in
    select tablename
    from pg_tables
    where schemaname = 'public'
      and tablename <> 'profiles'
      and rowsecurity = true
  loop
    execute format('revoke all on public.%I from anon', t);
    execute format('grant select, insert, update, delete on public.%I to authenticated', t);
  end loop;
end $$;

grant usage, select on all sequences in schema public to authenticated;

notify pgrst, 'reload schema';