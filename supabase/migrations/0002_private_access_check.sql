-- Move the access check out of the public API so it can't be called as /rest/v1/rpc/is_app_user.
create schema if not exists private;
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

create or replace function private.is_app_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.app_users where user_id = auth.uid());
$$;
revoke all on function private.is_app_user() from public, anon;
grant execute on function private.is_app_user() to authenticated;

do $$
declare t text;
begin
  foreach t in array array['app_users','systems','vps_hosts','accounts','strategies','strategy_accounts',
                           'deals','open_positions','account_snapshots','heartbeats'] loop
    execute format('drop policy if exists read_own on public.%I', t);
    execute format('create policy read_own on public.%I for select to authenticated using ((select private.is_app_user()))', t);
  end loop;
end $$;

drop policy if exists edit_labels on public.accounts;
create policy edit_labels on public.accounts for update to authenticated
  using ((select private.is_app_user())) with check ((select private.is_app_user()));
drop policy if exists edit_strategy_text on public.strategies;
create policy edit_strategy_text on public.strategies for update to authenticated
  using ((select private.is_app_user())) with check ((select private.is_app_user()));

drop function if exists public.is_app_user();
