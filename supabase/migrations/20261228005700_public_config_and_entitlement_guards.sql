create or replace function public.current_profile_id()
returns bigint
language sql
stable
set search_path = ''
as $$
  select p.id
  from public.profiles as p
  where p.auth_user_id = (select auth.uid())
    and p.status = 'active'
  limit 1
$$;

create or replace function public.get_public_promotion_config()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'pricing', coalesce((select s.value from public.global_settings s where s.key = 'promotion_pricing'), '{"home":{"priceCents":499,"durationHours":24,"currency":"eur"},"category":{"priceCents":399,"durationHours":24,"currency":"eur"},"search":{"priceCents":299,"durationHours":24,"currency":"eur"},"boost":{"priceCents":899,"durationHours":168,"currency":"eur"}}'::jsonb),
    'limits', coalesce((select s.value from public.global_settings s where s.key = 'promotion_limits'), '{"home":3,"category":3,"search":3}'::jsonb)
  )
$$;
revoke all on function public.get_public_promotion_config() from public;
grant execute on function public.get_public_promotion_config() to anon, authenticated;

create or replace function public.guard_product_entitlement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_subscription text;
  v_count bigint;
begin
  if (select public.is_platform_admin()) then return new; end if;

  select p.store_subscription_status into v_subscription
  from public.profiles p where p.id = new.user_id and p.status = 'active'
  for update;
  if not found then raise exception 'profile_not_active' using errcode = '42501'; end if;

  if v_subscription = 'active' then return new; end if;
  select count(*) into v_count from public.products p
    where p.user_id = new.user_id and p.status <> 'archived' and p.id is distinct from new.id;
  if v_count >= 10 then raise exception 'product_limit_reached' using errcode = 'P0001'; end if;
  return new;
end;
$$;
revoke all on function public.guard_product_entitlement() from public, anon, authenticated;
drop trigger if exists products_entitlement_guard on public.products;
create trigger products_entitlement_guard
  before insert or update of status on public.products
  for each row execute function public.guard_product_entitlement();

create or replace function public.guard_store_entitlement()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if (select public.is_platform_admin()) then return new; end if;
  if not exists (
    select 1 from public.profiles p
    where p.id = new.owner_id and p.status = 'active' and p.store_subscription_status = 'active'
  ) then
    raise exception 'store_subscription_required' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function public.guard_store_entitlement() from public, anon, authenticated;
drop trigger if exists stores_entitlement_guard on public.stores;
create trigger stores_entitlement_guard
  before insert or update on public.stores
  for each row execute function public.guard_store_entitlement();

create or replace function public.sync_auth_admin_claim()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.is_admin is distinct from old.is_admin and new.auth_user_id is not null then
    update auth.users
      set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
        || jsonb_build_object('legacy_id', new.id, 'is_admin', new.is_admin)
      where id = new.auth_user_id;
  end if;
  return new;
end;
$$;
revoke all on function public.sync_auth_admin_claim() from public, anon, authenticated;
drop trigger if exists profiles_sync_auth_admin_claim on public.profiles;
create trigger profiles_sync_auth_admin_claim
  after update of is_admin on public.profiles
  for each row execute function public.sync_auth_admin_claim();
