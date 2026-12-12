-- Jalankan seluruh file ini di Supabase > SQL Editor

-- Daftar email admin (hanya email ini yang bisa mengelola data)
create table if not exists public.admin_emails (
  email text primary key
);

create table if not exists public.umkm (
  id bigint generated always as identity primary key,
  nama text not null,
  rt text not null check (rt in ('RT 01', 'RT 02', 'RT 03')),
  created_at timestamptz default now()
);

create table if not exists public.kegiatan (
  id bigint generated always as identity primary key,
  judul text not null,
  deskripsi text,
  tanggal date,
  created_at timestamptz default now()
);

create table if not exists public.galeri (
  id bigint generated always as identity primary key,
  judul text not null,
  file_path text not null,
  created_at timestamptz default now()
);

-- Fungsi pengecekan admin, dipakai RLS dan dashboard
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.admin_emails
    where email = (auth.jwt() ->> 'email')
  );
$$;

alter table public.admin_emails enable row level security;
alter table public.umkm enable row level security;
alter table public.kegiatan enable row level security;
alter table public.galeri enable row level security;

-- Data publik bisa dibaca siapa saja
create policy "umkm publik baca" on public.umkm for select using (true);
create policy "kegiatan publik baca" on public.kegiatan for select using (true);
create policy "galeri publik baca" on public.galeri for select using (true);

-- Hanya admin yang bisa menulis
create policy "umkm admin kelola" on public.umkm for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "kegiatan admin kelola" on public.kegiatan for all to authenticated
  using (public.is_admin()) with check (public.is_admin());
create policy "galeri admin kelola" on public.galeri for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- admin_emails hanya bisa dibaca oleh fungsi is_admin (tidak ada policy publik)

-- Bucket foto galeri
insert into storage.buckets (id, name, public)
values ('galeri', 'galeri', true)
on conflict (id) do nothing;

create policy "galeri file publik baca" on storage.objects for select
  using (bucket_id = 'galeri');
create policy "galeri file admin unggah" on storage.objects for insert to authenticated
  with check (bucket_id = 'galeri' and public.is_admin());
create policy "galeri file admin hapus" on storage.objects for delete to authenticated
  using (bucket_id = 'galeri' and public.is_admin());

-- Isi dengan email Gmail admin (ganti contoh di bawah)
insert into public.admin_emails (email) values
  ('admin1@gmail.com'),
  ('admin2@gmail.com')
on conflict do nothing;
