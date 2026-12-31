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
- `metricSnapshots`: array snapshot metrik `{ id, date, views, likes, comments }` (v0.4; default `[]`, lihat 3.3)
- `evaluation`: string catatan evaluasi (v0.4; default `""`, maks. 1000 karakter)
- `revenue`: bilangan bulat Rupiah (v0.4; default `0`, rentang 0–1.000.000.000.000)
- `revenueNote`: string catatan monetisasi (v0.4; default `""`, maks. 200 karakter)

### 3.2 Skema Penyimpanan (`localStorage`) & Cadangan
- Key: `content-creator-manager:state`, isi `{ "version": 3, "items": ContentItem[] }`.
- `SCHEMA_VERSION = 3` (v0.4). Data contoh bawaan: 6 konten aktif dengan `archivedAt: null` dan field tracker default (`metricSnapshots: []`, `evaluation: ""`, `revenue: 0`, `revenueNote: ""`).
- **Migrasi v1/v2 → v3 (non-destruktif):** payload `version: 1` atau `2` yang seluruh itemnya valid dinormalisasi dengan menambahkan field tracker default (dan `archivedAt: null` untuk v1), disimpan ulang sebagai versi 3, lalu aplikasi menampilkan toast info `Data lokal diperbarui ke format v0.4. Semua konten tetap aman.` (`sumber: 'migrated'`). Isi konten tidak diubah.
- **Pemulihan aman:** payload rusak, versi tidak dikenal, item tidak valid, atau field v3 bertipe tidak valid dikembalikan ke 6 data contoh v3 (`sumber: 'recovered'`) dengan toast peringatan. `saveContent` menolak data yang tidak valid.
- **Preferensi** (tampilan + Zine Hidup) disimpan terpisah di key `content-creator-manager:prefs` dengan bentuk `{ "view": "focus" | "galeri" | "tabel" | "papan", "sfx": boolean, "motion": boolean }`. `sfx`/`motion` default `false` (opt-in ketat: hanya boolean `true` yang menyalakan); preferensi lama `{ "view": ... }` tetap valid dan nilai rusak kembali ke `{ "view": "focus", "sfx": false, "motion": false }` (lihat Bagian 10). Preferensi tidak termasuk payload cadangan.
- **Payload cadangan JSON:** `{ "app": "content-creator-manager", "version": 3, "exportedAt": "<ISO>", "items": ContentItem[] }`; nama file `content-creator-manager-backup-YYYYMMDD.json`.

### 3.3 Snapshot Metrik (`MetricSnapshot`)
- `id`: string unik di dalam item (dibuat otomatis dengan awalan `metric-`).
- `date`: string `YYYY-MM-DD` yang merupakan tanggal kalender valid; boleh tanggal masa depan; **unik per item**.
- `views`, `likes`, `comments`: bilangan bulat 0–1.000.000.000 (`MAX_METRIC_VALUE`).
- Validasi: `metricSnapshots` wajib array; tiap entri valid; `id` unik; tanggal unik (duplikat ditolak dengan pesan "Tanggal snapshot metrik ke-N duplikat.").
- **Snapshot terbaru** = entri dengan `date` paling akhir (bukan berdasarkan urutan input); snapshot sebelumnya = terbaru kedua.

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
7. **Tracker & Evaluasi (v0.4):**
   - Snapshot metrik dicatat manual lewat form di panel Tracker & Evaluasi pada dialog Detail (berlaku untuk item aktif maupun arsip). `views` wajib; `likes`/`komentar` kosong dianggap 0; tanggal default hari ini (waktu lokal); tanggal duplikat, angka negatif/desimal, atau tanggal tidak valid ditolak dengan pesan inline.
   - Snapshot dapat dihapus satu per satu. Metrik terbaru = snapshot dengan tanggal paling akhir; delta = `terbaru − sebelumnya` untuk views, likes, dan komentar dan ditampilkan dengan tanda `+`/`−` (dengan satu snapshot hanya catatan bahwa belum ada pembanding).
   - **Tingkat interaksi** = `(likes + komentar) / views × 100`, dibulatkan 1 desimal, `0%` bila `views = 0`.
   - Evaluasi bebas teks maks. 1000 karakter; pendapatan berupa bilangan bulat Rupiah 0–1.000.000.000.000; catatan monetisasi maks. 200 karakter. Ketiganya dipertahankan saat konten diedit atau diarsipkan.
8. **Laporan (v0.4):**
   - Sumber: seluruh item Studio + Arsip; tiap item diwakili snapshot terbarunya (atau dianggap belum terukur bila tidak punya snapshot).
   - Agregat: total views/likes/komentar = jumlah metrik terbaru item terukur; tingkat interaksi = `(total likes + total komentar) / total views × 100` (1 desimal, `0%` bila views 0); total pendapatan = jumlah `revenue` seluruh item; konten terukur = jumlah item dengan ≥ 1 snapshot; snapshot tercatat = jumlah seluruh snapshot; konten berpendaratan = jumlah item dengan `revenue > 0`.
   - Tabel **per platform**: kolom Platform, Konten terukur (`x/y`), Views, Likes, Komentar, Interaksi, Pendapatan; urut Views menurun → Pendapatan menurun → nama platform; baris **Total** di `tfoot`.
   - Tabel **per konten**: kolom Judul konten (dengan status + badge `Arsip` bila relevan), Snapshot (tanggal terbaru / `Belum ada`), Views, Likes, Komentar, Interaksi, Pendapatan, Evaluasi (ringkas maks. 90 karakter); urut Views menurun → Pendapatan menurun → judul; klik judul membuka Detail & tracker.
   - Tab **Laporan** menampilkan hitungan konten terukur; bila belum ada konten sama sekali tampil empty state dengan tombol tambah konten.
9. **Ekspor/Impor JSON (v0.4):**
   - **Ekspor** menyusun payload v3 (`buildExportPayload`) lalu mengunduh `content-creator-manager-backup-YYYYMMDD.json`; preferensi tampilan tidak ikut diekspor.
   - **Impor** menerima payload v1–v3 maupun array item langsung. Validasi penuh dilakukan sebelum dialog konfirmasi (`Ganti Semua Data?`); JSON rusak, aplikasi asing, versi tidak didukung, atau item/snapshot tidak valid ditolak dengan toast error tanpa mengubah data.
   - Konfirmasi impor mengganti seluruh data dengan payload ternormalisasi v3, merender ulang semua tampilan (termasuk Laporan), dan tidak mengubah `content-creator-manager:prefs`. Impor payload v1/v2 memakai toast migrasi `Cadangan versi lama dimigrasikan ke format v0.4: N konten dimuat.`.

## 5. Penanganan *Edge Case*
- **Belum ada konten:** Tampilkan *empty state* bergaya *zine studio* dengan tombol tambah konten pertama.
- **Checklist kosong:** Tampilkan `0/0` (0%) tanpa error pembagian nol (`NaN`).
- **Status dipindah ke `ready`/`published` tanpa tanggal:** Tolak perubahan status dan tampilkan pesan singkat agar pengguna mengisi `targetDate` terlebih dahulu.
- **Data `localStorage` rusak:** Jika gagal `JSON.parse`, kembalikan ke state awal aman (atau data contoh bawaan) tanpa membuat aplikasi *crash*.
- **Belum ada metrik/tracker:** Kartu tanpa snapshot & pendapatan tidak menampilkan strip metrik; sel tabel menampilkan `Belum ada metrik` / `—`; kartu statistik tracker menampilkan `—`; tingkat interaksi `0%` saat views 0; delta hanya catatan bila baru satu snapshot; Laporan menampilkan empty state saat 0 konten dan catatan "Belum ada snapshot metrik…" saat belum ada snapshot. Semua perhitungan aman dari `NaN`.
- **Snapshot ganda/tidak valid:** Tanggal snapshot duplikat, angka negatif/desimal/di atas batas, atau tanggal tidak valid ditolak secara inline (`role="alert"`, `aria-invalid`, fokus ke field) dan tidak tersimpan.
- **Ekspor/impor gagal:** File rusak, aplikasi asing, versi tidak didukung, atau item/snapshot invalid ditolak dengan toast error; data yang ada tidak berubah. Batal/Esc pada dialog impor juga tidak mengubah data.
- **Preferensi rusak/versi lama (v0.5):** `content-creator-manager:prefs` berisi JSON rusak, `null`, array, atau tipe salah tidak membuat error dan tidak menyentuh data konten; semuanya kembali ke default (Fokus, SFX mati, Animasi mati). Nilai `{ view }` v0.4 tetap terbaca; `sfx`/`motion` hanya `true` boolean yang dianggap aktif. Menyimpan mode tampilan tidak menghapus `sfx`/`motion`.
- **Web Audio tidak tersedia/diblokir (v0.5):** Bila `AudioContext`/`webkitAudioContext` tidak ada, konstruksi melempar, atau `resume()` ditolak, pemutaran suara mengembalikan `false` tanpa melempar error maupun log console. Toggle SFX tetap berfungsi, preferensi tetap tersimpan bila `localStorage` tersedia, dan seluruh aksi aplikasi berjalan normal.
- **Animasi & `prefers-reduced-motion` (v0.5):** Saat pengguna meminta kurangi gerakan, tidak ada pulse panel, percikan, atau animasi CSS tambahan walau `motion: true`; preferensi `motion` tetap tersimpan dan toast aktivasi menjelaskan bahwa preferensi sistem dihormati. SFX tidak terpengaruh preferensi gerakan. Percikan dekoratif selalu `aria-hidden="true"`, `pointer-events: none`, `position: fixed`, dan dibersihkan otomatis sehingga tidak menambah overflow atau menutupi konten.
- **Dialog dibuka ulang cepat (v0.5):** Event `close` dialog dikirim asinkron oleh browser; handler `close` mengabaikan event bila dialog yang sama sudah terbuka kembali sehingga state impor/edit/detail/hapus yang baru tidak terhapus.

## 6. Identitas Visual & Aturan Tambahan (v0.2)
- **Pinggir Zine (*Margin Collage*):** Elemen dekoratif lokal (stempel bundar, catatan lakban, *starburst*, barcode, nomor halaman, penanda potong) hanya tampil di *gutter* kiri-kanan halaman pada layar sangat lebar:
  - Versi ringkas mulai lebar `1700px`.
  - Elemen tambahan muncul mulai lebar `1880px` dan tinggi `860px`.
  - Di bawah `1700px` dekorasi disembunyikan sepenuhnya.
  - Dekorasi wajib `aria-hidden="true"`, `pointer-events: none`, berada di belakang konten, dan tidak boleh menambah *overflow* horizontal atau menutupi konten pada lebar `320px–2560px`.
- **Ringkasan Playful:** Setiap kartu Ringkasan Studio memiliki ikon *doodle* SVG inline, nomor edisi samar (`01–06`), tekstur halftone, dan satuan jenaka. Kartu **Tanggal Padat** menampilkan stempel dinamis `AMAN` saat belum ada bentrok dan `PADAT!` saat ada tanggal bentrok. Perilaku klik-filter, angka `[data-summary-count]`, dan `aria-pressed` tidak berubah.
- **Kredit Developer:** Footer wajib berupa kolofon yang memuat kredit **"Dirancang & dibangun oleh MUN STUDIO"** (tautan ke `https://github.com/Moonv3`) dan tetap terlihat di mobile. Aturan ini menjadi standar untuk semua web app yang di-generate berikutnya.
- **Versi:** `v0.1` adalah baseline Fase 0–4 (tag `v0.1`), `v0.2` adalah Fase 5 (pinggir zine, ringkasan playful, kredit Mun Studio), `v0.3` Fase 6 (ruang napas & arsip), `v0.4` Fase 7–8 (mode Explorer, tracker, laporan, cadangan), `v0.5` Fase 9 (Zine Hidup — SFX & micro-interaction opt-in).

## 7. Ruang Napas & Arsip (v0.3)
- **Navigasi Studio / Arsip:** tab halaman di atas area kerja (`Studio` dan `Arsip`) lengkap dengan jumlah item aktif dan arsip. Tab aktif ditandai `aria-pressed`.
- **Tampilan Fokus (default):** daftar satu kartu lebar per baris (maks. 1000px) dengan ruang lega; di layar ≥ 900px kartu memakai grid dua kolom (judul/meta/hook di kiri, progres/toggle/aksi di kanan, panel *checklist* melebar penuh); di layar sempit menumpuk satu kolom. Tampilan **Papan** menjadi tombol ikhtisar terpisah. Sejak v0.4 preferensi tampilan dipersist dan ada mode tambahan (lihat Bagian 8).
- **Papan ringkas:** kartu ringkas hanya memuat judul, platform/format, tanggal, badge bentrok, progres mini, dan aksi utama (Lanjut/Arsipkan + Detail); *hook*, panel *checklist*, Edit, dan Hapus disembunyikan di Papan. Kolom `minmax(274px, 1fr)`, gap 18px, `min-width: 1442px` dengan scroll horizontal di dalam kontainer plus petunjuk geser. Tiap kolom menampilkan maksimal **6 kartu**; sisanya lewat tombol `+N lainnya` yang mengatur filter status ke tahap tersebut sehingga semua kartu tahap tampil dan kolom lain menampilkan pesan filter-kosong.
- **Ringkasan Studio:** 6 kartu; 3 kolom × 2 baris pada ≤ 1500px, 6 sejajar hanya di layar lebar, tetap ikon SVG, ghost `01–06`, satuan jenaka, stempel `AMAN`/`PADAT!`. Angka hanya menghitung item aktif.
- **Kembali ke atas:** tombol statis di akhir halaman sebelum footer (`href="#top"`, target sentuh ≥ 44px) + tombol melayang yang muncul setelah scroll jauh dan otomatis bersembunyi saat footer terlihat agar tidak menutupi kredit.
- **Fokus & aksesibilitas:** skip link ke `#main-content`, fokus dialog dikembalikan ke pemicu saat ditutup, `prefers-reduced-motion` menonaktifkan animasi/scroll halus.
- **Ditunda:** Web3 (eksperimen terpisah). SFX & micro-interaction opt-in sudah tersedia sejak v0.5 "Zine Hidup" (Bagian 10); Tracker metrik, catatan evaluasi, monetisasi, laporan, serta ekspor/impor JSON sudah tersedia sejak v0.4 (Bagian 9).

## 8. Mode Tampilan Explorer (v0.4 — Fase 7)
- **Empat mode Studio** (ala Windows Explorer) di *toolbar* Meja Kerja: **Fokus** (default), **Galeri**, **Tabel**, **Papan**. Tiap tombol mode memakai `aria-pressed` di dalam grup `role="group"` berlabel.
  - **Fokus:** tampilan kartu lebar v0.3, tidak berubah (termasuk *checklist* inline, Edit, Hapus).
  - **Galeri:** grid kartu 2 kolom dan 3 kolom pada ≥ 1280px; tiap kartu memuat blok warna status (garis atas) & platform, judul, *hook*, format + tanggal, progres *checklist*, badge bentrok/saran arsip, serta aksi utama (Lanjut/Arsipkan) + Detail. Tanpa *checklist* inline, Edit, atau Hapus (lewat dialog Detail).
  - **Tabel:** baris padat dengan 7 kolom: **Judul konten** (judul + `platform · format` + hook + badge), **Status**, **Tanggal**, **Progres**, **Metrik** (views/likes/komentar terbaru + tanggal snapshot atau `Belum ada metrik`), **Pendapatan** (Rupiah atau `—`), dan **Aksi** (Lanjut/Arsipkan + Detail). Di ≤ 640px header disembunyikan secara visual dan tiap baris menjadi kartu label–nilai (`data-label` termasuk `Metrik` dan `Pendapatan`).
  - **Papan:** tampilan Papan ringkas v0.3 (5 kolom, kartu ringkas, maks. 6 kartu + `+N lainnya`). Kartu ringkas tidak menampilkan strip metrik.
- **Arsip:** memakai mode yang sama (Fokus, Galeri, Tabel) agar berkesinambungan dengan Studio; **Papan tidak tersedia di Arsip** — bila preferensi sedang `papan`, Arsip merender **Tabel** dan tombol Tabel ditandai aktif tanpa menimpa preferensi. Tabel arsip memuat 7 kolom: Judul konten (+ hook), Diarsipkan, Terbit, Progres, **Metrik**, **Pendapatan**, dan Aksi (Detail, Kembalikan ke Studio, Hapus), tetap dikelompokkan per sesi bulanan. Galeri arsip memakai kartu sesi yang sama dengan penanda varian `galeri`.
- **Strip metrik di kartu:** kartu Fokus dan Galeri Studio maupun Arsip menampilkan strip chip metrik (views, likes, komentar, tanggal snapshot, dan chip pendapatan bila > 0) hanya jika item punya minimal satu snapshot atau pendapatan > 0.
- **Preferensi view:** disimpan di key terpisah `content-creator-manager:prefs` berisi `{ "view": "focus" | "galeri" | "tabel" | "papan", "sfx": boolean, "motion": boolean }` (tidak mengubah skema konten; `sfx`/`motion` dijelaskan di Bagian 10). Nilai rusak/tidak dikenal kembali ke `focus`; nilai lama `list` → `focus` dan `board` → `papan`. Memilih mode di Studio atau Arsip langsung memperbarui preferensi dan kedua switcher; `saveViewPreference` mempertahankan `sfx`/`motion` yang sudah tersimpan.

## 9. Tracker, Evaluasi, Laporan & Cadangan (v0.4 — Fase 8)
- **Skema v3:** lihat Bagian 3.1–3.3. Semua field tracker bersifat bagian dari item konten sehingga ikut tersimpan, dimigrasikan, dan diekspor.
- **Panel Tracker & Evaluasi** berada di dialog Detail setelah checklist, tersedia untuk item Studio maupun Arsip (checklist arsip tetap terkunci, tombol Edit arsip tetap tersembunyi):
  - **Kartu statistik:** Views terbaru, Likes, Komentar, Interaksi (atau `—` bila belum ada snapshot) + baris delta terhadap snapshot sebelumnya.
  - **Form snapshot:** Tanggal (default hari ini, waktu lokal), Views (wajib), Likes, Komentar; validasi bilangan bulat 0–1.000.000.000; tanggal duplikat ditolak. Menyimpan menampilkan toast `Snapshot metrik <tanggal> dicatat.`, mengosongkan views/likes/komentar, dan mengembalikan tanggal ke hari ini.
  - **Daftar snapshot:** terbaru → terlama; entri teratas bertanda badge `Terbaru`; tiap entri punya tombol Hapus (toast `Snapshot metrik <tanggal> dihapus.`).
  - **Form evaluasi:** textarea maks. 1000 karakter dengan counter `n/1000`; simpan → toast `Catatan evaluasi disimpan.`.
  - **Form monetisasi:** pendapatan (bilangan bulat Rupiah 0–1.000.000.000.000) + catatan maks. 200 karakter; simpan → toast `Data monetisasi disimpan.`.
  - Setelah tiap aksi, dialog Detail dirender ulang di tempat (tetap terbuka, posisi scroll dan fokus dipertahankan) dan seluruh tampilan lain (kartu, tabel, tab, Laporan) ikut diperbarui.
  - Validasi gagal: pesan inline `role="alert"` + `aria-invalid="true"` + fokus ke field bermasalah; data tidak berubah.
- **Form Edit** menyalin `metricSnapshots` (kloning), `evaluation`, `revenue`, dan `revenueNote` dari item lama sehingga tidak menghilangkan data tracker.
- **Halaman Laporan:** tab workspace ketiga `Laporan` (kicker `RAPOR EDISI`, count = konten terukur) dengan panel `#report-view` berisi judul `Laporan & Evaluasi`, toolbar `CADANGAN LOKAL` (tombol `Ekspor JSON` & `Impor JSON`), dan `#report-content`.
  - Empty state bila 0 konten: judul `Belum Ada Konten untuk Dilaporkan` + tombol tambah konten pertama.
  - 6 kartu agregat (Total views, Total likes, Total komentar, Tingkat interaksi, Total pendapatan, Konten terukur `x/n`) + catatan ringkas (jumlah snapshot, konten terukur, konten berpendapatan, atau ajakan mencatat snapshot pertama).
  - Tabel **Rapor per Platform** (7 kolom + baris Total) dan **Rapor per Konten** (8 kolom, baris mengikuti warna status, badge `Arsip`, judul berupa tombol Detail).
  - Di ≤ 640px tabel laporan menumpuk menjadi kartu label–nilai (termasuk baris Total), tanpa *overflow* halaman.
- **Ekspor JSON:** tombol `#btn-export-json` → `buildExportPayload` + Blob → unduhan `content-creator-manager-backup-YYYYMMDD.json`, toast `Cadangan JSON diunduh (N konten).`; preferensi tampilan tidak ikut.
- **Impor JSON:** tombol `#btn-import-json` memicu input file tersembunyi (`accept="application/json,.json"`); file dibaca, di-`parseImportPayload`, lalu:
  - tidak valid → toast error, data tidak berubah;
  - valid → dialog konfirmasi `Ganti Semua Data?` dengan ringkasan file (nama file, jumlah konten baru vs lama, catatan migrasi untuk v1/v2, `Preferensi tampilan tidak berubah.`). Batal/Esc/backdrop menutup dialog tanpa perubahan; konfirmasi mengganti seluruh data, mereset status UI (detail/edit/hapus/ekspansi), merender ulang semua tampilan, dan menampilkan toast `Cadangan berhasil diimpor: N konten dimuat.` atau `Cadangan versi lama dimigrasikan ke format v0.4: N konten dimuat.`.
- **Ketahanan:** `localStorage` diblokir → aplikasi tetap berjalan di memori dengan 6 sampel + toast peringatan; error simpan tidak fatal; preferensi `prefs` tidak tersentuh oleh impor maupun pemulihan data.

## 10. Zine Hidup: SFX & Micro-interaction (v0.5 — Fase 9)
- **Prinsip opt-in:** suara dan animasi tambahan **mati secara default**; hanya aktif bila pengguna menyalakannya lewat kontrol `ZINE HIDUP` dan tersimpan sebagai boolean `true` di `content-creator-manager:prefs`. Preferensi v0.4 `{ "view": ... }` tetap terbaca; nilai rusak/tidak dikenal kembali ke default (`view: 'focus'`, `sfx: false`, `motion: false`). Saat menyimpan view, flag `sfx`/`motion` yang ada tidak dihapus. Ekspor/impor JSON dan pemulihan data tidak pernah menyertakan atau mengubah `prefs`.
- **Kontrol UI `ZINE HIDUP`:** grup `role="group"` berlabel "Zine Hidup — efek opsional" di `.workspace-bar` (dekat navigasi Studio/Arsip/Laporan) berisi judul `♪ ZINE HIDUP` + badge `opsional`, catatan `Default mati. Suara & animasi ekstra hanya aktif kalau kamu nyalakan.`, dan dua tombol native `type="button"` (`#toggle-sfx`, `#toggle-motion`) dengan `aria-pressed` (`false`/`true`), `aria-describedby="fx-mode-note"`, label `SFX`/`Animasi`, serta penanda teks `OFF`/`ON`. Ikon dekoratif `aria-hidden="true"`. Target sentuh ≥ 44px, fokus terlihat, teks tidak terpotong, kontrol membungkus rapi (`flex-wrap`) tanpa menambah overflow di 320–2560px. Toggle SFX memakai aksen mint dan Animasi aksen kuning saat aktif; keduanya memenuhi kontras AA.
- **Mesin SFX (`src/zine-fx.js`, Web Audio API, tanpa aset audio):** 12 resep nada pendek (< 1 detik, volume rendah, total gain < 0.25) dengan osilator `triangle`/`square`/`sawtooth`/`sine`: `toggleOn`, `toggleOff`, `click`, `open`, `success`, `snapshot`, `archive`, `restore`, `delete`, `check`, `uncheck`, `error`. Resep dibekukan (`Object.freeze`) dan divalidasi (`isValidSfxRecipe`: frekuensi 40–4000 Hz, durasi 0–0.6 s, gain 0–0.12). `createSfxEngine` membuat `AudioContext` secara lazy saat suara pertama diputar (bukan saat halaman dimuat), menyambungkan master gain 0.6 ke destination, memanggil `resume()` dengan aman bila `suspended`, dan selalu mengembalikan `false` tanpa melempar error bila Web Audio tidak didukung, diblokir, atau konstruksinya gagal. Nama event tak dikenal diabaikan.
- **Pemetaan suara (hanya saat SFX aktif):** toggle on → `toggleOn`; toggle off → `toggleOff`; pindah halaman/view & buka dialog → `open`/`click`; simpan konten, lanjut tahap, simpan evaluasi/monetisasi, ekspor, konfirmasi impor → `success`; tambah snapshot → `snapshot`; arsip → `archive`; restore → `restore`; hapus konten/snapshot → `delete`; checklist tambah/hapus/expand → `click`, centang → `check`, batal centang → `uncheck`; toast error, validasi form gagal, dan error tracker inline → `error`. Semua suara terjadi dari gestur pengguna; tidak ada audio yang diputar saat SFX mati.
- **Micro-interaction (hanya saat Animasi aktif):** kelas `zine-alive` pada `<html>` diaktifkan dari `state.motion`; animasi CSS tambahan hanya berlaku di bawah `html.zine-alive`: panel halaman/view masuk (`.is-fx-enter`, dilepas otomatis setelah `animationend`/700 ms), tombol view aktif `zine-btn-pop`, centang checklist `zine-tick`, toast `zine-toast-in`, kartu konten terangkat saat hover, dan doodle ringkasan bergoyang saat hover. Aksi sukses memicu percikan kertas dekoratif `.fx-sparkles` (8 `.fx-sparkle`, `aria-hidden="true"`, `pointer-events: none`, `position: fixed`, `overflow: hidden`, z-index 1200, ditempel ke dialog terbuka bila ada, otomatis dihapus ≤ 780 ms; maksimal 2 lapisan aktif).
- **`prefers-reduced-motion` selalu menang:** bila pengguna meminta kurangi gerakan, `motionAllowed()` bernilai `false` sehingga tidak ada pulse maupun percikan, animasi CSS tambahan dinonaktifkan (`animation: none !important`), dan toast aktivasi memberi tahu bahwa preferensi sistem tetap dihormati. Preferensi `motion: true` tetap tersimpan; SFX tidak terpengaruh preferensi gerakan.
- **Toast & status:** toggle menghasilkan toast `SFX Zine Hidup diaktifkan. Suara kecil akan menemani aksi di studio.` / `SFX Zine Hidup dimatikan.` / `Animasi Zine Hidup diaktifkan. Kartu dan panel kini bergerak lebih hidup.` (atau pesan kurangi gerakan) / `Animasi Zine Hidup dimatikan.`; toggle SFX/Animasi dapat dioperasikan dengan keyboard (Space/Enter).
- **Ketahanan:** `localStorage` diblokir → preferensi gagal disimpan tanpa error, toggle tetap bekerja untuk sesi itu; reload kembali ke default. Event `close` dialog yang dikirim asinkron diabaikan bila dialog yang sama sudah dibuka kembali sehingga state impor/edit/detail/hapus yang baru tidak terhapus.
