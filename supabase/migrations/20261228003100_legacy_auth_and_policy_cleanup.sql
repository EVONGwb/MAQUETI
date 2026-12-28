create or replace function public.get_legacy_password_record(p_email text)
returns table (profile_id bigint, auth_user_id uuid, password_hash text, profile_name text)
language sql
security definer
stable
set search_path = ''
as $$
  select p.id, p.auth_user_id, c.password_hash, p.name
  from public.profiles as p
  join private.legacy_credentials as c on c.user_id = p.id
  where lower(p.email) = lower(trim(p_email))
    and p.status = 'active'
  limit 1
$$;
revoke all on function public.get_legacy_password_record(text) from public, anon, authenticated;
grant execute on function public.get_legacy_password_record(text) to service_role;

drop policy if exists ads_admin_all on public.ad_campaigns;
create policy ads_admin_insert on public.ad_campaigns
  for insert to authenticated with check ((select public.is_platform_admin()));
create policy ads_admin_update on public.ad_campaigns
  for update to authenticated using ((select public.is_platform_admin()))
  with check ((select public.is_platform_admin()));
create policy ads_admin_delete on public.ad_campaigns
  for delete to authenticated using ((select public.is_platform_admin()));
