# PROGRESS.md — Status Pengerjaan Bertahap (SDD)

## Aturan Sesi
- Kerjakan **1 fase** per sesi di OpenCode agar konteks tetap ringan dan hemat token.
- Lakukan `git commit` setiap kali 1 fase selesai diverifikasi.

## Checklist Fase
- [x] **Fase 0 — Spesifikasi SDD:** Penyusunan `SPEC.md`, `REQ.md`, `PROGRESS.md`, dan `AGENTS.md`.
- [ ] **Fase 1 — Validator & Content Engine (`src/validator.js`, `src/content-engine.js`):** Validasi item konten & tanggal, hitung progres *checklist*, deteksi jadwal padat (*clash*), filter, pencarian, dan pengurutan.
- [ ] **Fase 2 — Penyimpanan Lokal (`src/storage.js`):** Simpan/muat data konten di `localStorage` dengan *fallback* aman dan data contoh awal (5–6 ide konten).
- [ ] **Fase 3 — UI *Neo-Brutalism* + *Zine Studio* (`index.html`, `styles.css`, `src/app.js`):** Header ringkasan studio, filter & pencarian, *pipeline board*/daftar kartu, form CRUD, serta *checklist* interaktif.
- [ ] **Fase 4 — Uji Edge Case & Polish:** Uji *checklist* kosong, pindah status tanpa tanggal, jadwal bentrok di hari sama, `localStorage` korup, dan rapikan tampilan responsif.

## Fase Aktif
- **Fase 1**
