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
  begin
    perform public.moderate_promotion(r.id,'approve',r.review_version);
    raise exception 'seller approved';
  exception when others then if sqlerrm <> 'Acceso denegado' then raise; end if; end;
  perform set_config('request.jwt.claim.sub',a::text,true);
  r:=public.moderate_promotion(r.id,'approve',r.review_version);
  if r.payment_status<>'pending' or exists(select from public.live_placements('home')) then raise exception 'early'; end if;
  r:=public.moderate_promotion(r.id,'activate',r.review_version);
  expiry:=r.ends_at;
  set local role anon;
  if not exists(select from public.live_placements('home') where product_id=item) then raise exception 'missing'; end if;
  set local role authenticated;
  r:=public.moderate_promotion(r.id,'pause',r.review_version);
  if exists(select from public.live_placements('home')) then raise exception 'pause'; end if;
  r:=public.moderate_promotion(r.id,'resume',r.review_version);
  if r.ends_at<>expiry then raise exception 'expiry'; end if;
  update public.products set title='changed' where id=item;
  if exists(select from public.live_placements('home')) then raise exception 'changed'; end if;
  insert into public.global_settings(key,value) values('promotion_pricing',
    jsonb_set(public.get_public_promotion_config()->'pricing','{category,priceCents}','625'))
    on conflict(key) do update set value=excluded.value;
  perform set_config('request.jwt.claim.sub',b::text,true);
  insert into public.products(user_id,title,price,category) values(owner_id,'second',1,'Moda') returning id into item;
  insert into public.product_promotions(product_id,user_id,promotion_type,duration_hours,price_cents,currency)
    values(item,owner_id,'category',24,625,'xaf') returning * into r;
  if r.price_cents<>625 or r.currency<>'xaf' then raise exception 'currency'; end if;
  perform set_config('request.jwt.claim.sub',a::text,true);
  r:=public.moderate_promotion(r.id,'approve',r.review_version);
  r:=public.moderate_promotion(r.id,'activate',r.review_version);
  if not exists(select from public.live_placements('category','Moda') where product_id=item)
    or exists(select from public.live_placements('category','Motor'))
    or exists(select from public.live_placements('search')) then raise exception 'placement'; end if;
end $$;
rollback;
