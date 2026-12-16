create index if not exists accounts_vps_idx on public.accounts(vps_id);
create index if not exists heartbeats_system_idx on public.heartbeats(system_id);
create index if not exists heartbeats_vps_idx on public.heartbeats(vps_id);
create index if not exists strategies_system_idx on public.strategies(system_id);
create index if not exists strategy_accounts_account_idx on public.strategy_accounts(account_id);
