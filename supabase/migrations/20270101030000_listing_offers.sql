alter table public.products add column negotiable boolean not null default true,
  add column reserved boolean not null default false,
  add column offer_input jsonb check (offer_input is null);
grant insert(offer_input),update(offer_input) on public.products to authenticated;
create table private.offer_limits(
 product_id bigint primary key references public.products on delete cascade deferrable initially deferred,
 minimum bigint not null check(minimum between 1 and 9999999999999)
);
-- Consume the seller's private minimum before the public row is stored.
create function private.apply_offer_input() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.offer_input is not null then
   if new.user_id is distinct from public.current_profile_id() then raise exception 'Solo el vendedor puede configurar ofertas.'; end if;
   new.negotiable:=coalesce((new.offer_input->>'enabled')::boolean,true);
   if new.negotiable and new.offer_input->>'minimum' is not null then
     insert into private.offer_limits values(new.id,(new.offer_input->>'minimum')::bigint)
       on conflict(product_id) do update set minimum=excluded.minimum;
   else delete from private.offer_limits where product_id=new.id; end if;
   new.offer_input:=null;
 end if;
 if new.status<>'published' or coalesce(new.stock,1)<1 then new.reserved:=false; end if;
 return new;
end $$;
create trigger apply_offer_input before insert or update on public.products for each row execute function private.apply_offer_input();

create function public.my_offer_limits() returns table(product_id bigint,minimum bigint)
language sql stable security definer set search_path='' as $$
 select l.product_id,l.minimum from private.offer_limits l join public.products p on p.id=l.product_id
 where p.user_id=public.current_profile_id()
$$;

create table public.listing_offers(
 id bigint generated always as identity primary key,
 conversation_id bigint not null references public.conversations on delete cascade,
 product_id bigint not null references public.products on delete cascade,
 sender_id bigint not null references public.profiles on delete cascade,
 recipient_id bigint not null references public.profiles on delete cascade,
 message_id bigint unique references public.messages on delete cascade,
 amount bigint not null check(amount between 1 and 9999999999999),
 note text not null default '' check(length(note)<=300),
 monthly boolean not null,
 counter boolean not null,
 status text not null default 'pending' check(status in ('pending','accepted','rejected','withdrawn','countered','cancelled','expired','reserved')),
 created_at timestamptz not null default now(),
 expires_at timestamptz not null default now()+interval '24 hours'
);
create unique index offer_pending on public.listing_offers(conversation_id) where status='pending';
create index offers_product on public.listing_offers(product_id);
create index offers_sender on public.listing_offers(sender_id,created_at desc);
create index offers_recipient on public.listing_offers(recipient_id,created_at desc);
alter table public.listing_offers enable row level security;
revoke all on public.listing_offers from public,anon,authenticated;
grant select on public.listing_offers to authenticated;
create policy offers_parties on public.listing_offers for select to authenticated
 using ((select public.current_profile_id()) in (sender_id,recipient_id));

create function private.invalidate_offers() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not new.reserved and old.reserved then
   update public.listing_offers set status='accepted' where product_id=new.id and status='reserved';
 end if;
 if new.status<>'published' or coalesce(new.stock,1)<1 or new.reserved or not new.negotiable
   or (old.price,old.category,old.subcategory,old.title) is distinct from (new.price,new.category,new.subcategory,new.title) then
   update public.listing_offers set status='cancelled' where product_id=new.id and status='pending';
 end if;
 return new;
end $$;
create trigger invalidate_offers after update on public.products for each row execute function private.invalidate_offers();

create function public.negotiate(p_product bigint,p_action text,p_offer bigint default null,p_amount bigint default null,p_note text default '')
returns bigint language plpgsql security definer set search_path='' as $$
declare
 me bigint:=public.current_profile_id();
 item public.products;
 c public.conversations;
 o public.listing_offers;
 target bigint;
 mid bigint;
 label text;
begin
 if me is null or not exists(select from public.profiles where id=me and status='active') then raise exception 'Inicia sesión.'; end if;
 select * into item from public.products where id=p_product for update;
 if not found or item.status<>'published' or coalesce(item.stock,1)<1 then raise exception 'Anuncio no disponible.'; end if;
 if p_action='send' then
   if item.user_id=me then raise exception 'No puedes hacerte una oferta.'; end if;
   insert into public.conversations(product_id,buyer_id,seller_id) values(item.id,me,item.user_id) on conflict do nothing;
   select * into strict c from public.conversations where product_id=item.id and buyer_id=me and seller_id=item.user_id for update;
 else
   select * into o from public.listing_offers where id=p_offer and product_id=item.id and me in(sender_id,recipient_id) for update;
   if not found then raise exception 'Oferta no disponible.'; end if;
   select * into strict c from public.conversations where id=o.conversation_id for update;
   if p_action in ('reserve','release') then
     if me<>item.user_id or (p_action='reserve' and (o.status<>'accepted' or item.reserved))
        or (p_action='release' and o.status<>'reserved') then raise exception 'No puedes cambiar esta reserva.'; end if;
   elsif o.status<>'pending' or o.expires_at<=clock_timestamp()
      or (case when p_action='withdraw' then o.sender_id else o.recipient_id end)<>me then
      raise exception 'La oferta ya no está disponible para esta acción.';
   end if;
 end if;
 if c.status<>'open' or c.seller_id<>item.user_id or me not in(c.buyer_id,c.seller_id) then raise exception 'Chat cerrado.'; end if;
 target:=case when me=c.buyer_id then c.seller_id else c.buyer_id end;
 if not exists(select from public.profiles where id=target and status='active') then raise exception 'Cuenta no disponible.'; end if;
 if p_action in ('send','counter') then
   if not item.negotiable or item.reserved then raise exception 'El anuncio no admite ofertas.'; end if;
   if p_amount is null or p_amount not between 1 and 9999999999999 or length(p_note)>300 then raise exception 'Revisa la cantidad y el mensaje.'; end if;
   if me=c.buyer_id and exists(select from private.offer_limits where product_id=item.id and minimum>p_amount)
      then raise exception 'El vendedor no admite esta cantidad. Prueba con una oferta mayor.'; end if;
   if (select count(*) from public.listing_offers where sender_id=me and conversation_id=c.id and created_at>now()-interval '1 minute')>=5 then raise exception 'Espera un minuto antes de enviar otra oferta.'; end if;
   update public.listing_offers set status='expired' where conversation_id=c.id and status='pending' and expires_at<=clock_timestamp();
   if p_action='counter' then
     update public.listing_offers set status='countered' where id=o.id;
   elsif exists(select from public.listing_offers where conversation_id=c.id and status='pending') then
     raise exception 'Ya hay una oferta pendiente. Revísala en el chat.';
   end if;
   insert into public.listing_offers(conversation_id,product_id,sender_id,recipient_id,amount,note,monthly,counter)
   values(c.id,item.id,me,target,p_amount,trim(coalesce(p_note,'')),coalesce(item.category='Inmuebles' and item.subcategory='Viviendas en alquiler',false),p_action='counter') returning * into o;
   label:=case when o.counter then 'Contraoferta' else 'Oferta' end;
 elsif p_action in ('reserve','release') then
   update public.listing_offers set status=case when p_action='reserve' then 'reserved' else 'accepted' end where id=o.id;
   update public.products set reserved=(p_action='reserve') where id=item.id;
   label:=case when p_action='reserve' then 'Producto reservado' else 'Reserva retirada' end;
 elsif p_action in ('accept','reject','withdraw') then
   update public.listing_offers set status=case p_action when 'accept' then 'accepted' when 'reject' then 'rejected' else 'withdrawn' end where id=o.id;
   label:=case p_action when 'accept' then 'Oferta aceptada' when 'reject' then 'Oferta rechazada' else 'Oferta retirada' end;
 else raise exception 'Acción desconocida.'; end if;
 insert into public.messages(conversation_id,sender_id,text) values(c.id,me,label||': '||o.amount||' FCFA'||case when o.monthly then ' / mes' else '' end) returning id into mid;
 if p_action in ('send','counter') then update public.listing_offers set message_id=mid where id=o.id; end if;
 return c.id;
end $$;
revoke all on function public.negotiate,public.my_offer_limits from public,anon;
grant execute on function public.negotiate,public.my_offer_limits to authenticated;
