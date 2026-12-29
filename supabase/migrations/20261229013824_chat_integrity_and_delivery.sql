-- Profile policies cannot consult themselves recursively. Only look up the caller.
create function private.active_admin()
returns boolean language sql stable security definer set search_path = ''
as $$
  select auth.uid() is not null and exists (
    select 1 from public.profiles
    where auth_user_id = (select auth.uid()) and status = 'active' and is_admin
  )
$$;
revoke all on function private.active_admin() from public, anon, authenticated;
grant execute on function private.active_admin() to authenticated;

alter policy profiles_select_owner_admin on public.profiles
  using (auth_user_id = (select auth.uid()) or (select private.active_admin()));
alter policy profiles_update_owner_admin on public.profiles
  using ((auth_user_id = (select auth.uid()) and status = 'active') or (select private.active_admin()))
  with check ((auth_user_id = (select auth.uid()) and status = 'active') or (select private.active_admin()));

create or replace function public.is_platform_admin()
returns boolean language sql stable security invoker set search_path = ''
as $$
  select exists (
    select 1 from public.profiles
    where auth_user_id = (select auth.uid()) and status = 'active' and is_admin
  )
$$;

-- Supabase's default table grants take precedence over narrower column grants.
revoke update on public.profiles from authenticated, anon;
grant update (name, avatar_url, banner_url, theme_color, status, is_admin, store_subscription_status,
  store_plan, store_subscription_ends_at, store_payments_unlocked) on public.profiles to authenticated;

create function private.prevent_self_lockout()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if old.auth_user_id = auth.uid() and old.is_admin and old.status = 'active'
    and (not new.is_admin or new.status <> 'active') then
    raise exception 'admin_self_lockout' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.prevent_self_lockout() from public, anon, authenticated;
create trigger profiles_prevent_self_lockout before update of is_admin, status on public.profiles
  for each row execute function private.prevent_self_lockout();

-- Users may send a message or acknowledge receipt, never edit its author or contents.
revoke insert, update on public.messages, public.conversations from authenticated, anon;
grant insert (product_id, buyer_id, seller_id) on public.conversations to authenticated;
grant insert (conversation_id, sender_id, text, images, read_by, created_at, updated_at) on public.messages to authenticated;
grant update (read_by) on public.messages to authenticated;
-- Keep existing clients' preview update requests compatible; the policy only permits admins.
grant update (status, last_message, last_message_at, updated_at) on public.conversations to authenticated;
alter policy conversations_update_participant_admin on public.conversations
  using ((select public.is_platform_admin()))
  with check ((select public.is_platform_admin()) and status in ('open', 'archived', 'closed'));

create function private.prepare_message()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if tg_op = 'UPDATE' then
    new.read_by := old.read_by;
    if not (public.current_profile_id() = any(old.read_by)) then
      new.read_by := array_append(old.read_by, public.current_profile_id());
    end if;
    return new;
  end if;
  new.text := btrim(new.text);
  if (new.text = '' and cardinality(new.images) = 0) or cardinality(new.images) > 5
    or exists (
      select 1 from unnest(new.images) i
      where i is null or i not like ('storage://chat-media/' || new.conversation_id || '/' || auth.uid() || '/%')
        or split_part(i, '/', 6) !~ '^[a-f0-9-]+[.](jpg|png|webp)$' or array_length(string_to_array(i, '/'), 1) <> 6
    ) then
    raise exception 'invalid_message' using errcode = '22023';
  end if;
  new.read_by := array[new.sender_id];
  new.created_at := floor(extract(epoch from clock_timestamp()) * 1000)::bigint;
  new.updated_at := new.created_at;
  return new;
end;
$$;
revoke all on function private.prepare_message() from public, anon, authenticated;
create trigger messages_prepare before insert or update of read_by on public.messages
  for each row execute function private.prepare_message();

-- Only this internal trigger can publish a preview on behalf of a participant.
-- Updating the open row in the same transaction also serializes sends with admin closures.
create function private.publish_message_preview()
returns trigger language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is null or new.sender_id is distinct from public.current_profile_id() then
    raise exception 'invalid_sender' using errcode = '42501';
  end if;
  update public.conversations
    set last_message = coalesce(nullif(new.text, ''), 'Imagen adjunta'),
        last_message_at = new.created_at, updated_at = new.created_at
    where id = new.conversation_id and status = 'open' and new.sender_id in (buyer_id, seller_id);
  if not found then
    raise exception 'conversation_not_open' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.publish_message_preview() from public, anon, authenticated;
create trigger messages_publish_preview after insert on public.messages
  for each row execute function private.publish_message_preview();

alter policy chat_media_participant_insert on storage.objects
  with check (bucket_id = 'chat-media'
    and (storage.foldername(name))[2] = (select auth.uid())::text
    and exists (select 1 from public.conversations c
      where c.id::text = (storage.foldername(name))[1] and c.status = 'open'
        and (select public.current_profile_id()) in (c.buyer_id, c.seller_id)));
alter policy chat_media_participant_delete on storage.objects
  using (bucket_id = 'chat-media' and (storage.foldername(name))[2] = (select auth.uid())::text
    and exists (select 1 from public.conversations c
      where c.id::text = (storage.foldername(name))[1]
        and (select public.current_profile_id()) in (c.buyer_id, c.seller_id)));
alter policy chat_media_participant_read on storage.objects
  using (bucket_id = 'chat-media' and exists (select 1 from public.conversations c
    where c.id::text = (storage.foldername(name))[1]
      and (select public.current_profile_id()) in (c.buyer_id, c.seller_id)));

-- Only moderation can approve a promotion or set payment fields.
alter policy promotions_insert_owner on public.product_promotions
  with check (user_id = (select public.current_profile_id()) and status = 'pending_review'
    and payment_status = 'pending' and starts_at is null and ends_at is null
    and exists (select 1 from public.products p
      where p.id = product_promotions.product_id and p.user_id = (select public.current_profile_id())));
alter policy promotions_update_owner_admin on public.product_promotions
  using ((select public.is_platform_admin())) with check ((select public.is_platform_admin()));
create function private.check_product_promotion()
returns trigger language plpgsql set search_path = ''
as $$
begin
  if not public.is_platform_admin() then
    raise exception 'admin_required' using errcode = '42501';
  end if;
  return new;
end;
$$;
revoke all on function private.check_product_promotion() from public, anon, authenticated;
create trigger products_moderate_promotion before update of is_promoted, promotion_type,
  promotion_start, promotion_end, payment_status on public.products
  for each row execute function private.check_product_promotion();
revoke insert, update on public.products from authenticated;
grant insert (title, price, user_id, description, condition, category, subcategory, location,
  image_url, image_urls, stock, sku, status, created_at) on public.products to authenticated;
grant update (title, price, description, condition, category, subcategory, location,
  image_url, image_urls, stock, sku, status, is_promoted, promotion_type,
  promotion_start, promotion_end, payment_status) on public.products to authenticated;
