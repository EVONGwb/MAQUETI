drop function if exists public.admin_update_profile(bigint, jsonb);

create or replace function public.get_public_promotion_config()
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'pricing', coalesce((select s.value from public.global_settings s where s.key = 'promotion_pricing'), '{"home":{"priceCents":499,"durationHours":24,"currency":"eur"},"category":{"priceCents":399,"durationHours":24,"currency":"eur"},"search":{"priceCents":299,"durationHours":24,"currency":"eur"},"boost":{"priceCents":899,"durationHours":168,"currency":"eur"}}'::jsonb),
    'limits', coalesce((select s.value from public.global_settings s where s.key = 'promotion_limits'), '{"home":3,"category":3,"search":3}'::jsonb)
  )
$$;
revoke all on function public.get_public_promotion_config() from public;
grant execute on function public.get_public_promotion_config() to anon, authenticated;

drop policy if exists settings_admin_all on public.global_settings;
drop policy if exists settings_select_safe on public.global_settings;
drop policy if exists settings_admin_insert on public.global_settings;
drop policy if exists settings_admin_update on public.global_settings;
drop policy if exists settings_admin_delete on public.global_settings;
create policy settings_select_safe on public.global_settings
  for select to anon, authenticated
  using (key in ('promotion_pricing', 'promotion_limits') or (select public.is_platform_admin()));
create policy settings_admin_insert on public.global_settings
  for insert to authenticated with check ((select public.is_platform_admin()));
create policy settings_admin_update on public.global_settings
  for update to authenticated using ((select public.is_platform_admin()))
  with check ((select public.is_platform_admin()));
create policy settings_admin_delete on public.global_settings
  for delete to authenticated using ((select public.is_platform_admin()));
grant select on public.global_settings to anon, authenticated;

grant update (name, avatar_url, banner_url, theme_color, status, is_admin, store_subscription_status, store_plan, store_subscription_ends_at, store_payments_unlocked)
  on public.profiles to authenticated;

create or replace function public.guard_profile_admin_fields()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not (select public.is_platform_admin()) then
    new.status := old.status;
    new.is_admin := old.is_admin;
    new.store_subscription_status := old.store_subscription_status;
    new.store_plan := old.store_plan;
    new.store_subscription_ends_at := old.store_subscription_ends_at;
    new.store_payments_unlocked := old.store_payments_unlocked;
  end if;
  new.updated_at := floor(extract(epoch from now()) * 1000)::bigint;
  return new;
end;
$$;
revoke all on function public.guard_profile_admin_fields() from public, anon, authenticated;
drop trigger if exists profiles_guard_admin_fields on public.profiles;
create trigger profiles_guard_admin_fields
  before update on public.profiles
  for each row execute function public.guard_profile_admin_fields();
