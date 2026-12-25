-- ЛАА: хэрэглэгч, эрх, хувийн өгөгдөл
create schema if not exists private;                         -- API-аар харагдахгүй туслах функцүүд
revoke all on schema private from public, anon;
grant usage on schema private to authenticated;

-- Хэрэглэгчийн мэдээлэл ба эрх
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  name text not null default '' check (char_length(name) <= 60),
  role text not null default 'user' check (role in ('user','admin')),
  status text not null default 'active' check (status in ('active','blocked')),
  created_at timestamptz not null default now(),
  last_seen timestamptz
);
-- Хэрэглэгч бүрийн зураас, жагсаалт, индикатор, стратеги: түлхүүр ба утга
create table public.state (
  user_id uuid not null references auth.users(id) on delete cascade,
  key text not null check (char_length(key) between 1 and 80),
  value jsonb not null check (octet_length(value::text) <= 300000),
  updated_at timestamptz not null default now(),
  primary key (user_id, key)
);
create index state_changed on public.state (user_id, updated_at);

-- Шинэ бүртгэл бүрт user эрхтэй мөр үүсгэнэ. Admin эрхийг хэзээ ч өөрөө авахгүй
create function private.new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, email, name) values (new.id, coalesce(new.email, ''), left(coalesce(new.raw_user_meta_data->>'name', ''), 60));
  return new;
end $$;
create trigger laa_new_user after insert on auth.users for each row execute function private.new_user();

create function private.is_admin() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = (select auth.uid()) and role = 'admin' and status = 'active') $$;
create function private.is_active() returns boolean language sql stable security definer set search_path = '' as
$$ select exists (select 1 from public.profiles where id = (select auth.uid()) and status = 'active') $$;

-- Цагийг сервер тавина, нэг хүн 3000-аас олон мөр хадгалахгүй
create function private.state_guard() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  new.updated_at := clock_timestamp();
  if tg_op = 'INSERT' and (select count(*) from public.state where user_id = new.user_id) >= 3000 then raise exception 'state_limit'; end if;
  return new;
end $$;
create trigger laa_state_guard before insert or update on public.state for each row execute function private.state_guard();
revoke all on all functions in schema private from public, anon;
grant execute on function private.is_admin(), private.is_active() to authenticated;

-- ЭРХ: хүн зөвхөн өөрийн өгөгдлөө үзэж, өөрчилнө
alter table public.profiles enable row level security;
alter table public.state enable row level security;
revoke all on public.profiles, public.state from anon, authenticated;
grant select on public.profiles to authenticated;
grant update (name) on public.profiles to authenticated;
grant select, insert, update, delete on public.state to authenticated;
create policy "Өөрийгөө эсвэл admin бүгдийг үзнэ" on public.profiles for select to authenticated using (id = (select auth.uid()) or (select private.is_admin()));
create policy "Нэрээ солино" on public.profiles for update to authenticated using (id = (select auth.uid())) with check (id = (select auth.uid()));
create policy "Өөрийн өгөгдөл" on public.state for all to authenticated using (user_id = (select auth.uid()) and (select private.is_active())) with check (user_id = (select auth.uid()) and (select private.is_active()));

-- Admin бусдын эрх, төлөвийг солино. Өөрийнхийгөө солихгүй тул admin-гүй үлдэхгүй
create function public.admin_set(target uuid, new_role text, new_status text) returns void language plpgsql security definer set search_path = '' as $$
begin
  if not private.is_admin() then raise exception 'not_admin' using errcode = '42501'; end if;
  if target = auth.uid() then raise exception 'self'; end if;
  if new_role not in ('user','admin') or new_status not in ('active','blocked') then raise exception 'bad_value'; end if;
  update public.profiles set role = new_role, status = new_status where id = target;
end $$;
-- Сүүлд орсон цагаа тэмдэглэж, өөрийн эрх, төлөвөө авна
create function public.hello() returns public.profiles language sql security definer set search_path = '' as
$$ update public.profiles set last_seen = now() where id = auth.uid() returning * $$;
revoke all on function public.admin_set(uuid, text, text), public.hello() from public, anon;
grant execute on function public.admin_set(uuid, text, text), public.hello() to authenticated;

-- Бүртгэлийн функцийн хязгаар: нэг хаягаас цагт хэдэн удаа. Зөвхөн сервер хандана
create table private.signup_log (ip text not null, at timestamptz not null default now());
create index signup_log_ip on private.signup_log (ip, at);
create function public.signup_allowed(who text) returns boolean language plpgsql security definer set search_path = '' as $$
begin
  perform pg_advisory_xact_lock(7001);
  delete from private.signup_log where at < now() - interval '1 day';
  if (select count(*) from private.signup_log where ip = who and at > now() - interval '1 hour') >= 5 or (select count(*) from private.signup_log) >= 300 then return false; end if;
  insert into private.signup_log (ip) values (who); return true;
end $$;
revoke all on function public.signup_allowed(text) from public, anon, authenticated;
grant execute on function public.signup_allowed(text) to service_role;
