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
