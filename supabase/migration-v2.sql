-- Jalankan file ini di Supabase > SQL Editor (sekali saja, setelah schema.sql yang lama)

-- 1. Tabel fasilitas
create table if not exists public.fasilitas (
  id bigint generated always as identity primary key,
  nama text not null,
  foto_path text,
  created_at timestamptz default now()
);

-- 2. Kolom foto untuk UMKM dan kegiatan
alter table public.umkm add column if not exists foto_path text;
alter table public.kegiatan add column if not exists foto_path text;

-- 3. Aturan akses fasilitas (sama seperti tabel lain)
alter table public.fasilitas enable row level security;

drop policy if exists "fasilitas publik baca" on public.fasilitas;
create policy "fasilitas publik baca" on public.fasilitas for select using (true);

drop policy if exists "fasilitas admin kelola" on public.fasilitas;
create policy "fasilitas admin kelola" on public.fasilitas for all to authenticated
  using (public.is_admin()) with check (public.is_admin());

-- 4. Isi awal dari dokumen (hanya jika tabel masih kosong)
do $$
begin
  if not exists (select 1 from public.umkm) then
    insert into public.umkm (nama, rt) values
      ('Mie ayam Pak Juwanto', 'RT 01'),
      ('Bubur pagi dan sayur Bu Narti', 'RT 01'),
      ('Laundry Dek Is', 'RT 01'),
      ('Konter Randu Cell', 'RT 01'),
      ('Warung sembako Bu Isti', 'RT 01'),
      ('Bakso dan mie ayam Ghaisan Wonogiri', 'RT 01'),
      ('Kedai Chachi', 'RT 01'),
      ('Bengkel Jaya Motor', 'RT 01'),
      ('Sandika Catering', 'RT 01'),
      ('Cilok Pak Sakroni', 'RT 02'),
      ('Warung Mba Atik', 'RT 02'),
      ('Disa Bakery', 'RT 02'),
      ('Peternakan ayam broiler', 'RT 02'),
      ('Jajanan Bunenao', 'RT 02'),
      ('Kompos Subur Sejati', 'RT 02'),
      ('Penjahit', 'RT 02'),
      ('Reklame Aryo Adv Banner', 'RT 02'),
      ('Bakso, jamur, dan ceker ayam', 'RT 02'),
      ('Rosok Pak Wardi', 'RT 02'),
      ('Kekal Stone (kerajinan batu)', 'RT 02'),
      ('UPR Lele', 'RT 03'),
      ('Merapi Stone', 'RT 03'),
      ('Wiji Cobek / Laman Layah', 'RT 03'),
      ('Cobek Batu Store dan Umpak Batu (Ghaisan Stone)', 'RT 03'),
      ('Dawet Ayu Sari Rasa', 'RT 03'),
      ('RX Project', 'RT 03'),
      ('Carter Mobil Sapu Jagat', 'RT 03'),
      ('Didik Bakul Rosok', 'RT 03'),
      ('Nusantara Las', 'RT 03'),
      ('Edityo Farm Magelang', 'RT 03'),
      ('Alfiri Store', 'RT 03'),
      ('Boyo Lancar Store', 'RT 03');
  end if;

  if not exists (select 1 from public.fasilitas) then
    insert into public.fasilitas (nama) values
      ('Lapangan'),
      ('Masjid Ja''far Shodiq'),
      ('Mushola Randukuning'),
      ('Mushola Al-Falakh'),
      ('Pesantren API Nailul Muna'),
      ('Pondok Pesantren Siril Asror'),
      ('TPQ Ja''far Shodiq'),
      ('TK ABA Randukuning'),
      ('MTs Ma''arif 1 Muntilan'),
      ('Poskamling'),
      ('TPU Randukuning');
  end if;

  if not exists (select 1 from public.kegiatan) then
    insert into public.kegiatan (judul, deskripsi) values
      ('Kerja bakti', 'Gotong royong bersama warga.'),
      ('PKK', 'Kegiatan Pemberdayaan Kesejahteraan Keluarga untuk ibu-ibu warga.'),
      ('Posyandu', 'Kegiatan pelayanan kesehatan untuk warga.'),
      ('Perkumpulan RT', 'Pertemuan warga di tingkat RT.'),
      ('Peringatan hari besar', 'Peringatan hari besar bersama warga.'),
      ('Kegiatan keagamaan', 'Nariyahan, Yasinan, Hadroh, Tadarus, Kajian rutin, Pengajian tholabul ''ilmi.');
  end if;
end $$;
