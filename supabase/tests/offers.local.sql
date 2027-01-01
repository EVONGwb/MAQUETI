begin;
do $$
declare
  c uuid:=gen_random_uuid(); oid bigint; a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  admin_id bigint; owner_id bigint; item bigint; r public.product_promotions; expiry bigint;
begin
  if current_setting('maqueti.test_storage',true) is distinct from 'mock' then raise exception 'mock only'; end if;
  insert into public.profiles(name,email,is_admin) values('Admin',a::text||'@example.invalid',true) returning id into admin_id;
  insert into auth.users(id,email,email_confirmed_at)
    values(c,c::text||'@example.invalid',now()),(a,a::text||'@example.invalid',now()),(b,b::text||'@example.invalid',now());
  select id into strict owner_id from public.profiles where auth_user_id=b;
  perform set_config('request.jwt.claim.sub',b::text,true);
  set local role authenticated;
  insert into public.products(user_id,title,price) values(owner_id,'test',1) returning id into item;

 update public.products set offer_input='{"minimum":30000}' where id=item;
 if not exists(select from public.my_offer_limits() where minimum=30000) then raise exception 'missing limit'; end if;
 perform set_config('request.jwt.claim.sub',c::text,true);
 if exists(select from public.my_offer_limits()) then raise exception 'limit leaked'; end if;
 begin
 perform public.negotiate(item,'send',null,100);
 raise exception 'minimum bypassed';
 exception when others then if sqlerrm not like 'El vendedor%' then raise; end if; end;
 perform public.negotiate(item,'send',null,42000);
 select id into strict oid from public.listing_offers where product_id=item;
 begin
 perform public.negotiate(item,'accept',oid);
 raise exception 'self acceptance';
 exception when others then if sqlerrm not like 'La oferta%' then raise; end if; end;
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform public.negotiate(item,'counter',oid,45000);
 select id into strict oid from public.listing_offers where product_id=item and status='pending';
 perform set_config('request.jwt.claim.sub',c::text,true);
 perform public.negotiate(item,'accept',oid);
 perform set_config('request.jwt.claim.sub',b::text,true);
 perform public.negotiate(item,'reserve',oid);
 if not exists(select from public.products where id=item and reserved) then raise exception 'not reserved'; end if;
 perform public.negotiate(item,'release',oid);
 perform set_config('request.jwt.claim.sub',c::text,true);
 perform public.negotiate(item,'send',null,60000);
 select id into strict oid from public.listing_offers where status='pending';
 perform public.negotiate(item,'withdraw',oid);
 perform public.negotiate(item,'send',null,65000);
 perform set_config('request.jwt.claim.sub',b::text,true);
 select id into strict oid from public.listing_offers where status='pending';
 perform public.negotiate(item,'reject',oid);
 perform set_config('request.jwt.claim.sub',c::text,true);
 perform public.negotiate(item,'send',null,66000);
 perform set_config('request.jwt.claim.sub',b::text,true);
 update public.products set stock=0 where id=item;
 if exists(select from public.listing_offers where status='pending') then raise exception 'unavailable'; end if;
end $$;
rollback;
