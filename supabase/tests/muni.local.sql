begin;
do $$
declare
  a uuid := gen_random_uuid();
  b uuid := gen_random_uuid();
  admin_id bigint; owner_id bigint; item bigint; r public.product_promotions; expiry bigint;
begin
  if current_setting('maqueti.test_storage',true) is distinct from 'mock' then raise exception 'mock only'; end if;
  insert into public.profiles(name,email,is_admin) values('Admin',a::text||'@example.invalid',true) returning id into admin_id;
  insert into auth.users(id,email,email_confirmed_at)
    values(a,a::text||'@example.invalid',now()),(b,b::text||'@example.invalid',now());
  select id into strict owner_id from public.profiles where auth_user_id=b;
  perform set_config('request.jwt.claim.sub',b::text,true);
  set local role authenticated;
  insert into public.products(user_id,title,price) values(owner_id,'test',1) returning id into item;

  insert into public.product_promotions(product_id,user_id,promotion_type,duration_hours,price_cents,currency)
    values(item,owner_id,'home',48,2500,'xaf') returning * into r;

  perform set_config('request.jwt.claim.sub',a::text,true);
  r:=public.moderate_promotion(r.id,'approve',r.review_version);
  if public.muni_available() then raise exception 'expected disabled'; end if;
  update public.global_settings set value='{"enabled":true,"minutes":30,"phone":"000000000","beneficiary":"QA"}' where key='muni_manual';
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform public.muni_payment(r.id,'reserve',r.review_version);
  select * into strict r from public.product_promotions where id=r.id;
  perform public.muni_payment(r.id,'report',r.review_version,'000000001','QA-100');
  select * into strict r from public.product_promotions where id=r.id;
  begin
    perform public.muni_payment(r.id,'verify',r.review_version,'000000001','QA-100',2500);
    raise exception 'seller verified';
  exception when others then if sqlerrm not like 'No hay ingreso%' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',a::text,true);
  begin
    perform public.moderate_promotion(r.id,'activate',r.review_version);
    raise exception 'bypass';
  exception when others then if sqlerrm not like 'Verifica el ingreso%' then raise; end if; end;
  begin
    perform public.muni_payment(r.id,'verify',r.review_version,'000000001','QA-100',500);
    raise exception 'wrong amount';
  exception when others then if sqlerrm not like 'El importe%' then raise; end if; end;
  perform public.muni_payment(r.id,'verify',r.review_version,'000000001','QA-100',2500);
  if (public.muni_summary()->>'month')::int<>2500 then raise exception 'total'; end if;
  if not exists(select from public.live_placements('home') where product_id=item) then raise exception 'not active'; end if;
  perform set_config('request.jwt.claim.sub',b::text,true);
  insert into public.products(user_id,title,price) values(owner_id,'second',1) returning id into item;
  insert into public.product_promotions(product_id,user_id,promotion_type,duration_hours,price_cents,currency)
    values(item,owner_id,'home',48,2500,'xaf') returning * into r;
  perform set_config('request.jwt.claim.sub',a::text,true);
  r:=public.moderate_promotion(r.id,'approve',r.review_version);
  perform set_config('request.jwt.claim.sub',b::text,true);
  perform public.muni_payment(r.id,'reserve',r.review_version);
  select * into strict r from public.product_promotions where id=r.id;
  begin
    perform public.muni_payment(r.id,'report',r.review_version,'000000001','qa-100');
    raise exception 'duplicate';
  exception when others then if sqlerrm not like 'Operación ya%' then raise; end if; end;
end $$;
rollback;
