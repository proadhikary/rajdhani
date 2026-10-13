-- =====================================================================
-- Rajdhani Order Display — database schema
-- Run this whole file once in Supabase → SQL Editor → New query → Run.
-- Safe to re-run: every statement is idempotent.
-- =====================================================================

-- ---------- Staff profiles ------------------------------------------
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  name        text not null,
  phone       text not null unique,
  role        text not null check (role in ('admin', 'cashier', 'handler')),
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- Role of the signed-in user (null for anon / deactivated staff).
create or replace function public.my_role()
returns text
language sql stable security definer set search_path = public
as $$
  select role from public.profiles where id = auth.uid() and active
$$;

create or replace function public.is_staff()
returns boolean
language sql stable security definer set search_path = public
as $$ select public.my_role() is not null $$;

create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = public
as $$ select coalesce(public.my_role() = 'admin', false) $$;

-- ---------- Orders --------------------------------------------------
create table if not exists public.orders (
  id            bigint generated always as identity primary key,
  order_no      integer not null check (order_no > 0 and order_no < 100000),
  status        text not null default 'queued'
                check (status in ('queued', 'preparing', 'ready', 'served', 'cancelled')),
  business_date date not null default (now() at time zone 'Asia/Kolkata')::date,
  created_by    uuid default auth.uid() references auth.users (id) on delete set null,
  created_at    timestamptz not null default now(),
  preparing_at  timestamptz,
  ready_at      timestamptz,
  served_at     timestamptz,
  cancelled_at  timestamptz,
  called_at     timestamptz,           -- last time the number was announced
  call_count    integer not null default 0,
  updated_at    timestamptz not null default now()
);

-- A number can only be "live" once at a time (Petpooja numbers repeat daily).
create unique index if not exists orders_live_no_uniq
  on public.orders (order_no) where status in ('queued', 'preparing', 'ready');
create index if not exists orders_created_at_idx on public.orders (created_at desc);
create index if not exists orders_business_date_idx on public.orders (business_date);

-- Stamp the lifecycle timestamps automatically.
create or replace function public.orders_stamp()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  if tg_op = 'INSERT' or new.status is distinct from old.status then
    case new.status
      when 'preparing' then new.preparing_at := coalesce(new.preparing_at, now());
      when 'ready'     then new.ready_at := now(); new.called_at := now();
                            new.call_count := coalesce(new.call_count, 0) + 1;
      when 'served'    then new.served_at := now();
      when 'cancelled' then new.cancelled_at := now();
      else null;
    end case;
    -- Moving backwards clears the later stamps so timings stay honest.
    if new.status in ('queued') then
      new.preparing_at := null; new.ready_at := null;
    elsif new.status = 'preparing' then
      new.ready_at := null;
    end if;
  end if;
  return new;
end
$$;

drop trigger if exists orders_stamp on public.orders;
create trigger orders_stamp before insert or update on public.orders
  for each row execute function public.orders_stamp();

-- If yesterday's order with the same number was never closed, close it so
-- today's number can be entered (orders older than 8h are considered stale).
create or replace function public.orders_close_stale()
returns trigger
language plpgsql security definer set search_path = public
as $$
begin
  update public.orders
     set status = 'served'
   where order_no = new.order_no
     and status in ('queued', 'preparing', 'ready')
     and created_at < now() - interval '8 hours';
  return new;
end
$$;

drop trigger if exists orders_close_stale on public.orders;
create trigger orders_close_stale before insert on public.orders
  for each row execute function public.orders_close_stale();

-- Re-announce a ready order on the TV ("call again").
create or replace function public.call_order(p_id bigint)
returns void
language plpgsql security definer set search_path = public
as $$
begin
  if not public.is_staff() then raise exception 'not allowed'; end if;
  update public.orders
     set called_at = now(), call_count = call_count + 1
   where id = p_id and status = 'ready';
end
$$;

-- Admin: close every live order (end of day).
create or replace function public.close_day()
returns integer
language plpgsql security definer set search_path = public
as $$
declare n integer;
begin
  if not public.is_admin() then raise exception 'not allowed'; end if;
  update public.orders set status = 'served'
   where status in ('queued', 'preparing', 'ready');
  get diagnostics n = row_count;
  return n;
end
$$;

-- ---------- Settings (single row) -----------------------------------
create table if not exists public.settings (
  id                    integer primary key default 1 check (id = 1),
  store_name            text not null default 'Rajdhani',
  tagline               text not null default 'Chatkare Food · IIT Delhi',
  ticker                text not null default 'Please collect your order from the counter when your number appears under READY.',
  announce_enabled      boolean not null default true,
  announce_template     text not null default 'Order number {n}, your order is ready. Please collect from the counter.',
  announce_lang         text not null default 'en-IN',
  announce_repeat       integer not null default 1 check (announce_repeat between 1 and 5),
  ready_display_minutes integer not null default 20 check (ready_display_minutes between 0 and 240),
  quick_buttons         integer not null default 6 check (quick_buttons between 2 and 12),
  voice_engine          text    not null default 'sarvam' check (voice_engine in ('sarvam', 'browser')),
  announce_hindi        boolean not null default true,
  announce_template_hi  text    not null default 'ऑर्डर नंबर {n}, आपका ऑर्डर तैयार है। कृपया काउंटर से ले लें।',
  sarvam_speaker_en     text    not null default 'ritu_hi_ads_informal',
  sarvam_speaker_hi     text    not null default 'ritu_hi_ads_informal',
  sarvam_model          text    not null default 'bulbul:v4-flash',
  sarvam_pace           numeric not null default 1 check (sarvam_pace between 0.5 and 2),
  updated_at            timestamptz not null default now()
);
insert into public.settings (id) values (1) on conflict do nothing;

-- ---------- Advertisements -------------------------------------------
create table if not exists public.ads (
  id          bigint generated always as identity primary key,
  kind        text not null default 'image' check (kind in ('image', 'video', 'text')),
  title       text not null default '',
  body        text not null default '',
  media_url   text,
  duration_s  integer not null default 10 check (duration_s between 3 and 300),
  sort        integer not null default 0,
  active      boolean not null default true,
  created_at  timestamptz not null default now()
);

-- ---------- Row Level Security ---------------------------------------
alter table public.profiles enable row level security;
alter table public.orders   enable row level security;
alter table public.settings enable row level security;
alter table public.ads      enable row level security;

drop policy if exists "profiles: staff read" on public.profiles;
create policy "profiles: staff read" on public.profiles
  for select to authenticated using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles: admin write" on public.profiles;
create policy "profiles: admin write" on public.profiles
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Public (TV + QR page) may see only recent orders; staff see everything.
drop policy if exists "orders: public recent" on public.orders;
create policy "orders: public recent" on public.orders
  for select to anon using (created_at > now() - interval '16 hours');

drop policy if exists "orders: staff read" on public.orders;
create policy "orders: staff read" on public.orders
  for select to authenticated using (public.is_staff() or created_at > now() - interval '16 hours');

drop policy if exists "orders: staff insert" on public.orders;
create policy "orders: staff insert" on public.orders
  for insert to authenticated with check (public.is_staff());

drop policy if exists "orders: staff update" on public.orders;
create policy "orders: staff update" on public.orders
  for update to authenticated using (public.is_staff()) with check (public.is_staff());

drop policy if exists "orders: admin delete" on public.orders;
create policy "orders: admin delete" on public.orders
  for delete to authenticated using (public.is_admin());

drop policy if exists "settings: read" on public.settings;
create policy "settings: read" on public.settings for select using (true);
drop policy if exists "settings: admin update" on public.settings;
create policy "settings: admin update" on public.settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

drop policy if exists "ads: read" on public.ads;
create policy "ads: read" on public.ads for select using (true);
drop policy if exists "ads: admin write" on public.ads;
create policy "ads: admin write" on public.ads
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

grant execute on function public.call_order(bigint) to authenticated;
grant execute on function public.close_day() to authenticated;

-- ---------- Realtime --------------------------------------------------
alter table public.orders replica identity full;
do $$
declare t text;
begin
  foreach t in array array['orders', 'settings', 'ads'] loop
    if not exists (
      select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t
    ) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;

-- ---------- Storage bucket for ad images / videos --------------------
insert into storage.buckets (id, name, public)
values ('ads', 'ads', true)
on conflict (id) do update set public = true;

drop policy if exists "ads bucket: public read" on storage.objects;
create policy "ads bucket: public read" on storage.objects
  for select using (bucket_id = 'ads');
drop policy if exists "ads bucket: admin insert" on storage.objects;
create policy "ads bucket: admin insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'ads' and public.is_admin());
drop policy if exists "ads bucket: admin update" on storage.objects;
create policy "ads bucket: admin update" on storage.objects
  for update to authenticated using (bucket_id = 'ads' and public.is_admin());
drop policy if exists "ads bucket: admin delete" on storage.objects;
create policy "ads bucket: admin delete" on storage.objects
  for delete to authenticated using (bucket_id = 'ads' and public.is_admin());
