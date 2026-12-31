# PROGRESS.md — Status Pengerjaan Bertahap (SDD)

## Aturan Sesi
- Kerjakan **1 fase** per sesi di OpenCode agar konteks tetap ringan dan hemat token.
- Lakukan `git commit` setiap kali 1 fase selesai diverifikasi.

## Checklist Fase
- [x] **Fase 0 — Spesifikasi SDD:** Penyusunan `SPEC.md`, `REQ.md`, `PROGRESS.md`, dan `AGENTS.md`.
- [x] **Fase 1 — Validator & Content Engine (`src/validator.js`, `src/content-engine.js`):** Validasi item konten & tanggal, hitung progres *checklist*, deteksi jadwal padat (*clash*), filter, pencarian, dan pengurutan.
- [x] **Fase 2 — Penyimpanan Lokal (`src/storage.js`):** Simpan/muat data konten di `localStorage` dengan *fallback* aman dan data contoh awal (5–6 ide konten).
- [x] **Fase 3 — UI *Neo-Brutalism* + *Zine Studio* (`index.html`, `styles.css`, `src/app.js`):** Header ringkasan studio, filter & pencarian, *pipeline board*/daftar kartu, form CRUD, serta *checklist* interaktif.
- [x] **Fase 4 — Uji Edge Case & Polish:** Uji *checklist* kosong, pindah status tanpa tanggal, jadwal bentrok di hari sama, `localStorage` korup, dan rapikan tampilan responsif.

## Fase Aktif
- **Selesai** — seluruh fase (0–4) selesai dan tervalidasi.

## Catatan Verifikasi Fase 4
- Edge case lolos: *checklist* kosong `0/0 · 0%` tanpa `NaN`, status `ready`/`published` tanpa `targetDate` ditolak (form maupun tombol "Lanjut ke …"), *clash* hanya menghitung status aktif dengan tanggal valid, `localStorage` korup/versi salah/item invalid pulih ke data contoh dan memperbaiki storage.
- Alur UI lolos: CRUD lengkap, filter/pencarian/*clash*/sortir, tampilan Papan & Daftar, *checklist* interaktif, detail, konfirmasi hapus, toast, persistensi setelah muat ulang, serta *fallback* fokus saat kartu keluar dari filter.
- Responsif lolos di lebar 320, 360, 390, 600, 768, 1024, 1280, 1440, dan 1920 px tanpa *overflow* horizontal; tombol aksi dialog ditumpuk penuh di layar ≤ 380 px.
- Aksesibilitas & keyboard lolos: label form, nama tombol, `aria-*`, fokus awal dialog, `Esc`, klik *backdrop*, `Enter` untuk submit, `prefers-reduced-motion`, dan urutan heading.
- Verifikasi dilakukan dengan salinan tes sementara di folder temp (tidak ada file tes permanen di proyek).
