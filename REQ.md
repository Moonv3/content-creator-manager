# REQ.md — Kebutuhan Fungsional, Non-Fungsional & Acceptance Criteria

## 1. Kebutuhan Fungsional (FR)
- **FR-01 (CRUD Konten):** Tambah, lihat detail, edit, dan hapus item konten beserta judul, platform, format, status, tanggal target, *hook*, target audiens, dan catatan.
- **FR-02 (Pipeline Status):** Mengubah status konten antar tahap (`idea`, `scripting`, `production`, `ready`, `published`) serta melihat daftar dalam tampilan papan/kolom status atau tampilan daftar terfilter.
- **FR-03 (Checklist Produksi):** Menambah, mencentang, dan menghapus langkah *checklist* di dalam tiap kartu konten dengan perhitungan persentase progres otomatis.
- **FR-04 (Deteksi Jadwal Padat):** Menandai secara otomatis jika ada 2 atau lebih konten aktif yang menumpuk pada `targetDate` yang sama.
- **FR-05 (Filter, Pencarian & Sortir):** Filter berdasarkan status, platform, format, dan pencarian teks (`title`/`hook`/`notes`).
- **FR-06 (Ringkasan Studio):** Menampilkan ringkasan jumlah konten per status dan jumlah tanggal yang mengalami penumpukan jadwal.
- **FR-07 (Persistensi Lokal):** Menyimpan seluruh data konten ke `localStorage` dengan versi skema.
- **FR-08 (Identitas Visual Zine):** Menampilkan pinggir zine dekoratif di layar sangat lebar, ikon *doodle* + stempel dinamis `AMAN`/`PADAT!` pada Ringkasan Studio, serta kolofon dengan kredit developer **Mun Studio** di footer.

## 2. Kebutuhan Non-Fungsional (NFR)
- **NFR-01 (Gaya Visual *Neo-Brutalism* + *Zine Studio*):** Konsisten memakai *border* tegas, *hard shadow*, aksen warna status kontras, dan kombinasi tipografi *bold sans-serif* + *monospace*.
- **NFR-02 (Modularitas):** Logika validasi, perhitungan progres/clash/filter, penyimpanan lokal, dan manipulasi DOM dipisahkan ke file masing-masing.
- **NFR-03 (Responsivitas):** Nyaman digunakan di layar laptop maupun HP.
- **NFR-04 (Tanpa Backend):** Berjalan penuh di browser secara lokal.
- **NFR-05 (Kredit Developer):** Setiap web app yang di-generate wajib menampilkan kredit **"Dirancang & dibangun oleh MUN STUDIO"** di footer, terbaca di desktop maupun mobile.

## 3. Struktur Folder Modular
```text
.
├── SPEC.md
├── REQ.md
├── PROGRESS.md
├── AGENTS.md
├── README.md
├── index.html
├── styles.css
└── src/
    ├── validator.js
    ├── content-engine.js
    ├── storage.js
    └── app.js
```

## 4. Acceptance Criteria (MVP Selesai)

1. CRUD item konten berjalan lancar dengan validasi input yang jelas (termasuk syarat `targetDate` untuk status `ready`/`published`).
2. Perpindahan status *pipeline* dan pembaruan *checklist* langsung memperbarui persentase progres tanpa error `NaN`.
3. Deteksi jadwal padat menandai akurat setiap `targetDate` yang memiliki ≥ 2 konten aktif.
4. Filter status, platform, format, dan pencarian teks bekerja tepat.
5. Data tersimpan rapi di `localStorage` dan tahan terhadap data kosong atau korup.

## 5. Acceptance Criteria Tambahan (v0.2)
6. Pinggir zine hanya tampil pada layar ≥ 1700px, tidak menambah *overflow* horizontal di lebar 320–2560px, dan seluruh elemen dekoratif tersembunyi dari *accessibility tree*.
7. Kartu Ringkasan Studio menampilkan ikon *doodle* dan stempel dinamis (`AMAN`/`PADAT!`), sedangkan footer selalu menampilkan kredit **"Dirancang & dibangun oleh MUN STUDIO"** di desktop maupun mobile.
