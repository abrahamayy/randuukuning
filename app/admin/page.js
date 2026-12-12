"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

const BUCKET = "galeri";
const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp"];
const JPEG_QUALITY = 0.8;
const FOLDERS = { umkm: "umkm", kegiatan: "kegiatan", fasilitas: "fasilitas", galeri: "galeri" };

// Perkecil foto di browser sebelum diunggah. Hasilnya selalu JPG.
async function resizeImage(file, maxSize) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, maxSize / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  if (bitmap.close) bitmap.close();
  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => (blob ? resolve(blob) : reject(new Error("Gagal memproses gambar"))),
      "image/jpeg",
      JPEG_QUALITY
    );
  });
}

// Ambil file dari form hanya jika benar-benar dipilih
function pickFile(fd, key) {
  const f = fd.get(key);
  return f && f.size > 0 ? f : null;
}

export default function AdminPage() {
  const supabase = createClient();
  const router = useRouter();
  const multiInput = useRef(null);
  const changeInput = useRef(null);
  const pendingChange = useRef(null);

  const [status, setStatus] = useState("loading");
  const [data, setData] = useState({ umkm: [], kegiatan: [], fasilitas: [], galeri: [] });
  const [toast, setToast] = useState("");
  const [situs, setSitus] = useState({});
  const [busy, setBusy] = useState(false);

  const [galeriFiles, setGaleriFiles] = useState([]);
  const [galeriJudul, setGaleriJudul] = useState("");
  const [dragOver, setDragOver] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });

  function notify(text) {
    setToast(text);
    setTimeout(() => setToast(""), 3000);
  }

  function photoUrl(path) {
    return path ? supabase.storage.from(BUCKET).getPublicUrl(path).data.publicUrl : "";
  }

  async function loadAll() {
    const [u, k, f, g, st] = await Promise.all([
      supabase.from("umkm").select("*").order("rt").order("nama"),
      supabase.from("kegiatan").select("*").order("id"),
      supabase.from("fasilitas").select("*").order("id"),
      supabase.from("galeri").select("*").order("created_at", { ascending: false }),
      supabase.from("situs").select("*"),
    ]);
    setSitus(Object.fromEntries((st.data || []).map((x) => [x.key, x.foto_path])));
    setData({
      umkm: u.data || [],
      kegiatan: k.data || [],
      fasilitas: f.data || [],
      galeri: g.data || [],
    });
  }

  useEffect(() => {
    (async () => {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        router.replace("/admin/login");
        return;
      }
      const { data: isAdmin } = await supabase.rpc("is_admin");
      if (!isAdmin) {
        setStatus("denied");
        return;
      }
      await loadAll();
      setStatus("ok");
    })();
  }, []);

  async function uploadPhoto(file, folder, maxSize) {
    if (!ACCEPTED_TYPES.includes(file.type)) throw new Error("format harus JPG, PNG, atau WEBP");
    const blob = await resizeImage(file, maxSize);
    const path = `${folder}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}.jpg`;
    const { error } = await supabase.storage.from(BUCKET).upload(path, blob, { contentType: "image/jpeg" });
    if (error) throw new Error(error.message);
    return path;
  }

  async function removePhoto(path) {
    if (path) await supabase.storage.from(BUCKET).remove([path]);
  }

  // Tambah data dengan foto opsional. Kalau insert gagal, foto yang sudah terunggah dihapus lagi.
  async function addItem(table, payload, file) {
    setBusy(true);
    let path = null;
    try {
      if (file) path = await uploadPhoto(file, FOLDERS[table], 1200);
      const { error } = await supabase.from(table).insert({ ...payload, foto_path: path });
      if (error) throw new Error(error.message);
      notify("Berhasil ditambahkan");
      await loadAll();
      return true;
    } catch (err) {
      await removePhoto(path);
      notify("Gagal: " + err.message);
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function submitForm(e, table, build) {
    e.preventDefault();
    const form = e.currentTarget;
    const fd = new FormData(form);
    const result = build(fd);
    if (result.error) return notify(result.error);
    const ok = await addItem(table, result.payload, pickFile(fd, "foto"));
    if (ok) form.reset();
  }

  async function deleteItem(table, item) {
    if (!confirm("Hapus data ini?")) return;
    const { error } = await supabase.from(table).delete().eq("id", item.id);
    if (error) return notify("Gagal menghapus: " + error.message);
    await removePhoto(item.foto_path || item.file_path);
    notify("Dihapus");
    loadAll();
  }

  function startChangePhoto(table, item) {
    pendingChange.current = { table, item };
    changeInput.current.click();
  }

  function startSitusPhoto(key) {
    pendingChange.current = { kind: "situs", key };
    changeInput.current.click();
  }

  async function saveSitus(key, file) {
    setBusy(true);
    let path = null;
    try {
      path = await uploadPhoto(file, "situs", 1200);
      const old = situs[key];
      const { error } = await supabase.from("situs").upsert({ key, foto_path: path });
      if (error) throw new Error(error.message);
      await removePhoto(old);
      notify("Foto diganti");
      loadAll();
    } catch (err) {
      await removePhoto(path);
      notify("Gagal: " + err.message);
    } finally {
      setBusy(false);
    }
  }

  async function onChangeFile(e) {
    const file = e.target.files[0];
    e.target.value = "";
    const pending = pendingChange.current;
    pendingChange.current = null;
    if (!file || !pending) return;
    if (pending.kind === "situs") return saveSitus(pending.key, file);

    setBusy(true);
    let path = null;
    try {
      path = await uploadPhoto(file, FOLDERS[pending.table], 1200);
      const { error } = await supabase.from(pending.table).update({ foto_path: path }).eq("id", pending.item.id);
      if (error) throw new Error(error.message);
      await removePhoto(pending.item.foto_path);
      notify("Foto diganti");
      loadAll();
    } catch (err) {
      await removePhoto(path);
      notify("Gagal: " + err.message);
    } finally {
      setBusy(false);
    }
  }

  function addGaleriFiles(list) {
    const files = Array.from(list || []);
    const valid = files.filter((f) => ACCEPTED_TYPES.includes(f.type));
    const skipped = files.length - valid.length;
    if (valid.length) setGaleriFiles((prev) => [...prev, ...valid]);
    if (skipped) notify(`${skipped} file dilewati (hanya JPG, PNG, atau WEBP)`);
  }

  async function uploadGaleri(e) {
    e.preventDefault();
    if (!galeriFiles.length) return notify("Pilih foto dulu");

    const total = galeriFiles.length;
    const failed = [];
    setBusy(true);
    setProgress({ done: 0, total });

    for (let i = 0; i < total; i++) {
      const file = galeriFiles[i];
      let path = null;
      try {
        path = await uploadPhoto(file, FOLDERS.galeri, 1600);
        const fromName = file.name.replace(/\.[^.]+$/, "").replace(/[-_]/g, " ");
        const judul = galeriJudul.trim()
          ? (total > 1 ? `${galeriJudul.trim()} ${i + 1}` : galeriJudul.trim())
          : fromName;
        const { error } = await supabase.from("galeri").insert({ judul, file_path: path });
        if (error) throw new Error(error.message);
      } catch (err) {
        await removePhoto(path);
        failed.push(`${file.name}: ${err.message}`);
      }
      setProgress({ done: i + 1, total });
    }

    setBusy(false);
    setGaleriFiles([]);
    setGaleriJudul("");
    if (multiInput.current) multiInput.current.value = "";
    loadAll();

    if (failed.length) {
      alert(`${failed.length} dari ${total} foto gagal diunggah:\n\n` + failed.join("\n"));
    } else {
      notify(`${total} foto berhasil diunggah`);
    }
  }

  async function signOut() {
    await supabase.auth.signOut();
    router.replace("/admin/login");
  }

  function renderList(table, items, labelOf) {
    return (
      <ul className="list">
        {items.map((item) => (
          <li key={item.id}>
            <div className="row-main">
              {item.foto_path
                ? <img className="thumb" src={photoUrl(item.foto_path)} alt="" />
                : <span className="thumb empty">Tanpa foto</span>}
              <span>{labelOf(item)}</span>
            </div>
            <div className="row-actions">
              <button className="ghost" disabled={busy} onClick={() => startChangePhoto(table, item)}>Ganti foto</button>
              <button className="danger" disabled={busy} onClick={() => deleteItem(table, item)}>Hapus</button>
            </div>
          </li>
        ))}
      </ul>
    );
  }

  if (status === "loading") {
    return <main className="container"><p className="muted">Memuat...</p></main>;
  }

  if (status === "denied") {
    return (
      <main className="container">
        <div className="card">
          <h2>Akses ditolak</h2>
          <p className="muted">Akun ini belum terdaftar sebagai admin. Hubungi tim pengelola.</p>
          <button className="ghost" onClick={signOut}>Keluar</button>
        </div>
      </main>
    );
  }

  const { umkm, kegiatan, fasilitas, galeri } = data;

  return (
    <main className="container">
      <div className="topbar">
        <h1>Dashboard Randukuning</h1>
        <button className="ghost" onClick={signOut}>Keluar</button>
      </div>

      <section className="card">
        <h2>UMKM ({umkm.length})</h2>
        <form onSubmit={(e) => submitForm(e, "umkm", (fd) => {
          const nama = String(fd.get("nama") || "").trim();
          if (!nama) return { error: "Nama usaha wajib diisi" };
          return { payload: { nama, rt: fd.get("rt") } };
        })}>
          <input name="nama" placeholder="Nama usaha" required />
          <select name="rt" defaultValue="RT 01">
            <option>RT 01</option>
            <option>RT 02</option>
            <option>RT 03</option>
          </select>
          <input name="foto" type="file" accept="image/jpeg,image/png,image/webp" />
          <button type="submit" disabled={busy}>Tambah UMKM</button>
        </form>
        {renderList("umkm", umkm, (u) => <>{u.nama} <span className="muted">({u.rt})</span></>)}
      </section>

      <section className="card">
        <h2>Fasilitas umum ({fasilitas.length})</h2>
        <form onSubmit={(e) => submitForm(e, "fasilitas", (fd) => {
          const nama = String(fd.get("nama") || "").trim();
          if (!nama) return { error: "Nama fasilitas wajib diisi" };
          return { payload: { nama } };
        })}>
          <input name="nama" placeholder="Nama fasilitas" required />
          <input name="foto" type="file" accept="image/jpeg,image/png,image/webp" />
          <button type="submit" disabled={busy}>Tambah fasilitas</button>
        </form>
        {renderList("fasilitas", fasilitas, (f) => f.nama)}
      </section>

      <section className="card">
        <h2>Kegiatan sosial ({kegiatan.length})</h2>
        <form onSubmit={(e) => submitForm(e, "kegiatan", (fd) => {
          const judul = String(fd.get("judul") || "").trim();
          if (!judul) return { error: "Judul kegiatan wajib diisi" };
          return {
            payload: {
              judul,
              tanggal: fd.get("tanggal") || null,
              deskripsi: String(fd.get("deskripsi") || "").trim() || null,
            },
          };
        })}>
          <input name="judul" placeholder="Judul kegiatan" required />
          <input name="tanggal" type="date" />
          <textarea name="deskripsi" placeholder="Deskripsi singkat (opsional)" rows={3} />
          <input name="foto" type="file" accept="image/jpeg,image/png,image/webp" />
          <button type="submit" disabled={busy}>Tambah kegiatan</button>
        </form>
        {renderList("kegiatan", kegiatan, (k) => <>{k.judul} <span className="muted">{k.tanggal || ""}</span></>)}
      </section>

      <section className="card">
        <h2>Logo dan foto Kepala Dusun</h2>
        <div className="row-main" style={{ marginBottom: 16 }}>
          {situs.logo ? <img className="thumb" src={photoUrl(situs.logo)} alt="" /> : <span className="thumb empty">Belum ada</span>}
          <span>Logo dusun (tampil di navbar)</span>
          <button className="ghost" disabled={busy} onClick={() => startSitusPhoto("logo")}>Ganti logo</button>
        </div>
        <div className="row-main">
          {situs.kades ? <img className="thumb" src={photoUrl(situs.kades)} alt="" /> : <span className="thumb empty">Belum ada</span>}
          <span>Foto Kepala Dusun (tampil di bagian kontak)</span>
          <button className="ghost" disabled={busy} onClick={() => startSitusPhoto("kades")}>Ganti foto</button>
        </div>
        <p className="muted" style={{ marginTop: 14 }}>Kalau belum ada foto di sini, website memakai file di folder public/foto.</p>
      </section>

      <section className="card">
        <h2>Galeri ({galeri.length})</h2>
        <form onSubmit={uploadGaleri}>
          <div
            className={`dropzone${dragOver ? " over" : ""}`}
            onClick={() => !busy && multiInput.current && multiInput.current.click()}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); addGaleriFiles(e.dataTransfer.files); }}
          >
            <p>Seret foto ke sini, atau klik untuk memilih beberapa file sekaligus</p>
            <span className="muted">JPG, PNG, atau WEBP. Foto otomatis diperkecil sebelum diunggah.</span>
          </div>
          <input
            ref={multiInput}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            multiple
            hidden
            onChange={(e) => addGaleriFiles(e.target.files)}
          />
          {galeriFiles.length > 0 && <p className="muted">{galeriFiles.length} foto siap diunggah</p>}
          <input
            placeholder="Judul dasar (opsional, akan diberi nomor jika lebih dari satu)"
            value={galeriJudul}
            onChange={(e) => setGaleriJudul(e.target.value)}
            disabled={busy}
          />
          <button type="submit" disabled={busy || galeriFiles.length === 0}>
            {busy ? `Mengunggah ${progress.done} dari ${progress.total}...` : "Unggah foto"}
          </button>
        </form>
        <div className="thumbs">
          {galeri.map((g) => (
            <div key={g.id}>
              <img src={photoUrl(g.file_path)} alt={g.judul} loading="lazy" />
              <span className="muted">{g.judul}</span>
              <button className="danger" disabled={busy} onClick={() => deleteItem("galeri", g)}>Hapus</button>
            </div>
          ))}
        </div>
      </section>

      <input ref={changeInput} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={onChangeFile} />

      {toast && <div className="toast">{toast}</div>}
    </main>
  );
}
