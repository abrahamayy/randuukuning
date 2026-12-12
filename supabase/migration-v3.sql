-- Jalankan di Supabase > SQL Editor (sekali saja, setelah migration-v2.sql)

-- Tabel kecil untuk logo dan foto Kepala Dusun
create table if not exists public.situs (
  key text primary key,
  foto_path text
);

alter table public.situs enable row level security;

drop policy if exists "situs publik baca" on public.situs;
create policy "situs publik baca" on public.situs for select using (true);

drop policy if exists "situs admin kelola" on public.situs;
create policy "situs admin kelola" on public.situs for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

insert into public.situs (key, foto_path) values ('logo', null), ('kades', null)
on conflict (key) do nothing;
