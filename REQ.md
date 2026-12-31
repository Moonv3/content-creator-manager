# REQ.md — Kebutuhan Fungsional, Non-Fungsional & Acceptance Criteria

## 1. Kebutuhan Fungsional (FR)
- **FR-01 (CRUD Konten):** Tambah, lihat detail, edit, dan hapus item konten beserta judul, platform, format, status, tanggal target, *hook*, target audiens, dan catatan.
- **FR-02 (Pipeline Status):** Mengubah status konten antar tahap (`idea`, `scripting`, `production`, `ready`, `published`) serta melihat daftar dalam tampilan papan/kolom status atau tampilan daftar terfilter.
- **FR-03 (Checklist Produksi):** Menambah, mencentang, dan menghapus langkah *checklist* di dalam tiap kartu konten dengan perhitungan persentase progres otomatis.
- **FR-04 (Deteksi Jadwal Padat):** Menandai secara otomatis jika ada 2 atau lebih konten aktif yang menumpuk pada `targetDate` yang sama.
- **FR-05 (Filter, Pencarian & Sortir):** Filter berdasarkan status, platform, format, dan pencarian teks (`title`/`hook`/`notes`).
- **FR-06 (Ringkasan Studio):** Menampilkan ringkasan jumlah konten per status dan jumlah tanggal yang mengalami penumpukan jadwal.
- **FR-07 (Persistensi Cloud, v1.0):** Sejak v1.0 seluruh data (konten, checklist, snapshot, preferensi, koneksi, log) disimpan di Supabase Postgres dengan RLS per pengguna; `localStorage` hanya menyimpan sesi login. Data lokal v0.1–v0.5 tetap dapat dibaca untuk impor satu kali tanpa dihapus/diubah. (Sebelum v1.0: persistensi di `localStorage` berversi.)
- **FR-08 (Identitas Visual Zine):** Menampilkan pinggir zine dekoratif di layar sangat lebar, ikon *doodle* + stempel dinamis `AMAN`/`PADAT!` pada Ringkasan Studio, serta kolofon dengan kredit developer **Mun Studio** di footer.
- **FR-09 (Tampilan Fokus & Papan Ringkas):** Default tampilan **Fokus** (satu kartu lebar per baris, lega, dua kolom di ≥ 900px) dan tombol **Papan** sebagai ikhtisar ringkas 5 kolom dengan scroll horizontal, maksimal 6 kartu per kolom + `+N lainnya`.
- **FR-10 (Arsip Bulanan):** Memindahkan konten `published` ke Arsip (`archivedAt`), menampilkannya dalam sesi bulanan dengan pencarian/filter platform/format, detail, restore ke Studio (`published`), dan hapus dengan konfirmasi. Arsip tidak tampil di Studio, tidak dihitung di Ringkasan, dan tidak ikut *clash*.
- **FR-11 (Saran Arsip):** Memberi tag "Siap diarsipkan" pada konten `published` bertanggal valid ≥ 30 hari lalu.
- **FR-12 (Migrasi Skema v2):** Memigrasikan payload v1 valid secara non-destruktif (`archivedAt: null`), memulihkan data contoh v2 untuk payload rusak/tidak valid.
- **FR-13 (Kembali ke Atas):** Menyediakan tombol statis sebelum footer dan tombol melayang yang tersembunyi saat footer terlihat.
- **FR-14 (Mode Tampilan Explorer, v0.4):** Studio punya empat mode tampilan — **Fokus** (default), **Galeri**, **Tabel**, **Papan** — dan Arsip memakai mode yang sama (Fokus, Galeri, Tabel) secara berkesinambungan; saat preferensi `papan`, Arsip merender Tabel. Preferensi dipersist di `content-creator-manager:prefs` tanpa mengubah skema konten; Tabel menumpuk menjadi kartu label–nilai di ≤ 640px.
- **FR-15 (Tracker Metrik Manual, v0.4):** Di dialog Detail tiap konten (aktif maupun arsip) tersedia panel **Tracker & Evaluasi** untuk mencatat, melihat (terbaru → terlama, badge `Terbaru`), dan menghapus snapshot metrik manual (`date`, `views`, `likes`, `comments`). Ringkasan menampilkan views/likes/komentar terbaru, tingkat interaksi (`(likes + komentar) / views × 100`, 1 desimal), delta terhadap snapshot sebelumnya, serta jumlah snapshot.
- **FR-16 (Catatan Evaluasi & Monetisasi Manual, v0.4):** Tiap konten menyimpan catatan evaluasi (maks. 1000 karakter) dan monetisasi manual (pendapatan bilangan bulat Rupiah ≥ 0 + catatan maks. 200 karakter). Data ini dipertahankan saat konten diedit atau diarsipkan dan tampil di kartu, tabel, serta laporan.
- **FR-17 (Laporan & Evaluasi, v0.4):** Tab ketiga **Laporan** menampilkan agregat seluruh konten Studio + Arsip berdasarkan snapshot terbaru tiap konten: total views, likes, komentar, tingkat interaksi, total pendapatan, jumlah konten terukur, catatan ringkas, tabel per platform (dengan baris total), dan tabel per konten yang judulnya membuka Detail.
- **FR-18 (Ekspor/Impor JSON, v0.4):** Mengekspor seluruh data konten ke file `content-creator-manager-backup-YYYYMMDD.json` berformat `{ app, version, exportedAt, items }` tanpa preferensi tampilan, dan mengimpor cadangan lewat dialog konfirmasi. Payload rusak, aplikasi asing, versi tak didukung, atau item/snapshot tidak valid ditolak tanpa mengubah data; impor versi lama dimigrasikan ke format terbaru; preferensi tampilan tidak berubah.
- **FR-19 (Migrasi Skema v3, v0.4):** Memigrasikan payload v1/v2 valid secara non-destruktif ke v3 (menambahkan `metricSnapshots: []`, `evaluation: ""`, `revenue: 0`, `revenueNote: ""`; `archivedAt: null` untuk v1) dan mempertahankan seluruh isi konten; payload v3 tidak valid tetap pulih ke 6 sampel v3.
- **FR-20 (Zine Hidup — SFX Opt-in, v0.5):** Menyediakan toggle **SFX** di grup kontrol `ZINE HIDUP` dekat navigasi Studio/Arsip/Laporan yang **mati secara default**. Saat aktif, aksi penting dibunyikan lembut memakai Web Audio API tanpa aset audio eksternal (toggle, navigasi/view, dialog, simpan, lanjut tahap, checklist, snapshot, arsip/restore, hapus, ekspor/impor, error). `AudioContext` dibuat lazy saat suara pertama; bila Web Audio tidak tersedia/gagal, seluruh aksi tetap berjalan tanpa error.
- **FR-21 (Zine Hidup — Micro-interaction Opt-in, v0.5):** Menyediakan toggle **Animasi** yang **mati secara default**. Saat aktif, panel masuk beranimasi, tombol view “pop”, centang checklist bergoyang, toast melenting, kartu terangkat saat hover, dan aksi sukses memicu percikan kertas dekoratif yang otomatis dibersihkan. `prefers-reduced-motion` selalu menang atas preferensi Animasi; SFX tidak terpengaruh preferensi gerakan.
- **FR-22 (Preferensi Zine Hidup & Kompatibilitas, v0.5):** Menyimpan `{ view, sfx, motion }` di `content-creator-manager:prefs`; hanya boolean `true` yang mengaktifkan `sfx`/`motion`. Preferensi lama `{ view }` tetap terbaca, nilai rusak kembali ke default `{ view: 'focus', sfx: false, motion: false }`, dan menyimpan mode tampilan tidak menghapus `sfx`/`motion`. Ekspor/impor JSON tetap tidak menyertakan atau mengubah preferensi. Toggle bisa dioperasikan keyboard dengan `aria-pressed` dan teks status `OFF`/`ON`. (Sejak v1.0 preferensi disimpan di cloud `user_preferences` dengan aturan validasi yang sama.)
- **FR-23 (Autentikasi Magic Link, v1.0):** Gerbang login `#auth-gate` dengan login **magic link email saja** (Supabase Auth PKCE); akun baru dibuat otomatis dan **kosong tanpa 6 data contoh** (empty state). Mengirim tautan ke email dengan cooldown 30 detik, pesan error Indonesia yang ramah (rate limit, redirect, umum), menampilkan & membersihkan error tautan di URL, serta gate konfigurasi bila `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY` belum diisi. Logout menghapus sesi, membersihkan DOM data, dan menampilkan info keluar.
- **FR-24 (Skema Cloud v4 & Migrasi, v1.0):** Skema data v4 menambah `postUrl` pada konten serta `source` (`manual|import|auto`) dan `fetchedAt` pada snapshot. Tabel `user_preferences`, `contents`, `metric_snapshots`, `platform_connections`, `oauth_states`, `sync_logs` dengan RLS per `auth.uid()`; token OAuth hanya server-side (AES-256-GCM) dan tidak dapat diakses client. Data lokal skema 1–3 dibaca non-destruktif; snapshot dari data lama diberi `source: 'import'`, `fetchedAt: null`. Ekspor JSON berformat v4; impor menerima v1–v4.
- **FR-25 (Koneksi Platform — YouTube, Instagram, TikTok, v1.0):** Panel **Koneksi & Sinkronisasi** di halaman Laporan menampilkan tiga kartu platform dengan status, akun, petunjuk URL postingan, waktu sinkron terakhir, pesan status, serta aksi Hubungkan / Sinkronkan / Putuskan (dua klik). OAuth dimulai lewat Edge Function `oauth-start` (state + PKCE, sekali pakai) dan diselesaikan `oauth-callback`; koneksi disimpan terenkripsi di server. Putuskan memanggil RPC `disconnect_platform` tanpa menghapus snapshot/log.
- **FR-26 (Sinkronisasi Metrik Otomatis, v1.0):** Edge Function `sync-metrics` mengambil metrik (views, likes, komentar) untuk konten ber-`postUrl` yang cocok dengan postingan di YouTube/Instagram/TikTok, membuat/memperbarui snapshot `source: 'auto'` bertanggal hari ini (Asia/Jakarta), **tidak menimpa snapshot manual/import di tanggal sama**, mencatat status ke `platform_connections` dan `sync_logs`, serta mengembalikan ringkasan per platform. Dapat dipicu manual (Sinkronkan / Sinkronkan Semua) atau Cron harian **03:00 WIB** (`x-cron-secret`). Kegagalan satu platform tidak menghentikan platform lain; token kedaluwarsa di-refresh otomatis.
- **FR-27 (Ketahanan Tulis & Muat Ulang Cloud, v1.0):** Perubahan UI bersifat optimistis dan ditulis lewat antrean serial; kegagalan jaringan memunculkan toast error, data tetap di memori, dan aksi berikutnya mengirim ulang item yang belum tersimpan. `Muat Ulang Data` memuat ulang konten, koneksi, log, preferensi, dan dialog Detail terbuka. Kegagalan saat start menampilkan pesan + tombol `Coba Muat Ulang`.
- **FR-28 (Impor Data Lokal Lama, v1.0):** Bila data lokal v0.5 yang valid ditemukan dan akun cloud masih kosong, panel sinkronisasi menawarkan **Impor ke Cloud** (item + snapshot + preferensi); tawaran hilang setelah impor. Data lokal tidak pernah dihapus otomatis.
- **FR-29 (Tanda Sumber Snapshot & URL Postingan, v1.0):** Form tambah/edit memiliki field `postUrl` (validasi `http(s)://`, maks. 500). Dialog Detail menampilkan tautan aman (`noopener noreferrer`), badge `Sync siap` bila URL cocok dengan provider, serta badge sumber snapshot `Manual`/`Impor`/`Otomatis` + `Terbaru`.

## 2. Kebutuhan Non-Fungsional (NFR)
- **NFR-01 (Gaya Visual *Neo-Brutalism* + *Zine Studio*):** Konsisten memakai *border* tegas, *hard shadow*, aksen warna status kontras, dan kombinasi tipografi *bold sans-serif* + *monospace*.
- **NFR-02 (Modularitas):** Logika validasi, perhitungan progres/clash/filter, penyimpanan (`storage.js`), akses cloud (`cloud-store.js`, `supabase-client.js`, `platform-links.js`), Edge Functions (`supabase/functions/`), dan manipulasi DOM (`app.js`) dipisahkan ke file masing-masing.
- **NFR-03 (Responsivitas):** Nyaman digunakan di layar 320–2560px di laptop maupun HP.
- **NFR-04 (Arsitektur Cloud, v1.0):** Frontend statis Vercel (Vite) + Supabase (Postgres, RLS, Auth magic link, Edge Functions Deno, Cron). Cloud-only: tidak ada mode lokal ganda; rahasia (service role, `TOKEN_ENCRYPTION_KEY`, `CRON_SECRET`, kredensial OAuth) hanya di Supabase Secrets, tidak pernah masuk bundle frontend.
- **NFR-05 (Kredit Developer):** Setiap web app yang di-generate wajib menampilkan kredit **"Dirancang & dibangun oleh MUN STUDIO"** di footer, terbaca di desktop maupun mobile.
- **NFR-06 (Aksesibilitas & Kenyamanan):** Target sentuh tombol ≥ 44px, kontras teks memadai, skip link, fokus dialog kembali ke pemicu, dukungan `prefers-reduced-motion`, kontrol toggle dengan `aria-pressed` dan status teks, serta dekorasi (termasuk percikan & pinggir zine) tidak menutupi konten atau menambah *overflow* horizontal.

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
├── package.json          # Vite + @supabase/supabase-js (v1.0)
├── vite.config.js
├── .env.example          # VITE_SUPABASE_URL, VITE_SUPABASE_ANON_KEY
├── src/
│   ├── validator.js
│   ├── content-engine.js
│   ├── storage.js        # skema v4 + migrasi/impor (murni)
│   ├── zine-fx.js
│   ├── supabase-client.js
│   ├── cloud-store.js
│   ├── platform-links.js
│   └── app.js
└── supabase/
    ├── config.toml
    ├── migrations/20261231000000_v1_cloud_init.sql
    └── functions/
        ├── _shared/{http,supabase,crypto,providers}.ts
        ├── oauth-start/index.ts
        ├── oauth-callback/index.ts
        └── sync-metrics/index.ts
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

## 8. Acceptance Criteria Tambahan (v0.4 — Fase 8)
15. **Skema v3:** `SCHEMA_VERSION = 3`; tiap item memiliki `metricSnapshots` (array snapshot valid, `id` dan tanggal unik), `evaluation` (string ≤ 1000), `revenue` (bilangan bulat 0–1.000.000.000.000), `revenueNote` (string ≤ 200). Data contoh v3 memakai field tracker default kosong/0.
16. **Validasi snapshot:** `date` wajib tanggal valid `YYYY-MM-DD` (boleh masa depan, tidak boleh duplikat dalam satu konten); `views`, `likes`, `comments` bilangan bulat 0–1.000.000.000 (likes/komentar kosong di form menjadi 0); input salah ditolak dengan pesan inline `role="alert"`, `aria-invalid`, dan fokus ke field bermasalah.
17. **Tracker di Detail:** Panel Tracker & Evaluasi tampil untuk konten aktif maupun arsip; menambah/menghapus snapshot, menyimpan evaluasi, dan menyimpan monetisasi langsung memperbarui dialog tanpa menutupnya; checklist arsip tetap terkunci; form Edit tidak menghapus data tracker.
18. **Agregasi & laporan:** Ringkasan item memakai snapshot dengan tanggal terbaru; delta dihitung terhadap snapshot sebelumnya (satu snapshot → catatan tanpa delta); tingkat interaksi 1 desimal dan `0%` saat views 0. Laporan menghitung semua item Studio + Arsip: total views/likes/komentar, interaksi, pendapatan, konten terukur `x/n`, tabel platform dengan total, dan tabel konten terurut views menurun; empty state laporan tampil saat 0 konten.
19. **Metrik di tampilan:** Kartu Fokus/Galeri Studio & Arsip menampilkan strip metrik hanya bila item punya snapshot atau pendapatan; Tabel Studio/Arsip memiliki 7 kolom termasuk Metrik dan Pendapatan (sel kosong `Belum ada metrik`/`—`); kartu ringkas Papan tidak menampilkan strip.
20. **Ekspor/impor:** Ekspor mengunduh file JSON bernama `content-creator-manager-backup-YYYYMMDD.json` dengan payload `{ app: "content-creator-manager", version: 3, exportedAt, items }` tanpa preferensi tampilan. Impor valid membuka dialog konfirmasi (Batal/Esc tidak mengubah data; konfirmasi mengganti semua data dan mempertahankan `prefs`); impor v1/v2 dimigrasikan dan memberi toast migrasi; impor array item langsung diterima; payload rusak/app asing/versi tak didukung/item invalid ditolak dengan toast error tanpa mengubah data.
21. **Migrasi & pemulihan:** payload `localStorage` v1/v2 valid dimigrasikan non-destruktif ke v3 dengan toast `Data lokal diperbarui ke format v0.4. Semua konten tetap aman.`; payload v3 invalid/rusak pulih ke 6 sampel v3 dengan toast peringatan; `saveContent` menolak data invalid.
22. **Kualitas v0.4:** tanpa *overflow* horizontal di 320–2560px untuk Laporan, tabel, tracker, dan mode lain; tabel/laporan menumpuk menjadi kartu label–nilai di ≤ 640px; target sentuh ≥ 44px; `prefers-reduced-motion` dihormati; nol `NaN`, nol karakter rusak, dan nol error console.

## 9. Acceptance Criteria Tambahan (v0.5 — Fase 9)
23. **Opt-in ketat & UI:** pada pemuatan bersih `sfx: false` dan `motion: false`; tidak ada `AudioContext` yang dibuat, tidak ada kelas `zine-alive` di `<html>`, dan tidak ada error console. Grup `ZINE HIDUP` (`role="group"`, label aksesibel) berada di `.workspace-bar` bersama navigasi, memuat dua tombol `type="button"` dengan `aria-pressed`, `aria-describedby`, teks `SFX`/`Animasi` + `OFF`/`ON`, target sentuh ≥ 44px, kontras AA, dan bisa dioperasikan dengan Space/Enter.
24. **Persistensi & ketahanan preferensi:** toggle SFX/Animasi langsung menyimpan `{ view, sfx, motion }` dan bertahan setelah reload; preferensi lama `{ view }` tetap terbaca dengan `sfx`/`motion` mati; JSON rusak/tipe salah kembali ke default tanpa menyentuh data konten; mengganti mode tampilan tidak menghapus `sfx`/`motion`; `localStorage` diblokir tidak membuat error dan toggle tetap bekerja untuk sesi itu; ekspor/impor JSON tidak menyertakan atau mengubah preferensi.
25. **SFX & fallback:** saat SFX aktif, urutan nada sesuai 12 resep (mis. `toggleOn`, `toggleOff`, `click`, `open`, `success`, `snapshot`, `archive`, `restore`, `delete`, `check`, `uncheck`, `error`); `AudioContext` tetap lazy sampai suara pertama; seluruh resep valid (frekuensi, durasi, gain); tanpa `AudioContext`/konstruksi gagal semua aksi tetap normal tanpa error.
26. **Animasi & `prefers-reduced-motion`:** saat Animasi aktif, navigasi memicu pulse panel, aksi sukses memicu 8 percikan `.fx-sparkles` (`aria-hidden`, `pointer-events: none`, `position: fixed`) yang hilang otomatis ≤ 780 ms dan tidak menambah overflow; saat `prefers-reduced-motion: reduce`, tidak ada pulse/percikan dan animasi tambahan mati walau `motion: true`, dengan toast yang menjelaskan preferensi sistem; percikan tidak menutupi dialog/footer.
27. **Regresi v0.5:** seluruh teks & alur v0.1–v0.4 (termasuk toast migrasi v0.4, checklist kosong `0/0 · 0%` tanpa `NaN`, penolakan `ready`/`published` tanpa `targetDate`, deteksi *clash*, pemulihan `localStorage` korup, kredit **MUN STUDIO** terlihat di mobile) tetap berfungsi; event `close` dialog yang terlambat tidak menghapus state pembukaan dialog baru; tanpa overflow horizontal di 320–2560px; nol error console.

## 10. Acceptance Criteria Tambahan (v1.0 — Fase 10–14)
28. **Gate & konfigurasi:** tanpa env Supabase valid, `#auth-gate` tampil dengan `#auth-config-error`, form nonaktif, tanpa request jaringan, `.page-shell` tersembunyi, kredit MUN STUDIO terlihat, target sentuh ≥ 44px, nol error console. Dengan env valid, email tidak valid ditolak inline tanpa request; OTP sukses menampilkan pesan + cooldown 30 detik + parameter PKCE `code_challenge_method=s256`; error rate-limit 429 dipetakan ke pesan ramah; `#error=...` di URL ditampilkan lalu dibersihkan; `?code=` kedaluwarsa menampilkan pesan setelah 4 detik; logout menghapus sesi & DOM data.
29. **Akun baru kosong:** setelah login pertama, tidak ada data contoh; Studio menampilkan empty state, 3 kartu sync "Belum terhubung", tombol `Sinkronkan Semua` nonaktif, riwayat kosong, preferensi default tidak ditulis sebelum diubah.
30. **CRUD & tracker di cloud:** tambah konten + `postUrl` valid tersimpan ke `contents`; `postUrl` tidak valid ditolak inline dengan fokus ke field; checklist `0/0 · 0%` tanpa `NaN`; snapshot manual tersimpan `source:'manual'`, `fetched_at:null`; edit mempertahankan snapshot & `postUrl`; arsip/restore dan hapus (beserta snapshot via cascade) tercermin di cloud; status `ready`/`published` tanpa `targetDate` tetap ditolak.
31. **Koneksi & sinkronisasi:** platform belum dikonfigurasi → `oauth-start` 503 ditampilkan sebagai toast error dan tombol pulih; connect sukses mengarahkan ke URL provider, callback mengembalikan `?connected=<platform>` dengan toast dan kartu berstatus `Terhubung`; `Sinkronkan` membuat snapshot `source:'auto'` + `fetched_at` + baris log + kartu `Sinkron berhasil` + log/Laporan terbarui; detail menampilkan badge sumber yang benar; putuskan koneksi butuh dua klik dan memanggil RPC; koneksi error dari server tampil `Perlu dihubungkan ulang`.
32. **Snapshot manual dipertahankan:** sinkronisasi otomatis pada tanggal yang sama tidak menimpa snapshot `manual`/`import`; snapshot `auto` di tanggal sama diperbarui; bila server tidak tersedia, frontend menampilkan error yang jelas.
33. **Ketahanan tulis & muat ulang:** POST `contents` gagal (mis. 503) → UI tetap optimistis, toast "gagal disimpan ke cloud", data belum ada di server; aksi berikutnya mengirim ulang item tertunda sehingga keduanya tersimpan. `Muat Ulang Data` memperbarui koneksi/log/status dari server.
34. **Migrasi data lokal & cadangan:** data lokal v0.5 (skema 3) valid → banner "Data lokal lama ditemukan: N konten" → `Impor ke Cloud` menulis konten + snapshot `source:'import'` + preferensi ke cloud, tampilan mengikuti preferensi, banner hilang; data lokal tidak dihapus. Impor cadangan JSON v3 ke cloud → dialog ringkasan "versi lama", konfirmasi mengganti seluruh konten cloud, snapshot `source:'import'`, `fetched_at:null`, toast migrasi. Ekspor JSON → `app`, `version: 4`, `items` dengan `postUrl`/`source`, tanpa preferensi.
35. **Responsif & kualitas v1.0:** panel sinkronisasi 3 kolom > 980px dan 1 kolom ≤ 980px, riwayat log 4 kolom → 2 kolom ≤ 720px; tanpa overflow horizontal 320–2560px; semua tombol aksi & logout ≥ 44px; footer `VOL. 1.0` + **MUN STUDIO** terlihat dan tombol melayang tidak menutupinya; nol error console tak terduga. Tes objek murni (validator `postUrl`, snapshot `source`/`fetchedAt`, storage v4, migrasi/impor v1–v4, `platform-links`, `cloud-store`) lulus; e2e browser dengan backend tiruan lulus; build Vite sukses.
36. **Rilis `v1.0.0` (Fase 14):** migrasi SQL diterapkan di Supabase, ketiga Edge Function ter-deploy, secrets & Cron 03:00 WIB terpasang, frontend Vercel memakai env Supabase, alur nyata magic link + OAuth + sinkronisasi terverifikasi, lalu commit, tag annotated `v1.0.0`, push, dan GitHub Release.
