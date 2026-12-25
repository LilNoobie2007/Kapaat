-- =============================================================================
-- Kapaat · Migration 002 · Admin storage health report (Milestone 7)
--
--   One function, `public.admin_storage_report()`, returns per-member item counts and
--   the bytes each member has stored in the private `garments` bucket. It refuses
--   (KAPAAT_NOT_ADMIN) unless the caller's profile has is_admin = true, so the hidden
--   meter in the app's Colophon shows nothing to anyone else.
--
--   SECURITY DEFINER is needed because row level security hides other members' rows
--   from a normal caller; the admin check at the top is what makes that safe.
--   `search_path = ''` and fully qualified names prevent search-path hijacking.
--
-- RUN: Supabase dashboard -> SQL Editor -> paste this file -> Run (after 001).
-- ADMIN: update public.profiles set is_admin = true where id = '<your user id>';
-- =============================================================================
create or replace function public.admin_storage_report()
returns table (
  member_id     uuid,
  member_name   text,
  garment_count bigint,
  outfit_count  bigint,
  wear_count    bigint,
  trip_count    bigint,
  bytes_used    bigint
)
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not exists (
    select 1 from public.profiles p where p.id = (select auth.uid()) and p.is_admin
  ) then
    raise exception 'KAPAAT_NOT_ADMIN';
  end if;

  return query
  select
    p.id,
    coalesce(p.nickname, p.display_name),
    (select count(*) from public.garments g   where g.user_id = p.id),
    (select count(*) from public.outfits o    where o.user_id = p.id),
    (select count(*) from public.wear_logs w  where w.user_id = p.id),
    (select count(*) from public.trips t      where t.user_id = p.id),
    coalesce((
      select sum((obj.metadata ->> 'size')::bigint)
        from storage.objects obj
       where obj.bucket_id = 'garments'
         and (storage.foldername(obj.name))[1] = p.id::text
    ), 0)::bigint
  from public.profiles p
  order by p.created_at;
end $$;

revoke all on function public.admin_storage_report() from public, anon;
grant execute on function public.admin_storage_report() to authenticated;
