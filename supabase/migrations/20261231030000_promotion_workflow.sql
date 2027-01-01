alter table public.product_promotions add column seller_response text,
  add column review_version uuid not null default gen_random_uuid();
alter policy promotions_select_active_owner_admin on public.product_promotions
  using (user_id = (select public.current_profile_id()) or (select public.is_platform_admin()));
revoke update on public.product_promotions from authenticated;

create function private.validate_promotion() returns trigger language plpgsql security definer set search_path='' as $$
declare
  item public.products;
  cfg jsonb := public.get_public_promotion_config();
  plan jsonb := cfg->'pricing'->new.promotion_type;
  stamp bigint := floor(extract(epoch from now())*1000);
begin
  select * into item from public.products where id=new.product_id and user_id=new.user_id for update;
  if not found or item.status <> 'published' or coalesce(item.stock,1)<1 then
    raise exception 'Solo puedes destacar anuncios disponibles.'; end if;
  if new.promotion_type not in ('home','category','search','boost') or plan is null
    or new.duration_hours is distinct from (plan->>'durationHours')::integer
    or new.price_cents is distinct from (plan->>'priceCents')::bigint
    or new.currency not in ('eur','xaf') or new.currency <> coalesce(plan->>'currency','eur') or new.duration_hours<1 or new.price_cents<0
    or coalesce((cfg->'limits'->>new.promotion_type)::integer,3)<1 then
    raise exception 'Tarifa no disponible. Actualiza la página.'; end if;
  if exists(select from public.product_promotions where product_id=item.id and
    (status in ('pending_review','approved') or (status in ('paused','active') and ends_at>stamp))) then
    raise exception 'Este anuncio ya tiene una promoción en curso.'; end if;
  new.category := case when new.promotion_type='category' then item.category end;
  new.created_at:=stamp; new.updated_at:=stamp;
  new.review_version:=gen_random_uuid(); new.seller_response:=null; new.notes:=null;
  return new;
end $$;
create trigger validate_promotion before insert on public.product_promotions
for each row execute function private.validate_promotion();

-- Editing the creative invalidates even a review currently open in another tab.
create function private.review_changed_product() returns trigger language plpgsql security definer set search_path='' as $$
begin
  update public.product_promotions set status='pending_review', review_version=gen_random_uuid(),
    category=case when promotion_type='category' then new.category end,
    seller_response='Anuncio modificado. Requiere otra revisión.',
    updated_at=floor(extract(epoch from now())*1000)
  where product_id=new.id and status in ('pending_review','approved','active','paused')
    and (ends_at is null or ends_at>extract(epoch from now())*1000);
  return new;
end $$;
create trigger review_changed_product after update on public.products for each row
when ((old.title,old.description,old.image_url,old.image_urls,old.category,old.price,old.location,old.condition,old.subcategory)
  is distinct from (new.title,new.description,new.image_url,new.image_urls,new.category,new.price,new.location,new.condition,new.subcategory))
execute function private.review_changed_product();

create function public.moderate_promotion(p_id bigint,p_action text,p_version uuid,p_reason text default null)
returns public.product_promotions language plpgsql security definer set search_path='' as $$
declare
  r public.product_promotions;
  item public.products;
  stamp bigint := floor(extract(epoch from now())*1000);
  seats integer;
begin
  if public.is_platform_admin() is not true then raise exception 'Acceso denegado'; end if;
  select * into item from public.products where id=(select product_id from public.product_promotions where id=p_id) for update;
  select * into r from public.product_promotions where id=p_id for update;
  if not found or r.review_version is distinct from p_version then raise exception 'Actualiza la solicitud antes de continuar.'; end if;
  if p_action in ('approve','activate','resume') and
     (item.status <> 'published' or coalesce(item.stock,1)<1 or item.user_id<>r.user_id or r.ends_at<=stamp) then
    raise exception 'Anuncio no disponible o promoción caducada.'; end if;
  if p_action='approve' and r.status='pending_review' then
    r.status:=case when r.starts_at is null then 'approved' else 'paused' end;
  elsif (p_action='activate' and r.status='approved') or (p_action='resume' and r.status='paused') then
    perform pg_advisory_xact_lock(hashtext(r.promotion_type));
    seats:=coalesce((public.get_public_promotion_config()->'limits'->>r.promotion_type)::int,3);
    if (select count(*) from public.product_promotions where status='active' and ends_at>stamp
       and promotion_type=r.promotion_type and (r.promotion_type<>'category' or category=r.category))>=seats then
      raise exception 'No quedan plazas en esta ubicación.'; end if;
    if p_action='activate' then
      r.starts_at:=stamp; r.ends_at:=stamp+r.duration_hours::bigint*3600000;
      r.payment_status:=case when r.price_cents=0 then 'free' else 'paid' end;
    elsif r.payment_status not in ('paid','free') or r.ends_at is null then raise exception 'Revisa el pago.'; end if;
    r.status:='active';
  elsif p_action='pause' and r.status='active' then r.status:='paused';
  elsif p_action='reject' and r.status='pending_review' and nullif(trim(p_reason),'') is not null then r.status:='rejected';
  elsif p_action='cancel' and r.status in ('pending_review','approved','active','paused') then r.status:='canceled';
  else raise exception 'Acción no válida. Para rechazar indica el motivo.'; end if;
  update public.product_promotions set status=r.status,starts_at=r.starts_at,ends_at=r.ends_at,
    payment_status=r.payment_status,updated_at=stamp,review_version=gen_random_uuid(),
    seller_response=nullif(left(trim(p_reason),500),'') where id=p_id returning * into r;
  return r;
end $$;
revoke all on function public.moderate_promotion from public,anon;
grant execute on function public.moderate_promotion to authenticated;

create function public.live_placements(p_placement text,p_category text default null)
returns table(product_id bigint) language sql stable security definer set search_path='' as $$
  select distinct r.product_id from public.product_promotions r join public.products p on p.id=r.product_id
  join public.profiles u on u.id=p.user_id
  where r.status='active' and r.payment_status in ('paid','free') and r.promotion_type=p_placement
    and (p_placement<>'category' or r.category=p_category)
    and r.starts_at<=extract(epoch from now())*1000 and r.ends_at>extract(epoch from now())*1000
    and p.status='published' and coalesce(p.stock,1)>0 and u.status='active' and p.user_id=r.user_id
$$;
grant execute on function public.live_placements to anon,authenticated;

-- Seed once. Later price changes are made from Administration.
insert into public.global_settings(key,value,updated_at)
values ('promotion_pricing','{"home":{"priceCents":2500,"durationHours":48,"currency":"xaf"},"boost":{"priceCents":1000,"durationHours":24,"currency":"xaf"},"category":{"priceCents":500,"durationHours":24,"currency":"xaf"},"search":{"priceCents":750,"durationHours":24,"currency":"xaf"}}'::jsonb,
        floor(extract(epoch from now())*1000)::bigint)
on conflict (key) do update set value=excluded.value, updated_at=excluded.updated_at;
