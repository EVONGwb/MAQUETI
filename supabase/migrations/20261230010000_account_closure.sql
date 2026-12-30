-- Account closures are hard deletes through Auth Admin, never email matches.
create function public.closure_files(account_id uuid)
returns table(bucket text, object_path text)
language plpgsql security definer set search_path = ''
as $$
declare
  profile_id bigint;
  admin_account boolean;
begin
  select id,is_admin into profile_id,admin_account
    from public.profiles where auth_user_id = account_id;
  if not found then
    raise exception 'missing_linked_profile';
  end if;
  if admin_account or exists (select from public.audit_logs where actor_user_id = profile_id) then
    raise exception 'protected_account';
  end if;

  -- Include both participants' attachments only for threads that will disappear.
  return query
    select o.bucket_id::text,o.name::text from storage.objects o
    where (o.bucket_id in ('store-media','product-images')
           and split_part(o.name,'/',1) = account_id::text)
       or (o.bucket_id = 'chat-media' and (
           split_part(o.name,'/',2) = account_id::text or exists (
             select from public.conversations c
             where c.id::text = split_part(o.name,'/',1)
               and (profile_id in (c.buyer_id,c.seller_id)
                    or exists (select from public.products p
                               where p.id=c.product_id and p.user_id=profile_id)))))
       or (o.bucket_id in ('store-media','product-images','chat-media')
           and o.owner_id = account_id::text)
    order by o.bucket_id,o.name limit 100;
end;
$$;
revoke all on function public.closure_files(uuid) from public,anon,authenticated;
grant execute on function public.closure_files(uuid) to service_role;

create function private.check_account_closure()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  -- Unconfirmed signups may never have had a profile.
  perform 1 from public.profiles where auth_user_id = old.id for update;
  if found and exists (select from public.closure_files(old.id)) then
    raise exception 'remove_account_files_via_storage_first';
  end if;
  return old;
end;
$$;
revoke all on function private.check_account_closure() from public,anon,authenticated;
create trigger check_account_closure before delete on auth.users
  for each row execute function private.check_account_closure();

alter table public.profiles
  drop constraint profiles_auth_user_id_fkey,
  add constraint profiles_auth_user_id_fkey foreign key (auth_user_id)
  references auth.users(id) on delete cascade;
