-- ADH Portfolio Hub: database schema v1 (16 Dec 2026)
-- View-only hub for Aztec (MT5) and Neuralith (NinjaTrader -> MT5).
-- The collector on each VPS writes with the service key (bypasses RLS).
-- The website reads with the user's sign-in; only users listed in app_users see data.
-- Supabase grants anon/authenticated everything by default, so this file revokes that first.

create table if not exists public.app_users (
  user_id uuid primary key references auth.users(id) on delete cascade,
  added_at timestamptz not null default now()
);

create table if not exists public.systems (
  id text primary key,                 -- 'aztec', 'neuralith', later others
  name text not null,
  market text,                         -- 'XAUUSD', 'NQ/MNQ'
  color text,
  sort int not null default 0
);

insert into public.systems (id, name, market, sort) values
  ('aztec', 'Aztec', 'XAUUSD', 1),
  ('neuralith', 'Neuralith', 'NQ / MNQ', 2),
  ('other', 'Other / manual', null, 99)
on conflict (id) do nothing;

create table if not exists public.vps_hosts (
  id text primary key,                 -- set in collector config, e.g. 'webyne'
  name text,
  collector_version text,
  last_seen timestamptz
);

create table if not exists public.accounts (
  id text primary key,                 -- '<server>:<login>'
  login text not null,
  server text,
  broker text,
  name text,
  label text,                          -- your own name for it (set in the app)
  kind text check (kind in ('live','demo','prop','paper','contest','unknown')) default 'unknown',  -- your setting
  detected_mode text,                  -- what MT5 reports: demo / contest / real
  currency text,
  leverage int,
  balance numeric,
  equity numeric,
  margin numeric,
  free_margin numeric,
  floating numeric,
  day_start_balance numeric,
  server_gmt_offset_h numeric,
  vps_id text references public.vps_hosts(id),
  terminal_path text,
  connected boolean,
  trade_allowed boolean,
  hidden boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.strategies (
  id text primary key,                 -- '<system>:<key>', e.g. 'aztec:VF1'
  system_id text not null references public.systems(id),
  key text not null,
  name text not null,
  magic bigint,                        -- MT5 magic number used on the accounts
  symbol text,
  status text default 'active',        -- active / shadow / paused / retired
  backtest jsonb,                      -- baseline: trades, win_rate, avg_r, pf, max_dd_pct, period
  notes text,
  updated_at timestamptz not null default now()
);
create unique index if not exists strategies_magic_uq on public.strategies(magic) where magic is not null;

-- What each panel says about a strategy on an account (copied from routing files; read-only mirror)
create table if not exists public.strategy_accounts (
  strategy_id text not null references public.strategies(id) on delete cascade,
  account_id text not null references public.accounts(id) on delete cascade,
  enabled boolean,
  size_mode text,
  size_value numeric,
  updated_at timestamptz not null default now(),
  primary key (strategy_id, account_id)
);

-- Every MT5 deal, exactly as the terminal reports it
create table if not exists public.deals (
  account_id text not null references public.accounts(id) on delete cascade,
  ticket bigint not null,
  order_ticket bigint,
  position_id bigint,
  time_utc timestamptz not null,
  time_server bigint,                  -- raw MT5 server time (seconds)
  type int not null,                   -- 0 buy, 1 sell, 2 balance, 3 credit, ...
  entry int,                           -- 0 in, 1 out, 2 inout, 3 out_by
  magic bigint,
  symbol text,
  volume numeric,
  price numeric,
  commission numeric default 0,
  swap numeric default 0,
  fee numeric default 0,
  profit numeric default 0,
  sl numeric,
  tp numeric,
  reason int,
  comment text,
  inserted_at timestamptz not null default now(),
  primary key (account_id, ticket)
);
create index if not exists deals_pos_idx on public.deals(account_id, position_id);
create index if not exists deals_time_idx on public.deals(time_utc);
create index if not exists deals_magic_idx on public.deals(magic);

create table if not exists public.open_positions (
  account_id text not null references public.accounts(id) on delete cascade,
  ticket bigint not null,
  symbol text,
  type int,                            -- 0 buy, 1 sell
  volume numeric,
  price_open numeric,
  price_current numeric,
  sl numeric,
  tp numeric,
  swap numeric,
  profit numeric,
  magic bigint,
  comment text,
  time_utc timestamptz,
  updated_at timestamptz not null default now(),
  primary key (account_id, ticket)
);

create table if not exists public.account_snapshots (
  account_id text not null references public.accounts(id) on delete cascade,
  ts timestamptz not null,
  balance numeric,
  equity numeric,
  margin numeric,
  floating numeric,
  primary key (account_id, ts)
);

-- Live status files written by the systems (Aztec heartbeat, Neuralith status), stored as-is
create table if not exists public.heartbeats (
  source text primary key,             -- e.g. 'aztec:hb_<login>_<magic>'
  system_id text references public.systems(id),
  vps_id text references public.vps_hosts(id),
  login text,
  magic bigint,
  strategy_key text,
  payload jsonb,
  file_time timestamptz,
  seen_at timestamptz not null default now()
);

-- ---------- Views (run with the reader's rights) ----------

-- One row per closed position: magic and open time from the IN deal, so a manual close still counts for the EA
create or replace view public.closed_trades with (security_invoker = true) as
with d as (
  select * from public.deals where type in (0,1) and position_id is not null and position_id <> 0
), agg as (
  select account_id, position_id,
    min(time_utc) filter (where entry = 0) as open_time,
    max(time_utc) filter (where entry in (1,2,3)) as close_time,
    (array_agg(magic order by time_utc) filter (where entry = 0))[1] as magic,
    (array_agg(symbol order by time_utc))[1] as symbol,
    (array_agg(type order by time_utc) filter (where entry = 0))[1] as side,
    (array_agg(comment order by time_utc) filter (where entry = 0))[1] as comment,
    sum(volume) filter (where entry = 0) as volume,
    sum(price*volume) filter (where entry = 0) / nullif(sum(volume) filter (where entry = 0),0) as entry_price,
    sum(price*volume) filter (where entry in (1,2,3)) / nullif(sum(volume) filter (where entry in (1,2,3)),0) as exit_price,
    (array_agg(sl order by time_utc) filter (where entry = 0))[1] as sl_at_entry,
    sum(profit) as profit, sum(commission) as commission, sum(swap) as swap, sum(fee) as fee,
    sum(volume) filter (where entry in (1,2,3)) as closed_volume
  from d group by account_id, position_id
)
select a.account_id, a.position_id, a.open_time, a.close_time, a.magic, a.symbol,
  case a.side when 0 then 'buy' when 1 then 'sell' end as side,
  a.comment, a.volume, a.entry_price, a.exit_price, a.sl_at_entry,
  a.profit, a.commission, a.swap, a.fee,
  a.profit + a.commission + a.swap + a.fee as net,
  coalesce(s.system_id, 'other') as system_id, s.id as strategy_id, coalesce(s.name, 'Magic ' || a.magic) as strategy_name,
  bal.balance as balance_at_open,
  case when bal.balance > 0 then (a.profit + a.commission + a.swap + a.fee) / bal.balance end as net_pct,
  case when bal.balance > 0 then 50000 * (a.profit + a.commission + a.swap + a.fee) / bal.balance end as net_50k,
  case when bal.balance > 0 then a.volume * 50000 / bal.balance end as lots_50k,
  extract(epoch from (a.close_time - a.open_time)) as hold_seconds
from agg a
left join public.strategies s on s.magic = a.magic
left join lateral (
  select sn.balance from public.account_snapshots sn
  where sn.account_id = a.account_id and sn.ts <= a.open_time
  order by sn.ts desc limit 1
) bal0 on true
left join lateral (
  select coalesce(bal0.balance, (select balance from public.accounts ac where ac.id = a.account_id)) as balance
) bal on true
where a.close_time is not null and a.closed_volume >= a.volume - 1e-9;

-- Daily P&L per account and strategy. Trading day starts 17:00 New York (same as both panels).
create or replace view public.daily_pnl with (security_invoker = true) as
select account_id, system_id, strategy_id, strategy_name,
  ((close_time at time zone 'America/New_York') + interval '7 hours')::date as trade_day,
  count(*) as trades,
  count(*) filter (where net > 0) as wins,
  sum(net) as net,
  sum(net_50k) as net_50k
from public.closed_trades
group by 1,2,3,4,5;

create or replace view public.health with (security_invoker = true) as
select 'vps' as kind, id as name, last_seen, extract(epoch from now() - last_seen) as age_s from public.vps_hosts
union all
select 'account', coalesce(label, name, id), updated_at, extract(epoch from now() - updated_at) from public.accounts where not hidden
union all
select 'heartbeat', source, file_time, extract(epoch from now() - file_time) from public.heartbeats;

-- ---------- Row level security ----------
create or replace function public.is_app_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_users where user_id = auth.uid());
$$;
revoke all on function public.is_app_user() from public, anon;
grant execute on function public.is_app_user() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['app_users','systems','vps_hosts','accounts','strategies','strategy_accounts',
                           'deals','open_positions','account_snapshots','heartbeats'] loop
    execute format('alter table public.%I enable row level security', t);
    execute format('drop policy if exists read_own on public.%I', t);
    execute format('create policy read_own on public.%I for select to authenticated using (public.is_app_user())', t);
    execute format('revoke all on public.%I from anon, authenticated', t);
    execute format('grant select on public.%I to authenticated', t);
  end loop;
end $$;

-- The only things the signed-in user may change from the app: their labels for accounts and strategies
drop policy if exists edit_labels on public.accounts;
create policy edit_labels on public.accounts for update to authenticated using (public.is_app_user()) with check (public.is_app_user());
grant update (label, kind, hidden) on public.accounts to authenticated;
drop policy if exists edit_strategy_text on public.strategies;
create policy edit_strategy_text on public.strategies for update to authenticated using (public.is_app_user()) with check (public.is_app_user());
grant update (name, status, notes) on public.strategies to authenticated;

revoke all on public.closed_trades, public.daily_pnl, public.health from anon, authenticated;
grant select on public.closed_trades, public.daily_pnl, public.health to authenticated;
