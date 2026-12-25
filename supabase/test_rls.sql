-- Эрхийн шалгалт: бүгд нэг transaction дотор, эцэст нь буцаагдана
do $$
declare a uuid := gen_random_uuid(); b uuid := gen_random_uuid(); n int; t text := '';
begin
  insert into auth.users (id, email, raw_user_meta_data) values (a, 'a@test.invalid', '{"name":"A","role":"admin"}'), (b, 'b@test.invalid', '{}');
  assert (select role from public.profiles where id = a) = 'user', 'бүртгүүлэхдээ admin болсон';
  update public.profiles set role = 'admin' where id = a;
  -- B энгийн хэрэглэгч
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true); set local role authenticated;
  insert into public.state (user_id, key, value) values (b, 'draw.x', '[1]');
  insert into public.state (user_id, key, value) values (b, 'draw.x', '[2]') on conflict (user_id, key) do update set value = excluded.value;
  select count(*) into n from public.profiles; assert n = 1, 'user бусдыг харж байна';
  begin insert into public.state (user_id, key, value) values (a, 'k', '1'); assert false, 'бусдын нэр дээр бичлээ'; exception when insufficient_privilege then t := t || '1'; end;
  begin update public.profiles set role = 'admin' where id = b; assert false, 'өөрөө admin болов'; exception when insufficient_privilege then t := t || '2'; end;
  begin perform public.admin_set(b, 'admin', 'active'); assert false, 'admin_set нээлттэй'; exception when insufficient_privilege then t := t || '3'; end;
  begin perform public.signup_allowed('x'); assert false, 'signup_allowed нээлттэй'; exception when insufficient_privilege then t := t || '4'; end;
  update public.profiles set name = 'Шинэ' where id = b; assert (public.hello()).name = 'Шинэ';
  -- A admin
  perform set_config('request.jwt.claims', json_build_object('sub', a, 'role', 'authenticated')::text, true);
  select count(*) into n from public.profiles where id in (a, b); assert n = 2, 'admin хэрэглэгчээ харахгүй байна';
  select count(*) into n from public.state; assert n = 0, 'admin бусдын зураасыг харж байна';
  begin perform public.admin_set(a, 'user', 'active'); assert false, 'admin өөрийгөө буулгав'; exception when raise_exception then t := t || '5'; end;
  perform public.admin_set(b, 'user', 'blocked');
  -- Хаагдсан B
  perform set_config('request.jwt.claims', json_build_object('sub', b, 'role', 'authenticated')::text, true);
  select count(*) into n from public.state; assert n = 0, 'хаагдсан хүн уншиж байна';
  begin insert into public.state (user_id, key, value) values (b, 'k', '1'); assert false, 'хаагдсан хүн бичлээ'; exception when insufficient_privilege then t := t || '6'; end;
  -- Нэвтрээгүй
  set local role anon; begin select count(*) into n from public.profiles; assert false, 'anon уншлаа'; exception when insufficient_privilege then t := t || '7'; end;
  reset role; raise exception 'БҮГД ЗӨВ % (буцаагдлаа)', t;
end $$;
