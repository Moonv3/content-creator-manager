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
- **FR-09 (Tampilan Fokus & Papan Ringkas):** Default tampilan **Fokus** (satu kartu lebar per baris, lega, dua kolom di ≥ 900px) dan tombol **Papan** sebagai ikhtisar ringkas 5 kolom dengan scroll horizontal, maksimal 6 kartu per kolom + `+N lainnya`.
- **FR-10 (Arsip Bulanan):** Memindahkan konten `published` ke Arsip (`archivedAt`), menampilkannya dalam sesi bulanan dengan pencarian/filter platform/format, detail, restore ke Studio (`published`), dan hapus dengan konfirmasi. Arsip tidak tampil di Studio, tidak dihitung di Ringkasan, dan tidak ikut *clash*.
- **FR-11 (Saran Arsip):** Memberi tag "Siap diarsipkan" pada konten `published` bertanggal valid ≥ 30 hari lalu.
- **FR-12 (Migrasi Skema v2):** Memigrasikan payload v1 valid secara non-destruktif (`archivedAt: null`), memulihkan data contoh v2 untuk payload rusak/tidak valid.
- **FR-13 (Kembali ke Atas):** Menyediakan tombol statis sebelum footer dan tombol melayang yang tersembunyi saat footer terlihat.
- **FR-14 (Mode Tampilan Explorer, v0.4):** Studio punya empat mode tampilan — **Fokus** (default), **Galeri**, **Tabel**, **Papan** — dan Arsip memakai mode yang sama (Fokus, Galeri, Tabel) secara berkesinambungan; saat preferensi `papan`, Arsip merender Tabel. Preferensi dipersist di `content-creator-manager:prefs` tanpa mengubah skema konten; Tabel menumpuk menjadi kartu label–nilai di ≤ 640px.

## 2. Kebutuhan Non-Fungsional (NFR)
- **NFR-01 (Gaya Visual *Neo-Brutalism* + *Zine Studio*):** Konsisten memakai *border* tegas, *hard shadow*, aksen warna status kontras, dan kombinasi tipografi *bold sans-serif* + *monospace*.
- **NFR-02 (Modularitas):** Logika validasi, perhitungan progres/clash/filter, penyimpanan lokal, dan manipulasi DOM dipisahkan ke file masing-masing.
- **NFR-03 (Responsivitas):** Nyaman digunakan di layar laptop maupun HP.
- **NFR-04 (Tanpa Backend):** Berjalan penuh di browser secara lokal.
- **NFR-05 (Kredit Developer):** Setiap web app yang di-generate wajib menampilkan kredit **"Dirancang & dibangun oleh MUN STUDIO"** di footer, terbaca di desktop maupun mobile.
- **NFR-06 (Aksesibilitas & Kenyamanan):** Target sentuh tombol ≥ 44px, kontras teks memadai, skip link, fokus dialog kembali ke pemicu, dukungan `prefers-reduced-motion`, dan dekorasi tidak menutupi konten atau menambah *overflow* horizontal.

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

## 6. Acceptance Criteria Tambahan (v0.3)
8. **Tampilan Fokus default** di semua ukuran layar; Papan tersedia sebagai tombol ikhtisar. Kartu Fokus maksimal 1000px, tidak ada *overflow* halaman di 320–2560px.
9. **Papan ringkas** menampilkan kolom ≥ 274px dengan gap 18px dan `min-width: 1442px` yang di-scroll di dalam kontainer; kartu ringkas menyembunyikan *hook*, *checklist*, Edit, dan Hapus; tiap kolom dibatasi 6 kartu dengan `+N lainnya` yang akurat.
10. **Arsip** hanya menerima item `published`; item arsip tidak tampil di Studio, tidak dihitung Ringkasan, dan tidak ikut *clash*; restore mengembalikan ke `published`; hapus meminta konfirmasi; sesi bulanan, pencarian, filter, dan ringkasan arsip akurat; saran "Siap diarsipkan" muncul hanya untuk `published` bertanggal valid ≥ 30 hari.
11. **Skema v2 & migrasi:** payload v1 valid termigrasi non-destruktif dengan `archivedAt: null` dan toast info; payload rusak/versi asing/item invalid/`archivedAt` invalid tetap pulih ke 6 sampel v2.
12. **Kembali ke atas:** tombol statis (`href="#top"`, ≥ 44px) tampil sebelum footer; tombol melayang muncul setelah scroll dan bersembunyi saat footer terlihat; kredit MUN STUDIO tetap terlihat di mobile.
13. **Aksesibilitas & fallback:** `localStorage` tidak tersedia tetap berjalan di memori dengan pemberitahuan; `prefers-reduced-motion` dihormati; nol error console dan nol `NaN`.

## 7. Acceptance Criteria Tambahan (v0.4 — Fase 7)
14. **Mode tampilan Explorer:** Fokus default; Galeri 2–3 kolom; Tabel 5 kolom yang menumpuk menjadi kartu label–nilai di ≤ 640px; Papan tidak berubah. Pilihan mode bertahan setelah reload lewat key terpisah `content-creator-manager:prefs`, tidak mengubah skema konten, dan nilai preferensi rusak kembali ke Fokus. Di Arsip, mode Fokus/Galeri/Tabel mengikuti preferensi yang sama dan Papan jatuh ke Tabel tanpa menimpa preferensi. Tidak ada *overflow* horizontal di 320–2560px, tombol mode ≥ 44px di mobile, dan nol error console.
