-- =============================================================================
-- Kapaat · 001_init.sql
-- Schema, invite-only gate, row level security and storage guardrails.
--
-- HOW TO APPLY: Supabase dashboard > SQL Editor > paste this file > Run
-- (or `supabase db push` with the CLI). Run it once, on a fresh project.
--
-- WHAT IT CREATES
--   6 app tables in `public`: profiles, garments, outfits, outfit_items,
--   wear_logs, trips. Every row belongs to one user and RLS lets that user
--   see and change only their own rows.
--
--   1 private table `private.invites` (not one of the 6; the `private` schema
--   is never exposed through the API) holding invitation codes.
--
--   INVITE-ONLY GATE: an AFTER INSERT trigger on auth.users rejects any sign-up
--   unless it carries a valid, unused invite code (optionally bound to one
--   email, which is the "email allowlist") and fewer than 7 members exist.
--   A rejected sign-up rolls back, so strangers never get an account or any
--   storage. Members still sign in later with a plain email code.
--
--   STORAGE: private `garments` bucket, max 300 KB per file, image/webp only,
--   each user confined to their own `<user_id>/...` folder.
--
-- INVITING SOMEONE (SQL Editor, runs as the project owner):
--   select private.mint_invite();                       -- open code
--   select private.mint_invite('friend@example.com');   -- only that email
--   Send the returned code (e.g. KPT-1A2B3-C4D5E) to the person.
-- MAKING YOURSELF ADMIN (used by Milestone 7):
--   update public.profiles set is_admin = true where id = '<your user id>';
-- =============================================================================

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- -----------------------------------------------------------------------------
-- Shared helpers
-- -----------------------------------------------------------------------------

-- Hard cap on members, owner included. Change here if the circle grows.
create function private.max_members() returns int
  language sql immutable
  as $$ select 7 $$;

-- Keeps `updated_at` honest without trusting the client.
create function private.touch_updated_at() returns trigger
  language plpgsql
  set search_path = ''
  as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- -----------------------------------------------------------------------------
-- Invitations (private schema; only reachable through the functions below)
-- -----------------------------------------------------------------------------

create table private.invites (
  -- Stored normalised: upper-case letters and digits only, no dashes.
  code        text primary key check (code ~ '^[A-Z0-9]{8,32}$'),
  -- When set, only this (lower-case) email may redeem the code.
  email       text check (email is null or email = lower(email)),
  note        text,
  -- `redeemed_at` is the source of truth: deleting a member must NOT revive their code.
  redeemed_by uuid references auth.users (id) on delete set null,
  redeemed_at timestamptz,
  created_at  timestamptz not null default now()
);
alter table private.invites enable row level security; -- no policies: API roles get nothing

-- Creates an invitation and returns it in display form, e.g. KPT-1A2B3-C4D5E.
create function private.mint_invite(p_email text default null, p_note text default null)
  returns text
  language plpgsql
  set search_path = ''
  as $$
declare
  v_code text := 'KPT' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
begin
  insert into private.invites (code, email, note)
  values (v_code, nullif(lower(trim(p_email)), ''), p_note);
  return substr(v_code, 1, 3) || '-' || substr(v_code, 4, 5) || '-' || substr(v_code, 9, 5);
end $$;

-- Lets the onboarding screen say "that code isn't valid" BEFORE an email is sent.
-- Returns only true/false, so it reveals nothing about other invitations.
-- Codes carry 40 bits of randomness, which makes guessing impractical.
create function public.check_invite(p_code text, p_email text)
  returns boolean
  language sql stable security definer
  set search_path = ''
  as $$
  select exists (
           select 1
           from private.invites i
           where i.code = upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'))
             and i.redeemed_at is null
             and (i.email is null or i.email = lower(trim(coalesce(p_email, ''))))
         )
         and (select count(*) from auth.users) < private.max_members();
$$;
revoke execute on function public.check_invite(text, text) from public;
grant execute on function public.check_invite(text, text) to anon, authenticated;

-- -----------------------------------------------------------------------------
-- Tables
-- -----------------------------------------------------------------------------

-- One row per member, created by the sign-up trigger (never by the client).
create table public.profiles (
  id           uuid primary key references auth.users (id) on delete cascade,
  display_name text check (char_length(display_name) between 1 and 60),
  nickname     text check (char_length(nickname) between 1 and 30),
  -- Language and tone chosen in onboarding step 3.
  tone         text not null default 'editorial_en'
                 check (tone in ('editorial_en', 'mumbai_hinglish', 'clean_hindi')),
  is_admin     boolean not null default false,
  onboarded_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

create table public.garments (
  id                 uuid primary key default gen_random_uuid(),
  user_id            uuid not null references public.profiles (id) on delete cascade,
  category           text not null check (category in (
                       'kurta', 'kurti', 'palazzo', 'saree', 'blouse', 'lehenga', 'dupatta',
                       'co_ord_set', 'overshirt', 'shirt', 't_shirt', 'jeans', 'chinos',
                       'trousers', 'dress', 'jacket', 'sneakers', 'loafers', 'kolhapuris',
                       'juttis', 'sandals')),
  fabric             text check (fabric in ('cotton', 'linen', 'silk', 'denim', 'synthetic', 'wool')),
  fabric_weight      text check (fabric_weight in ('light', 'medium', 'heavy')),
  -- Colour DNA from the on-device K-Means pass (Milestone 3).
  dominant_hex       text not null check (dominant_hex ~ '^#[0-9A-Fa-f]{6}$'),
  accent_hex         text check (accent_hex ~ '^#[0-9A-Fa-f]{6}$'),
  occasion_tags      text[] not null default '{}',
  purchase_price_inr numeric(10, 2) check (purchase_price_inr >= 0),
  -- Laundry basket: true while the piece is "In Wash".
  in_wash            boolean not null default false,
  -- Storage object paths; they must live inside the owner's own folder.
  cutout_path        text not null check (cutout_path like user_id::text || '/%'),
  thumb_path         text not null check (thumb_path like user_id::text || '/%'),
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now(),
  -- Lets child tables prove a garment and its owner match (see composite foreign keys).
  unique (id, user_id)
);

create table public.outfits (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  name       text,
  occasion   text,
  -- Weather the look was styled for (temperature, humidity, rain chance).
  weather    jsonb,
  is_saved   boolean not null default false,
  created_at timestamptz not null default now(),
  unique (id, user_id)
);

-- Garments that make up an outfit. Composite foreign keys make it impossible to
-- link another member's garment or outfit, even with a hand-crafted request.
create table public.outfit_items (
  outfit_id  uuid not null,
  garment_id uuid not null,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  position   smallint not null default 0,
  primary key (outfit_id, garment_id),
  foreign key (outfit_id, user_id) references public.outfits (id, user_id) on delete cascade,
  foreign key (garment_id, user_id) references public.garments (id, user_id) on delete cascade
);

-- One row per garment per day worn. Drives freshness, Repeat Guard and cost-per-wear.
create table public.wear_logs (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  garment_id   uuid not null,
  outfit_id    uuid,
  -- "Today" is Mumbai's today, whatever time zone the server runs in.
  worn_on      date not null default ((now() at time zone 'Asia/Kolkata')::date),
  social_group text check (social_group in ('college_gang', 'office', 'family', 'date')),
  created_at   timestamptz not null default now(),
  foreign key (garment_id, user_id) references public.garments (id, user_id) on delete cascade,
  -- Deleting an outfit keeps the wear history and only forgets which outfit it was.
  foreign key (outfit_id, user_id) references public.outfits (id, user_id) on delete set null (outfit_id)
);

create table public.trips (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  city       text not null,
  latitude   numeric(8, 5),
  longitude  numeric(8, 5),
  start_date date not null,
  end_date   date not null,
  forecast   jsonb,
  capsule    jsonb,
  checklist  jsonb not null default '[]'::jsonb,
  created_at timestamptz not null default now(),
  check (end_date >= start_date)
);

-- -----------------------------------------------------------------------------
-- Indexes (named for the screens that need them)
-- -----------------------------------------------------------------------------
create index garments_user_category_idx on public.garments (user_id, category);
create index garments_in_wash_idx       on public.garments (user_id) where in_wash;
create index outfits_user_created_idx   on public.outfits (user_id, created_at desc);
create index outfit_items_garment_idx   on public.outfit_items (garment_id);
create index wear_logs_user_day_idx     on public.wear_logs (user_id, worn_on desc);
create index wear_logs_garment_day_idx  on public.wear_logs (garment_id, worn_on desc);
create index trips_user_start_idx       on public.trips (user_id, start_date);

create trigger profiles_touch before update on public.profiles
  for each row execute function private.touch_updated_at();
create trigger garments_touch before update on public.garments
  for each row execute function private.touch_updated_at();

-- -----------------------------------------------------------------------------
-- Invite-only gate: runs inside the sign-up transaction
-- -----------------------------------------------------------------------------
create function private.handle_new_user() returns trigger
  language plpgsql security definer
  set search_path = ''
  as $$
declare
  v_code   text;
  v_invite private.invites%rowtype;
begin
  -- The invite code travels in the sign-up metadata (client-supplied, so verified here).
  v_code := upper(regexp_replace(coalesce(new.raw_user_meta_data ->> 'invite_code', ''),
                                 '[^A-Za-z0-9]', '', 'g'));

  if (select count(*) from auth.users where id <> new.id) >= private.max_members() then
    raise exception 'KAPAAT_ATELIER_FULL';
  end if;

  -- FOR UPDATE: two people racing for the same code cannot both win.
  select * into v_invite from private.invites where code = v_code for update;
  if not found
     or v_invite.redeemed_at is not null
     or (v_invite.email is not null and v_invite.email <> lower(coalesce(new.email, ''))) then
    raise exception 'KAPAAT_INVITE_INVALID';
  end if;

  update private.invites
     set redeemed_by = new.id, redeemed_at = now()
   where code = v_code;

  insert into public.profiles (id) values (new.id);
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function private.handle_new_user();

-- -----------------------------------------------------------------------------
-- Row level security: members only ever touch their own rows
-- -----------------------------------------------------------------------------
alter table public.profiles enable row level security;
create policy profiles_select_own on public.profiles
  for select to authenticated using (id = (select auth.uid()));
create policy profiles_update_own on public.profiles
  for update to authenticated
  using (id = (select auth.uid())) with check (id = (select auth.uid()));

-- Profiles are created by the trigger only, and `is_admin` can never be self-granted:
-- members may update just these four columns.
revoke all on public.profiles from anon;
revoke insert, delete, update on public.profiles from authenticated;
grant update (display_name, nickname, tone, onboarded_at) on public.profiles to authenticated;

-- The five data tables share one rule: user_id must equal the caller, for reads and writes.
do $$
declare
  t text;
begin
  foreach t in array array['garments', 'outfits', 'outfit_items', 'wear_logs', 'trips'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format(
      'create policy %I on public.%I for all to authenticated '
      'using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()))',
      t || '_owner_all', t);
    execute format('revoke all on public.%I from anon', t);
  end loop;
end $$;

-- -----------------------------------------------------------------------------
-- Storage guardrails: private bucket, 300 KB, WebP only, one folder per member
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('garments', 'garments', false, 307200, array['image/webp'])
on conflict (id) do update
  set public = false,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

-- Object paths look like `<user_id>/cutouts/<garment_id>.webp`; the first folder
-- must be the caller's own id. The app aims for ~100 KB cutouts and ~15 KB thumbnails;
-- 300 KB is the server-side ceiling.
create policy garments_objects_select on storage.objects
  for select to authenticated
  using (bucket_id = 'garments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy garments_objects_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'garments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy garments_objects_update on storage.objects
  for update to authenticated
  using (bucket_id = 'garments' and (storage.foldername(name))[1] = (select auth.uid())::text)
  with check (bucket_id = 'garments' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy garments_objects_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'garments' and (storage.foldername(name))[1] = (select auth.uid())::text);
