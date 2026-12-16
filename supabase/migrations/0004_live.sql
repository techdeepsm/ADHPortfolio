-- ADH Portfolio Hub: real-time updates (16 Dec 2026)
-- live_state: one row per VPS with the latest account figures and open positions, written by the
-- collector about once a second, and pushed to the app over Supabase Realtime.
-- app_viewers: when someone last had the app open. The collector only sends live figures while
-- someone is looking, so the free plan's Realtime allowance is not used up overnight.

create table if not exists public.live_state (
  vps_id text primary key references public.vps_hosts(id) on delete cascade,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.app_viewers (
  user_id uuid primary key references auth.users(id) on delete cascade,
  seen_at timestamptz not null default now()
);

alter table public.live_state enable row level security;
alter table public.app_viewers enable row level security;
revoke all on public.live_state, public.app_viewers from anon, authenticated;
grant select, insert, update, delete on public.live_state, public.app_viewers to service_role;  -- the collector

drop policy if exists read_own on public.live_state;
create policy read_own on public.live_state for select to authenticated using ((select private.is_app_user()));
grant select on public.live_state to authenticated;
-- app_viewers has no policy for app users: only touch_viewer() below and the collector (service key) use it.

-- Called by the app every ~30 s while it is open on screen.
create or replace function public.touch_viewer() returns void
language plpgsql volatile security definer set search_path = '' as $$
begin
  if not private.is_app_user() then
    return;
  end if;
  insert into public.app_viewers (user_id, seen_at) values (auth.uid(), now())
  on conflict (user_id) do update set seen_at = excluded.seen_at;
end $$;
revoke all on function public.touch_viewer() from public, anon;
grant execute on function public.touch_viewer() to authenticated;

-- Send changes to live_state to subscribed apps.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (select 1 from pg_publication_tables
                     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'live_state') then
    execute 'alter publication supabase_realtime add table public.live_state';
  end if;
end $$;
