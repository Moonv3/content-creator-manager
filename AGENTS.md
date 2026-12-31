# AGENTS.md — Panduan Kerja Agent (SDD)

1. Rujuk `SPEC.md` dan `REQ.md` sebelum menulis atau mengubah kode.
2. Kerjakan hanya file yang termasuk dalam **Fase Aktif** di `PROGRESS.md`.
3. Pisahkan logika murni (`validator.js`, `content-engine.js`, `storage.js`) dari manipulasi DOM (`app.js`).
4. Pastikan *checklist* kosong tidak menghasilkan `NaN`, dan status `ready`/`published` menolak penyimpanan tanpa `targetDate`.
5. Pertahankan gaya visual *Neo-Brutalism* + *Zine Studio* (*border* hitam tegas, *hard shadow*, warna status kontras, tipografi *bold sans* + *monospace*).
6. Perbarui `PROGRESS.md` setiap kali satu fase selesai.
7. Setiap web app yang di-generate wajib menampilkan kredit **"Dirancang & dibangun oleh Mun Studio"** di footer dan tetap terlihat di mobile.
8. Hanya item `published` yang boleh diarsipkan; item arsip tidak boleh tampil di Studio, tidak dihitung Ringkasan Studio, dan tidak ikut deteksi *clash*. Restore mengembalikan item ke status `published` dengan `archivedAt: null`.
9. Setiap perubahan bentuk data wajib menaikkan `SCHEMA_VERSION`, menyediakan migrasi non-destruktif dari versi sebelumnya, dan mempertahankan pemulihan aman ke data contoh untuk payload rusak/tidak valid.
10. Tombol/floating control tidak boleh menutupi kredit footer; hormati `prefers-reduced-motion` dan pastikan target sentuh ≥ 44px.
11. Snapshot metrik tervalidasi (bilangan bulat dalam rentang, tanggal valid dan unik per item); ekspor/impor JSON memakai versi skema terbaru, menolak payload tidak valid tanpa mengubah data, dan tidak menyertakan preferensi (`content-creator-manager:prefs`).
12. SFX dan micro-interaction Zine Hidup (v0.5) wajib **opt-in** (default mati), tanpa aset audio eksternal, aman tanpa Web Audio/storage, menghormati `prefers-reduced-motion`, dan tidak boleh dipicu saat preferensi mati. Preferensi `{ view, sfx, motion }` harus kompatibel dengan preferensi lama `{ view }`.

## Aturan Cloud (v1.0)

13. **Cloud-only:** data konten, checklist, snapshot, preferensi, koneksi, dan log hanya di Supabase (Postgres + RLS) sejak v1.0. Jangan menambah fallback yang menulis data aplikasi ke `localStorage`; `localStorage` hanya untuk sesi login dan data lama v0.5 yang dibaca untuk impor (tidak pernah dihapus/diubah otomatis). Akun baru kosong tanpa 6 data contoh.
14. **Rahasia hanya di server:** `SUPABASE_SERVICE_ROLE_KEY`, `TOKEN_ENCRYPTION_KEY`, `CRON_SECRET`, dan kredensial OAuth hanya di Supabase Secrets. Jangan pernah menaruhnya di bundle frontend/Vercel atau mengembalikan token platform lewat RPC/response. `platform_connections` dan `oauth_states` tetap tanpa policy RLS + `revoke all` dari `anon`/`authenticated`.
15. **Tulis aman & idempoten:** semua perubahan item/preferensi lewat antrean serial (`enqueueCloudWrite`); `saveItemsDiff` menghapus → upsert konten → hapus snapshot dibuang → upsert snapshot; perubahan skema/data cloud wajib lewat file migrasi SQL baru di `supabase/migrations/` (jangan mengedit migrasi yang sudah diterapkan di produksi) dan memperbarui `SCHEMA_VERSION` bila bentuk data berubah.
16. **Sinkronisasi metrik:** snapshot otomatis (`source: 'auto'`, `fetchedAt` terisi) tidak boleh menimpa snapshot `manual`/`import` pada tanggal yang sama; tanggal acuan hari ini menurut Asia/Jakarta; kegagalan satu platform tidak menghentikan platform lain; perubahan pada `_shared/providers.ts` harus tetap sesuai kebijakan scope masing-masing platform (YouTube `youtube.readonly`, Instagram Graph untuk IG Business/Creator, TikTok `user.info.basic` + `video.list`).
17. **Verifikasi wajib:** `node --check` untuk modul `src/`, `npx vite build`, tes objek murni, dan e2e browser (termasuk gate login, CRUD cloud, sinkronisasi, impor data lama, ekspor/impor JSON, regresi UI v0.1–v0.5) sebelum commit/rilis. File tes tidak disimpan permanen di proyek — gunakan folder temp. Jangan memakai ulang project Supabase milik aplikasi lain (mis. `moon-portfolio`).
