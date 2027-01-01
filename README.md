# Studio Konten — Content Creator Manager

Aplikasi manajemen produksi konten bergaya **Neo-Brutalism + Zine Studio** — kini **cloud (v1.0)**: frontend Vite di **Vercel**, data & login di **Supabase** (Postgres + RLS + Auth magic link), serta sinkronisasi metrik otomatis dari **YouTube, Instagram, dan TikTok** lewat Edge Functions + Cron harian. Catat ide mentah, pecah jadi checklist, atur jadwal tayang, biarkan bentrok jadwal ketahuan lebih awal, lalu pantau performa tiap konten.

**Deployed (v1.0):** <https://content-creator-manager.vercel.app> · **Versi rilis stabil di GitHub: `v0.5`** — rilis `v1.0.0` menunggu verifikasi login magic link lewat email nyata + kredensial OAuth YouTube/Instagram/TikTok.

## Status Deploy Saat Ini

- **Frontend:** Vercel project `moonv/content-creator-manager` → <https://content-creator-manager.vercel.app> (env `VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY` = publishable key untuk Production & Preview).
- **Backend:** Supabase project `content-creator-manager` (ref `lmhfcvegjymevwqsrorq`, region `ap-southeast-1`): migrasi `20261231000000_v1_cloud_init.sql` sudah diterapkan; Edge Functions `oauth-start`, `oauth-callback`, `sync-metrics` ter-deploy; secrets `APP_URL`, `CRON_SECRET`, `TOKEN_ENCRYPTION_KEY` terpasang (secret OAuth platform belum); Cron `ccm-sync-metrics-daily` aktif `0 20 * * *` (03:00 WIB) via `pg_cron` + `pg_net` dengan Vault; Auth Site URL & Redirect URLs sudah diarahkan ke domain Vercel + localhost.
- **Terverifikasi live:** 24/24 cek API (RLS, constraint, trigger preferensi, RPC, OAuth 503, sync tanpa koneksi, cascade) dan 15/15 cek browser terhadap Postgres/Vercel nyata (login sesi, empty state, CRUD + `postUrl` + snapshot manual, panel sync, preferensi cloud, reload, logout, nol error console).
- **Belum:** pengiriman magic link ke email nyata (butuh uji inbox + disarankan Custom SMTP), dan kredensial OAuth Google Cloud / Meta / TikTok untuk uji sinkronisasi metrik nyata.

## Fitur

- **Login magic link email (v1.0):** gerbang login `#auth-gate` (Supabase Auth PKCE) dengan cooldown kirim ulang 30 detik, pesan error Indonesia yang ramah, penanganan tautan kedaluwarsa, dan logout aman. Akun baru **kosong tanpa data contoh** (empty state).
- **Cloud-only + RLS (v1.0):** konten, checklist, snapshot, preferensi, koneksi, dan log tersimpan di Supabase per pengguna; browser hanya menyimpan sesi login. Perubahan bersifat optimistis dengan antrean tulis serial dan pemulihan otomatis saat jaringan kembali.
- **Koneksi & sinkronisasi metrik (v1.0):** panel **Koneksi & Sinkronisasi** di halaman Laporan untuk menghubungkan YouTube/Instagram/TikTok via OAuth, memicu sinkronisasi manual, memutuskan koneksi (dua klik), memuat ulang data, dan melihat riwayat sinkronisasi. Token OAuth hanya di server (terenkripsi AES-256-GCM, RLS tanpa akses client). Sinkronisasi otomatis harian **03:00 WIB** membuat snapshot `source: 'auto'` tanpa pernah menimpa snapshot manual/import di tanggal yang sama.
- **URL postingan & sumber snapshot (v1.0):** field `postUrl` di form tambah/edit, tautan aman + badge `Sync siap` di Detail, serta badge sumber snapshot `Manual` / `Impor` / `Otomatis` + `Terbaru`.
- **Impor data lokal lama (v1.0):** data `localStorage` v0.1–v0.5 yang valid terdeteksi dan dapat diimpor satu klik ke cloud (snapshot lama ditandai `source: 'import'`); data lokal tidak pernah dihapus otomatis.
- **Cadangan JSON v4 (v1.0):** ekspor `content-creator-manager-backup-YYYYMMDD.json` berisi `postUrl`, `source`, `fetchedAt` (tanpa preferensi/koneksi/token/log); impor menerima versi 1–4, memvalidasi penuh, dan meminta konfirmasi sebelum mengganti seluruh data cloud.
- **Zine Hidup — SFX & micro-interaction opt-in (v0.5):** panel **ZINE HIDUP** di dekat navigasi berisi toggle **SFX** dan **Animasi** yang **mati secara default**. SFX memakai Web Audio API tanpa aset audio eksternal; Animasi menghadirkan panel masuk, tombol "pop", goyangan centang, toast melenting, kartu terangkat, dan percikan kertas dekoratif. Preferensi `{ view, sfx, motion }` disimpan di cloud (`user_preferences`) dan tetap menghormati `prefers-reduced-motion`.
- **Empat mode tampilan Studio (v0.4):** **Fokus** (default), **Galeri**, **Tabel** (7 kolom; menumpuk jadi kartu label–nilai di ≤ 640px), dan **Papan** ikhtisar (5 kolom, maks. 6 kartu per kolom + `+N lainnya`). Arsip memakai Fokus/Galeri/Tabel yang sama.
- **Tracker & Evaluasi (v0.4):** dialog Detail berisi snapshot metrik (tanggal, views, likes, komentar), delta, tingkat interaksi, catatan evaluasi (maks. 1000 karakter), dan monetisasi manual (pendapatan Rupiah + catatan).
- **Laporan (v0.4):** total views/likes/komentar, interaksi, pendapatan, konten terukur, tabel per platform dengan baris total, dan tabel per konten; tabel kosong menampilkan empty state.
- **Arsip bulanan (v0.3):** hanya konten `Published` yang bisa diarsipkan; arsip tidak tampil di Studio, tidak dihitung Ringkasan, dan tidak ikut *clash*; restore mengembalikan ke `Published`.
- **UI v0.1–v0.5 dipertahankan:** header ringkasan + stempel `AMAN`/`PADAT!`, filter/pencarian/sortir, deteksi jadwal padat, validasi `Ready`/`Published` wajib tanggal target, checklist `0/0 · 0%` tanpa `NaN`, pinggir zine dekoratif (≥ 1700px), tombol kembali ke atas, responsif 320–2560px, aksesibel, nol error console.

## Menjalankan Lokal (Development)

Butuh Node.js 20+. Frontend memakai Vite dan membaca dua variabel lingkungan dari `.env.local` (jangan di-commit):

```powershell
cd "D:\Project with AI\content-creator-manager"
npm install
Copy-Item .env.example .env.local   # lalu isi VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY
npm run dev                          # http://localhost:3000
```

> Proyek Supabase baru memakai **publishable key** (`sb_publishable_…`) untuk `VITE_SUPABASE_ANON_KEY`; legacy anon JWT tetap bisa dipakai di proyek lama. Jangan pernah memakai secret/service role key di frontend.

Tanpa env Supabase yang valid, aplikasi menampilkan gate login dengan pesan konfigurasi (tidak ada data yang bocor, tidak ada mode lokal diam-diam). Build produksi:

```powershell
npm run build     # hasil di dist/
npm run preview
```

> Data `localStorage` v0.5 (`content-creator-manager:state`, `content-creator-manager:prefs`) tidak pernah dihapus otomatis; bila akun cloud masih kosong, panel sinkronisasi di halaman Laporan menawarkan **Impor ke Cloud**.

## Deploy v1.0 (Supabase + Vercel)

### 1. Supabase

1. Login & tautkan project **khusus aplikasi ini** (jangan memakai ulang project milik aplikasi lain):
   ```powershell
   npx supabase login
   npx supabase link --project-ref <project-ref>
   ```
2. Terapkan skema (tabel, RLS, trigger, RPC, hak akses) — lewat CLI atau tempel isi `supabase/migrations/20261231000000_v1_cloud_init.sql` di SQL Editor:
   ```powershell
   npx supabase db push
   ```
3. Aktifkan **Email** di Authentication → Sign In / Providers, lalu isi **Site URL** `https://<domain-vercel>` dan **Redirect URLs**: `https://<domain-vercel>/**` serta `http://localhost:3000/**`. Atur **Custom SMTP** agar magic link sampai andal.
4. Set secrets Edge Functions:
   ```powershell
   npx supabase secrets set APP_URL=https://<domain-vercel> `
     CRON_SECRET=<random-panjang> `
     TOKEN_ENCRYPTION_KEY=<base64-32-byte> `
     YOUTUBE_CLIENT_ID=<...> YOUTUBE_CLIENT_SECRET=<...> `
     META_APP_ID=<...> META_APP_SECRET=<...> META_GRAPH_VERSION=v23.0 `
     TIKTOK_CLIENT_KEY=<...> TIKTOK_CLIENT_SECRET=<...>
   ```
   `TOKEN_ENCRYPTION_KEY` dapat dibuat dengan `openssl rand -base64 32` (atau PowerShell: `[Convert]::ToBase64String((1..32 | ForEach-Object { Get-Random -Maximum 256 }))`). `SUPABASE_URL`, `SUPABASE_ANON_KEY`, dan `SUPABASE_SERVICE_ROLE_KEY` disediakan otomatis oleh Supabase.
5. Deploy functions:
   ```powershell
   npx supabase functions deploy oauth-start oauth-callback sync-metrics
   ```
6. Daftarkan **Redirect URI OAuth** `https://<project-ref>.supabase.co/functions/v1/oauth-callback` di konsol masing-masing provider:
   - **Google Cloud** (YouTube Data API v3 aktif): OAuth Client tipe Web → `YOUTUBE_CLIENT_ID`/`YOUTUBE_CLIENT_SECRET`.
   - **Meta for Developers** (Instagram Graph API, akun IG Business/Creator terhubung ke Facebook Page): `META_APP_ID`/`META_APP_SECRET`.
   - **TikTok for Developers** (scope `user.info.basic`, `video.list`): `TIKTOK_CLIENT_KEY`/`TIKTOK_CLIENT_SECRET`.
7. Jadwalkan Cron harian **03:00 WIB (20:00 UTC)** lewat Dashboard (Cron / Scheduled Functions) atau SQL `pg_cron` + `pg_net`:
   ```sql
   select vault.create_secret('<CRON_SECRET>', 'ccm_cron_secret');
   select vault.create_secret('https://<project-ref>.supabase.co', 'ccm_project_url');
   select vault.create_secret('<SUPABASE_ANON_KEY>', 'ccm_anon_key');

   select cron.schedule(
     'ccm-sync-metrics-daily',
     '0 20 * * *',
     $$
     select net.http_post(
       url := (select decrypted_secret from vault.decrypted_secrets where name = 'ccm_project_url') || '/functions/v1/sync-metrics',
       headers := jsonb_build_object(
         'Content-Type', 'application/json',
         'apikey', (select decrypted_secret from vault.decrypted_secrets where name = 'ccm_anon_key'),
         'Authorization', 'Bearer ' || (select decrypted_secret from vault.decrypted_secrets where name = 'ccm_anon_key'),
         'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'ccm_cron_secret')
       ),
       body := '{}'::jsonb
     );
     $$
   );
   ```

### 2. Vercel

```powershell
vercel link        # buat project baru untuk content-creator-manager
vercel env add VITE_SUPABASE_URL production
vercel env add VITE_SUPABASE_ANON_KEY production
vercel --prod      # build Vite → dist/ otomatis terdeteksi
```

Setelah domain Vercel didapat, perbarui `APP_URL` (secret Supabase), Site URL/Redirect URLs di Supabase Auth, Redirect URI di konsol OAuth, lalu uji alur nyata: kirim magic link → login → tambah konten + URL postingan → Hubungkan platform → Sinkronkan → periksa snapshot `Otomatis` & log.

## Struktur

```text
.
├── SPEC.md          # spesifikasi (Bagian 11: arsitektur cloud v1.0)
├── REQ.md           # kebutuhan fungsional/non-fungsional & acceptance criteria (FR-23–29, AC 28–36)
├── PROGRESS.md      # status fase SDD + catatan verifikasi
├── AGENTS.md        # panduan kerja agent
├── README.md
├── index.html       # kerangka UI: auth gate, hero, ringkasan, toolbar, dialog, footer
├── styles.css       # seluruh styling Neo-Brutalism + Zine Studio
├── package.json     # Vite + @supabase/supabase-js
├── vite.config.js
├── .env.example
├── src/
│   ├── validator.js        # validasi item, status, tanggal, snapshot (source/fetchedAt), postUrl, evaluasi, monetisasi
│   ├── content-engine.js   # progres, clash, filter, search, sort, ringkasan metrik & laporan
│   ├── storage.js          # skema v4 (murni): normalisasi, migrasi/impor v1–v4, cadangan, data contoh untuk jalur lokal
│   ├── platform-links.js   # ekstraksi ID postingan YouTube/Instagram/TikTok + label provider
│   ├── supabase-client.js  # inisialisasi client dari env Vite
│   ├── cloud-store.js      # pemetaan baris Supabase ↔ item, saveItemsDiff, fetch, OAuth/sync functions
│   ├── zine-fx.js          # resep SFX sintetis + mesin Web Audio lazy
│   └── app.js              # rendering & interaksi DOM (auth, studio, arsip, laporan, tracker, sinkronisasi, Zine Hidup)
└── supabase/
    ├── config.toml
    ├── migrations/20261231000000_v1_cloud_init.sql
    └── functions/
        ├── _shared/{http,supabase,crypto,providers}.ts
        ├── oauth-start/index.ts
        ├── oauth-callback/index.ts
        └── sync-metrics/index.ts
```

## Versi

- **`v0.1`** — baseline Fase 0–4: logika inti, penyimpanan lokal, UI zine studio, verifikasi edge case.
- **`v0.2`** — Fase 5: pinggir zine, Ringkasan Studio playful, kolofon + kredit developer.
- **`v0.3`** — Fase 6: Ruang Napas & Arsip — tampilan Fokus default, Papan ringkas, halaman Arsip dengan sesi bulanan, saran arsip 30 hari, tombol kembali ke atas, skema data v2 + migrasi.
- **`v0.4`** — Fase 7–8: Mode Tampilan Explorer (Fokus, Galeri, Tabel, Papan + mode Arsip) dan Tracker & Evaluasi (snapshot metrik manual, catatan evaluasi, monetisasi manual, Laporan, ekspor/impor JSON, skema data v3 + migrasi v1/v2 → v3).
- **`v0.5`** — Fase 9: Zine Hidup — SFX sintetis Web Audio & micro-interaction opt-in, kontrol toggle `aria-pressed` di dekat navigasi, preferensi `{ view, sfx, motion }` dengan default mati, penghormatan `prefers-reduced-motion`, fallback senyap tanpa Web Audio, dan penguatan penanganan event `close` dialog.
- **`v1.0.0` (sudah ter-deploy, dalam persiapan rilis)** — Fase 10–14: migrasi ke Supabase + Vercel, login magic link, skema data v4 (`postUrl`, `source`, `fetchedAt`), RLS + RPC aman, Edge Functions OAuth & sinkronisasi metrik YouTube/Instagram/TikTok, Cron harian 03:00 WIB, panel Koneksi & Sinkronisasi, impor data lokal lama, cadangan JSON v4. Live di <https://content-creator-manager.vercel.app>.

## Kredit

Dirancang & dibangun oleh **Mun Studio** · [github.com/Moonv3](https://github.com/Moonv3)
