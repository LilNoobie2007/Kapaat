-- In-app atelier notifications and Web Push subscriptions (per device).
-- Protected by Row Level Security with explicit authenticated grants.

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  kind text not null check (kind in ('daily_look', 'monsoon', 'laundry', 'dust_off')),
  title text not null,
  body text not null,
  target_tab text not null default 'today' check (target_tab in ('today', 'closet', 'studio', 'trips', 'profile')),
  dedupe_key text not null,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);

create index if not exists notifications_user_created_idx
  on public.notifications (user_id, created_at desc);

create table if not exists public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  endpoint text not null,
  p256dh text not null,
  auth text not null,
  user_agent text,
  updated_at timestamptz not null default now(),
  unique (user_id, endpoint)
);

alter table public.notifications enable row level security;
alter table public.push_subscriptions enable row level security;

drop policy if exists "own_notifications" on public.notifications;
create policy "own_notifications"
  on public.notifications
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

drop policy if exists "own_push_subscriptions" on public.push_subscriptions;
create policy "own_push_subscriptions"
  on public.push_subscriptions
  for all
  to authenticated
  using (user_id = auth.uid())
  with check (user_id = auth.uid());

revoke all on public.notifications from anon;
grant select, insert, update, delete on public.notifications to authenticated;

revoke all on public.push_subscriptions from anon;
grant select, insert, update, delete on public.push_subscriptions to authenticated;

notify pgrst, 'reload schema';