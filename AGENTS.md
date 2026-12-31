# AGENTS.md — Panduan Kerja Agent (SDD)

1. Rujuk `SPEC.md` dan `REQ.md` sebelum menulis atau mengubah kode.
2. Kerjakan hanya file yang termasuk dalam **Fase Aktif** di `PROGRESS.md`.
3. Pisahkan logika murni (`validator.js`, `content-engine.js`, `storage.js`) dari manipulasi DOM (`app.js`).
4. Pastikan *checklist* kosong tidak menghasilkan `NaN`, dan status `ready`/`published` menolak penyimpanan tanpa `targetDate`.
5. Pertahankan gaya visual *Neo-Brutalism* + *Zine Studio* (*border* hitam tegas, *hard shadow*, warna status kontras, tipografi *bold sans* + *monospace*).
6. Perbarui `PROGRESS.md` setiap kali satu fase selesai.
7. Setiap web app yang di-generate wajib menampilkan kredit **"Dirancang & dibangun oleh Mun Studio"** di footer dan tetap terlihat di mobile.
