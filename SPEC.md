# SPEC.md — Content Creator Manager (Neo-Brutalism + Zine Studio)

## 1. Tujuan & Gambaran Umum
Aplikasi web manajemen produksi konten untuk kreator yang dikemas dengan gaya visual ***Neo-Brutalism* + *Zine Studio*** — tegas, ekspresif, dan cepat dipindai.
- Mengelola alur produksi konten dari ide mentah hingga tayang (`Idea` → `Scripting` → `Production` → `Ready` → `Published`).
- Menyimpan catatan *hook* pembuka, target audiens, platform, dan *checklist* produksi di tiap kartu konten.
- Memantau jadwal tayang harian/mingguan dan mendeteksi potensi penumpukan jadwal (*schedule clash*) di tanggal yang sama.
- Berjalan 100% lokal di browser tanpa *backend*.

## 2. Arah Visual (*Neo-Brutalism* + *Zine Studio*)
- **Palet Warna:**
  - Latar utama: *warm off-white* (`#FAF7F0`)
  - Tinta / *border* / bayangan: hitam pekat (`#141414`)
  - Aksen status:
    - `idea`: *soft lavender/lilac* (`#E0D4FC`)
    - `scripting`: *electric yellow* (`#FFE156`)
    - `production`: *sky blue* (`#7BDFF2`)
    - `ready`: *peach/orange* (`#FFB703`)
    - `published`: *mint green* (`#80ED99`)
    - Peringatan *deadline* / jadwal padat: *coral pink* (`#FF6B6B`)
- **Elemen Khas:** *Border* tegas (`2px–3px solid #141414`), *hard drop shadow* (`4px 4px 0 #141414`), *badge* platform/status berbentuk tag kotak atau miring sangat ringan, tanpa *blur shadow*.
- **Tipografi:** *Sans-serif* tebal (*bold/grotesque*) untuk judul aplikasi dan kartu konten, dipadukan *monospace* untuk tanggal tayang, label status, dan nama platform.

## 3. Model Data
### 3.1 Item Konten (`ContentItem`)
- `id`: string unik
- `title`: string judul konten (wajib, tidak kosong setelah di-*trim*)
- `platform`: `"YouTube" | "TikTok" | "Instagram" | "Blog" | "Podcast" | "Lainnya"`
- `format`: `"Video Pendek" | "Long-form" | "Carousel" | "Artikel" | "Thread" | "Live"`
- `status`: `"idea" | "scripting" | "production" | "ready" | "published"`
- `targetDate`: string tanggal target tayang format `YYYY-MM-DD` (opsional saat status `idea`, wajib saat `ready` atau `published`)
- `hook`: string ide kalimat pembuka / *hook* (opsional, maks. 200 karakter)
- `audience`: string target penonton singkat (opsional)
- `checklist`: array objek `{ id, label, isDone }` (langkah produksi seperti riset, skrip, rekam, edit, *thumbnail*, *caption*)
- `notes`: string catatan produksi singkat (opsional)
- `createdAt`: string ISO timestamp
- `archivedAt`: string ISO timestamp atau `null` (v0.3; hanya boleh terisi untuk item berstatus `published`)

### 3.2 Skema Penyimpanan (`localStorage`)
- Key: `content-creator-manager:state`, isi `{ "version": 2, "items": ContentItem[] }`.
- `SCHEMA_VERSION = 2` (v0.3). Data contoh bawaan: 6 konten aktif dengan `archivedAt: null`.
- **Migrasi v1 → v2 (non-destruktif):** payload `version: 1` yang seluruh itemnya valid dinormalisasi dengan menambahkan `archivedAt: null`, disimpan ulang sebagai versi 2, lalu aplikasi menampilkan toast info (`sumber: 'migrated'`). Isi konten tidak diubah.
- **Pemulihan aman:** payload rusak, versi tidak dikenal, item tidak valid, atau `archivedAt` tidak valid / melekat pada item non-`published` dikembalikan ke 6 data contoh v2 (`sumber: 'recovered'`) dengan toast peringatan.

## 4. Aturan Bisnis & Logika Inti
1. **Validasi Input:**
   - `title` wajib diisi setelah di-*trim*.
   - `platform`, `format`, dan `status` harus termasuk dalam daftar nilai yang valid.
   - Jika `targetDate` diisi, harus berupa tanggal valid berformat `YYYY-MM-DD`.
   - Saat status diubah ke `ready` atau `published`, `targetDate` wajib ada.
2. **Progres Checklist Produksi:**
   - `doneCount = jumlah checklist dengan isDone === true`
   - `progressPercent = totalChecklist === 0 ? 0 : Math.round((doneCount / totalChecklist) * 100)`
3. **Deteksi Jadwal Padat / Bentrok (*Schedule Clash*):**
   - Hitung jumlah konten berstatus aktif (`scripting`, `production`, `ready`) yang memiliki `targetDate` sama.
   - Jika ada **2 atau lebih** konten aktif pada tanggal yang sama, tandai tanggal tersebut dan kartu terkait dengan *badge* `"PADAT!"` atau `"CLASH!"` beserta jumlah konten di hari itu.
4. **Filter & Pencarian:**
   - Filter berdasarkan `status`, `platform`, `format`, maupun hanya yang memiliki *clash* jadwal.
   - Pencarian kata kunci pada `title`, `hook`, atau `notes`.
5. **Pengurutan:**
   - Item dengan `targetDate` diurutkan kronologis; item tanpa tanggal (`idea` belum terjadwal) ditempatkan di bagian akhir atau terpisah.
6. **Arsip (v0.3):**
   - Hanya item berstatus `published` yang boleh diarsipkan (mengisi `archivedAt = ISO now`).
   - Item ber-`archivedAt` tidak tampil di Studio, tidak dihitung di Ringkasan Studio, dan tidak ikut deteksi *clash*.
   - `Kembalikan ke Studio` mengosongkan `archivedAt` (`null`) dan mempertahankan status `published`.
   - **Saran arsip:** item `published` dengan `targetDate` valid dan sudah lewat **≥ 30 hari** (`ARCHIVE_SUGGEST_AFTER_DAYS = 30`) mendapat tag/banner "Siap diarsipkan"; saran bersifat informatif dan tidak mengarsipkan otomatis.
   - Halaman **Arsip** mengelompokkan item arsip ke dalam sesi bulanan berdasarkan `archivedAt` (`Sesi Arsip // <Bulan Tahun>`), dengan pencarian `title`/`hook`/`notes` serta filter platform dan format, ringkasan arsip (total arsip, jumlah sesi, catatan pengecualian), aksi Detail, Kembalikan ke Studio, dan Hapus dengan konfirmasi.

## 5. Penanganan *Edge Case*
- **Belum ada konten:** Tampilkan *empty state* bergaya *zine studio* dengan tombol tambah konten pertama.
- **Checklist kosong:** Tampilkan `0/0` (0%) tanpa error pembagian nol (`NaN`).
- **Status dipindah ke `ready`/`published` tanpa tanggal:** Tolak perubahan status dan tampilkan pesan singkat agar pengguna mengisi `targetDate` terlebih dahulu.
- **Data `localStorage` rusak:** Jika gagal `JSON.parse`, kembalikan ke state awal aman (atau data contoh bawaan) tanpa membuat aplikasi *crash*.

## 6. Identitas Visual & Aturan Tambahan (v0.2)
- **Pinggir Zine (*Margin Collage*):** Elemen dekoratif lokal (stempel bundar, catatan lakban, *starburst*, barcode, nomor halaman, penanda potong) hanya tampil di *gutter* kiri-kanan halaman pada layar sangat lebar:
  - Versi ringkas mulai lebar `1700px`.
  - Elemen tambahan muncul mulai lebar `1880px` dan tinggi `860px`.
  - Di bawah `1700px` dekorasi disembunyikan sepenuhnya.
  - Dekorasi wajib `aria-hidden="true"`, `pointer-events: none`, berada di belakang konten, dan tidak boleh menambah *overflow* horizontal atau menutupi konten pada lebar `320px–2560px`.
- **Ringkasan Playful:** Setiap kartu Ringkasan Studio memiliki ikon *doodle* SVG inline, nomor edisi samar (`01–06`), tekstur halftone, dan satuan jenaka. Kartu **Tanggal Padat** menampilkan stempel dinamis `AMAN` saat belum ada bentrok dan `PADAT!` saat ada tanggal bentrok. Perilaku klik-filter, angka `[data-summary-count]`, dan `aria-pressed` tidak berubah.
- **Kredit Developer:** Footer wajib berupa kolofon yang memuat kredit **"Dirancang & dibangun oleh MUN STUDIO"** (tautan ke `https://github.com/Moonv3`) dan tetap terlihat di mobile. Aturan ini menjadi standar untuk semua web app yang di-generate berikutnya.
- **Versi:** `v0.1` adalah baseline Fase 0–4 (tag `v0.1`), `v0.2` adalah Fase 5 (pinggir zine, ringkasan playful, kredit Mun Studio).

## 7. Ruang Napas & Arsip (v0.3)
- **Navigasi Studio / Arsip:** tab halaman di atas area kerja (`Studio` dan `Arsip`) lengkap dengan jumlah item aktif dan arsip. Tab aktif ditandai `aria-pressed`.
- **Tampilan Fokus (default):** daftar satu kartu lebar per baris (maks. 1000px) dengan ruang lega; di layar ≥ 900px kartu memakai grid dua kolom (judul/meta/hook di kiri, progres/toggle/aksi di kanan, panel *checklist* melebar penuh); di layar sempit menumpuk satu kolom. Tampilan **Papan** menjadi tombol ikhtisar terpisah. Sejak v0.4 preferensi tampilan dipersist dan ada mode tambahan (lihat Bagian 8).
- **Papan ringkas:** kartu ringkas hanya memuat judul, platform/format, tanggal, badge bentrok, progres mini, dan aksi utama (Lanjut/Arsipkan + Detail); *hook*, panel *checklist*, Edit, dan Hapus disembunyikan di Papan. Kolom `minmax(274px, 1fr)`, gap 18px, `min-width: 1442px` dengan scroll horizontal di dalam kontainer plus petunjuk geser. Tiap kolom menampilkan maksimal **6 kartu**; sisanya lewat tombol `+N lainnya` yang mengatur filter status ke tahap tersebut sehingga semua kartu tahap tampil dan kolom lain menampilkan pesan filter-kosong.
- **Ringkasan Studio:** 6 kartu; 3 kolom × 2 baris pada ≤ 1500px, 6 sejajar hanya di layar lebar, tetap ikon SVG, ghost `01–06`, satuan jenaka, stempel `AMAN`/`PADAT!`. Angka hanya menghitung item aktif.
- **Kembali ke atas:** tombol statis di akhir halaman sebelum footer (`href="#top"`, target sentuh ≥ 44px) + tombol melayang yang muncul setelah scroll jauh dan otomatis bersembunyi saat footer terlihat agar tidak menutupi kredit.
- **Fokus & aksesibilitas:** skip link ke `#main-content`, fokus dialog dikembalikan ke pemicu saat ditutup, `prefers-reduced-motion` menonaktifkan animasi/scroll halus.
- **Ditunda:** tracker metrik/views/likes/comments, catatan evaluasi, monetisasi, ekspor/impor JSON (rencana v0.4 "Tracker & Evaluasi"); SFX/micro-interaction opt-in (rencana v0.5 "Zine Hidup"); Web3 (eksperimen terpisah).

## 8. Mode Tampilan Explorer (v0.4 — Fase 7)
- **Empat mode Studio** (ala Windows Explorer) di *toolbar* Meja Kerja: **Fokus** (default), **Galeri**, **Tabel**, **Papan**. Tiap tombol mode memakai `aria-pressed` di dalam grup `role="group"` berlabel.
  - **Fokus:** tampilan kartu lebar v0.3, tidak berubah (termasuk *checklist* inline, Edit, Hapus).
  - **Galeri:** grid kartu 2 kolom dan 3 kolom pada ≥ 1280px; tiap kartu memuat blok warna status (garis atas) & platform, judul, *hook*, format + tanggal, progres *checklist*, badge bentrok/saran arsip, serta aksi utama (Lanjut/Arsipkan) + Detail. Tanpa *checklist* inline, Edit, atau Hapus (lewat dialog Detail).
  - **Tabel:** baris padat dengan kolom **Judul konten** (judul + `platform · format` + hook + badge), **Status**, **Tanggal**, **Progres**, dan **Aksi** (Lanjut/Arsipkan + Detail). Di ≤ 640px header disembunyikan secara visual dan tiap baris menjadi kartu label–nilai (`data-label`).
  - **Papan:** tampilan Papan ringkas v0.3 (5 kolom, kartu ringkas, maks. 6 kartu + `+N lainnya`).
- **Arsip:** memakai mode yang sama (Fokus, Galeri, Tabel) agar berkesinambungan dengan Studio; **Papan tidak tersedia di Arsip** — bila preferensi sedang `papan`, Arsip merender **Tabel** dan tombol Tabel ditandai aktif tanpa menimpa preferensi. Tabel arsip memuat kolom Judul konten (+ hook), Diarsipkan, Terbit, Progres, dan Aksi (Detail, Kembalikan ke Studio, Hapus) dan tetap dikelompokkan per sesi bulanan. Galeri arsip memakai kartu sesi yang sama dengan penanda varian `galeri`.
- **Preferensi view:** disimpan di key terpisah `content-creator-manager:prefs` berisi `{ "view": "focus" | "galeri" | "tabel" | "papan" }` (tidak mengubah skema konten). Nilai rusak/tidak dikenal kembali ke `focus`; nilai lama `list` → `focus` dan `board` → `papan`. Memilih mode di Studio atau Arsip langsung memperbarui preferensi dan kedua switcher.
- **Kolom Metrik/Pendapatan** di Tabel serta strip metrik di kartu menjadi bagian Fase 8 (Bagian 9).
