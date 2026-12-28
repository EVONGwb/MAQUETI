drop function if exists public.get_legacy_password_record(text);

create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile_id bigint;
  v_is_admin boolean;
begin
  if new.email is null or new.email_confirmed_at is null then
    return new;
  end if;

  select p.id, p.is_admin
    into v_profile_id, v_is_admin
  from public.profiles as p
  where lower(p.email) = lower(new.email)
    and (p.auth_user_id is null or p.auth_user_id = new.id)
  limit 1;

  if found then
    update public.profiles
      set auth_user_id = new.id,
          updated_at = floor(extract(epoch from now()) * 1000)::bigint
    where id = v_profile_id;
  else
    select p.id, p.is_admin
      into v_profile_id, v_is_admin
    from public.profiles as p
    where p.auth_user_id = new.id
    limit 1;

    if not found then
      insert into public.profiles (auth_user_id, email, name)
      values (
        new.id,
        lower(new.email),
        coalesce(
          nullif(new.raw_user_meta_data ->> 'name', ''),
          nullif(new.raw_user_meta_data ->> 'full_name', ''),
          nullif(split_part(new.email, '@', 1), ''),
          'Usuario'
        )
      )
      returning id into v_profile_id;
      v_is_admin := false;
    end if;
  end if;

  update auth.users
    set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
      || jsonb_build_object('legacy_id', v_profile_id, 'is_admin', coalesce(v_is_admin, false))
    where id = new.id;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_linked
  after insert or update of email_confirmed_at, email on auth.users
  for each row execute function public.handle_new_auth_user();

create or replace function public.admin_update_profile(p_profile_id bigint, p_patch jsonb)
returns public.profiles
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_profile public.profiles;
begin
  if not (select public.is_platform_admin()) then
    raise exception 'admin_required' using errcode = '42501';
  end if;

  update public.profiles as p
  set name = case when p_patch ? 'name' then coalesce(nullif(p_patch ->> 'name', ''), p.name) else p.name end,
      status = case when p_patch ? 'status' then coalesce(nullif(p_patch ->> 'status', ''), p.status) else p.status end,
      is_admin = case when p_patch ? 'is_admin' then (p_patch ->> 'is_admin')::boolean else p.is_admin end,
      store_subscription_status = case when p_patch ? 'store_subscription_status' then coalesce(nullif(p_patch ->> 'store_subscription_status', ''), 'none') else p.store_subscription_status end,
      store_plan = case when p_patch ? 'store_plan' then nullif(p_patch ->> 'store_plan', '') else p.store_plan end,
      store_subscription_ends_at = case when p_patch ? 'store_subscription_ends_at' then nullif(p_patch ->> 'store_subscription_ends_at', '')::bigint else p.store_subscription_ends_at end,
      store_payments_unlocked = case when p_patch ? 'store_payments_unlocked' then (p_patch ->> 'store_payments_unlocked')::boolean else p.store_payments_unlocked end,
      updated_at = floor(extract(epoch from now()) * 1000)::bigint
  where p.id = p_profile_id
  returning p.* into v_profile;

  if not found then raise exception 'profile_not_found' using errcode = 'P0002'; end if;
  return v_profile;
end;
$$;
revoke all on function public.admin_update_profile(bigint, jsonb) from public, anon;
grant execute on function public.admin_update_profile(bigint, jsonb) to authenticated;
