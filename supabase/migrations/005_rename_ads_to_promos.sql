-- Rename the "ads" table and storage bucket to "promos".
-- Ad blockers (EasyList rules such as "/ads?id=" and "/ads/…") block browser
-- requests to URLs containing /ads, which broke editing and deleting ads with
-- "TypeError: Failed to fetch" and could hide ad images on the TV.
-- Run once in Supabase → SQL Editor (safe to re-run).

do $$
begin
  if to_regclass('public.ads') is not null and to_regclass('public.promos') is null then
    alter table public.ads rename to promos;
  end if;
end $$;

drop policy if exists "ads: read" on public.promos;
drop policy if exists "ads: admin write" on public.promos;
drop policy if exists "promos: read" on public.promos;
create policy "promos: read" on public.promos for select using (true);
drop policy if exists "promos: admin write" on public.promos;
create policy "promos: admin write" on public.promos
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Renaming keeps the table in the realtime publication; make sure anyway.
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
     where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'promos'
  ) then
    alter publication supabase_realtime add table public.promos;
  end if;
end $$;

-- New storage bucket for promo images / videos.
insert into storage.buckets (id, name, public)
values ('promos', 'promos', true)
on conflict (id) do update set public = true;

drop policy if exists "promos bucket: public read" on storage.objects;
create policy "promos bucket: public read" on storage.objects
  for select using (bucket_id = 'promos');
drop policy if exists "promos bucket: admin insert" on storage.objects;
create policy "promos bucket: admin insert" on storage.objects
  for insert to authenticated with check (bucket_id = 'promos' and public.is_admin());
drop policy if exists "promos bucket: admin update" on storage.objects;
create policy "promos bucket: admin update" on storage.objects
  for update to authenticated using (bucket_id = 'promos' and public.is_admin());
drop policy if exists "promos bucket: admin delete" on storage.objects;
create policy "promos bucket: admin delete" on storage.objects
  for delete to authenticated using (bucket_id = 'promos' and public.is_admin());

-- The old "ads" bucket is no longer used (it was empty). You can delete it
-- from Supabase → Storage if you like.
