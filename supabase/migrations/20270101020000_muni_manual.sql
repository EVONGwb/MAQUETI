-- Manual reconciliation only. No provider credentials or SMS bodies.
insert into public.global_settings(key,value,updated_at)
values ('muni_manual','{"enabled":false,"phone":"","beneficiary":"","minutes":30}',floor(extract(epoch from now())*1000))
on conflict do nothing;

create table public.muni_orders (
  promotion_id bigint primary key references public.product_promotions(id) on delete cascade,
  reference text not null unique default ('MQ-'||upper(left(replace(gen_random_uuid()::text,'-',''),12))),
  receiver text not null,
  beneficiary text not null,
  amount bigint not null check(amount>0),
  expires_at timestamptz not null,
  state text not null default 'reserved' check(state in ('reserved','reported','correction','verified')),
  sender text, operation text, reported_at timestamptz, verified_at timestamptz,
  reviewer bigint references public.profiles(id) on delete set null,
  feedback text
);
alter table public.muni_orders enable row level security;
revoke all on public.muni_orders from anon,authenticated,public;
grant select on public.muni_orders to authenticated;
create policy muni_read on public.muni_orders for select to authenticated
using ((select public.is_platform_admin()) or exists(
  select from public.product_promotions p where p.id=promotion_id and p.user_id=(select public.current_profile_id())
));
create unique index muni_verified_operation on public.muni_orders(operation) where state='verified';

create function private.muni_capacity(p public.product_promotions) returns void
language plpgsql set search_path='' as $$
declare seats int;
begin
  perform pg_advisory_xact_lock(hashtext(p.promotion_type));
  seats:=coalesce((public.get_public_promotion_config()->'limits'->>p.promotion_type)::int,3);
  if (select count(*) from public.product_promotions x left join public.muni_orders m on m.promotion_id=x.id
      where x.id<>p.id and x.promotion_type=p.promotion_type and (p.promotion_type<>'category' or x.category=p.category)
      and ((x.status='active' and x.ends_at>extract(epoch from now())*1000)
        or (x.status='approved' and (m.state='reported' or (m.state='reserved' and m.expires_at>now())))))>=seats
  then raise exception 'Sin plazas disponibles. No envíes dinero.'; end if;
end $$;

create function private.guard_muni_activation() returns trigger
language plpgsql security definer set search_path='' as $$
begin
  if new.status='active' and old.status<>'active' then
    perform private.muni_capacity(new);
    if exists(select from public.muni_orders where promotion_id=new.id and state<>'verified')
      or (old.status='approved' and new.price_cents>0 and new.currency='xaf'
        and exists(select from public.global_settings where key='muni_manual' and value->>'enabled'='true')
        and not exists(select from public.muni_orders where promotion_id=new.id and state='verified'))
    then raise exception 'Verifica el ingreso de Muni Dinero antes de activar.'; end if;
  end if;
  if new.status in ('rejected','canceled') and exists(select from public.muni_orders
      where promotion_id=new.id and state='reported') then raise exception 'Revisa primero el ingreso comunicado.'; end if;
  return new;
end $$;
create trigger guard_muni_activation before update of status on public.product_promotions
for each row execute function private.guard_muni_activation();

create function public.muni_payment(p_id bigint,p_action text,p_version uuid,
  p_phone text default null,p_operation text default null,p_amount bigint default null,p_reason text default null)
returns void language plpgsql security definer set search_path='' as $$
declare
  p public.product_promotions;
  m public.muni_orders;
  cfg jsonb;
  op text:=upper(trim(p_operation));
  sender_phone text:=regexp_replace(p_phone,'[ +()-]','','g');
  minutes int;
begin
  perform 1 from public.products where id=(select product_id from public.product_promotions where id=p_id)
    and status='published' and coalesce(stock,1)>0 for update;
  if not found then raise exception 'Anuncio no disponible.'; end if;
  select * into p from public.product_promotions where id=p_id for update;
  if not found or p.status<>'approved' or p.review_version is distinct from p_version or p.currency<>'xaf' or p.price_cents<=0
    then raise exception 'Actualiza la promoción antes de continuar.'; end if;
  select * into m from public.muni_orders where promotion_id=p_id for update;
  if p_action in ('reserve','report') then
    if public.current_profile_id() is distinct from p.user_id then raise exception 'Acceso denegado'; end if;
    if p_action='reserve' then
      select value into cfg from public.global_settings where key='muni_manual';
      minutes:=(cfg->>'minutes')::int;
      if cfg->>'enabled' is distinct from 'true' or coalesce(cfg->>'phone','') !~ '^[0-9]{9}$'
        or coalesce(trim(cfg->>'beneficiary'),'')='' or minutes is null or minutes not between 5 and 1440
        then raise exception 'Muni Dinero no disponible. No envíes dinero.'; end if;
      if m.state is not null and (m.state<>'reserved' or m.expires_at>now()) then raise exception 'Ya existe una reserva.'; end if;
      perform private.muni_capacity(p);
      insert into public.muni_orders(promotion_id,receiver,beneficiary,amount,expires_at)
        values(p.id,cfg->>'phone',cfg->>'beneficiary',p.price_cents,now()+make_interval(mins=>minutes))
        on conflict(promotion_id) do update set expires_at=excluded.expires_at,
          receiver=excluded.receiver,beneficiary=excluded.beneficiary,reference=excluded.reference;
    else
      if m.state is null or m.state not in ('reserved','correction') or coalesce(sender_phone,'') !~ '^(240)?[0-9]{9}$'
        or coalesce(op,'') !~ '^[A-Z0-9._/-]{3,64}$' then raise exception 'Revisa el teléfono y la referencia de operación.'; end if;
      if exists(select from public.muni_orders where state='verified' and operation=op) then raise exception 'Operación ya contabilizada.'; end if;
      update public.muni_orders set state='reported',sender=right(sender_phone,9),operation=op,reported_at=now(),feedback=null where promotion_id=p.id;
    end if;
  elsif p_action in ('verify','correct') then
    if public.is_platform_admin() is not true or m.state is distinct from 'reported' then raise exception 'No hay ingreso pendiente de revisión.'; end if;
    if p_action='verify' then
      if m.operation is distinct from op or p_amount is distinct from m.amount or right(sender_phone,9) is distinct from m.sender
        then raise exception 'El importe, teléfono o referencia no coinciden con el aviso.'; end if;
      update public.muni_orders set state='verified',verified_at=now(),reviewer=public.current_profile_id() where promotion_id=p.id;
      perform public.moderate_promotion(p.id,'activate',p_version,'Ingreso Muni Dinero verificado.');
      return;
    end if;
    if nullif(trim(p_reason),'') is null then raise exception 'Indica qué debe corregir el vendedor.'; end if;
    update public.muni_orders set state='correction',feedback=left(trim(p_reason),300) where promotion_id=p.id;
  else raise exception 'Acción desconocida.'; end if;
  update public.product_promotions set review_version=gen_random_uuid(),updated_at=floor(extract(epoch from now())*1000)
    where id=p.id;
exception when unique_violation then raise exception 'Referencia duplicada. Revisa la operación.';
end $$;
revoke all on function public.muni_payment from public,anon;
grant execute on function public.muni_payment to authenticated;
revoke all on function private.guard_muni_activation,private.muni_capacity from public,anon,authenticated;

create function public.muni_available() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select from public.global_settings where key='muni_manual' and value->>'enabled'='true')
$$;
revoke all on function public.muni_available from public,anon;
grant execute on function public.muni_available to authenticated;

create function public.muni_summary() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if public.is_platform_admin() is not true then raise exception 'Acceso denegado'; end if;
  return (select jsonb_build_object('pending',count(*) filter(where state='reported'),
    'month',coalesce(sum(amount) filter(where state='verified' and
      date_trunc('month',verified_at at time zone 'Africa/Malabo')=date_trunc('month',now() at time zone 'Africa/Malabo')),0))
    from public.muni_orders);
end $$;
revoke all on function public.muni_summary from public,anon;
grant execute on function public.muni_summary to authenticated;
