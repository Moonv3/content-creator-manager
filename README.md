# Studio Konten — Content Creator Manager

Aplikasi manajemen produksi konten **100% lokal di browser** dengan gaya **Neo-Brutalism + Zine Studio**. Catat ide mentah, pecah jadi checklist, atur jadwal tayang, dan biarkan bentrok jadwal ketahuan lebih awal.

**Versi saat ini: `v0.2`** · baseline `v0.1` tersedia di tag dan release GitHub.

## Fitur

- CRUD konten lengkap: judul, platform, format, status pipeline, tanggal target, *hook*, target audiens, dan catatan produksi.
- Papan pipeline 5 kolom (`Idea → Scripting → Production → Ready → Published`) dan tampilan daftar, otomatis memilih yang pas di layar HP/desktop.
- Pencarian, filter status/platform/format, filter *clash*, dan klik kartu Ringkasan Studio untuk menyaring cepat.
- Checklist produksi interaktif dengan progres otomatis; checklist kosong aman (`0/0 · 0%`, tanpa `NaN`).
- Detektor jadwal padat: 2+ konten aktif di tanggal yang sama ditandai `PADAT!`.
- Validasi: status `Ready`/`Published` wajib punya tanggal target.
- Penyimpanan `localStorage` berversi dengan 6 data contoh, fallback aman, dan pemulihan saat data rusak.
- **v0.2:** pinggir zine dekoratif di layar sangat lebar (≥ 1700px), ikon *doodle* + stempel dinamis `AMAN`/`PADAT!` di Ringkasan Studio, serta kolofon dengan kredit **Mun Studio**.
- Responsif 320–2560px, aksesibel (label form, fokus dialog, `Esc`, `prefers-reduced-motion`).

## Menjalankan

Aplikasi memakai ES module tanpa *build step*. Buka lewat server statis lokal — **jangan klik ganda `index.html`** karena browser memblokir module dari `file://`.

```powershell
cd "D:\Project with AI\content-creator-manager"
npx serve .
```

Lalu buka alamat yang ditampilkan (misalnya `http://localhost:3000`). Server statis apa pun boleh, asalkan file `.js` dikirim dengan MIME `text/javascript`.

> Catatan Windows: di sebagian mesin `python -m http.server` mengirim `.js` sebagai `text/plain` sehingga module diblokir. Jika itu terjadi, gunakan `npx serve .`.

Semua data tersimpan di `localStorage` browser (key `content-creator-manager:state`). Tidak ada server aplikasi, akun, atau pengiriman data ke luar.

## Struktur

```text
.
├── SPEC.md          # spesifikasi & arah visual
├── REQ.md           # kebutuhan fungsional/non-fungsional & acceptance criteria
├── PROGRESS.md      # status fase SDD + catatan verifikasi
├── AGENTS.md        # panduan kerja agent
├── README.md
├── index.html       # kerangka UI: hero, ringkasan, toolbar, dialog, footer
├── styles.css       # seluruh styling Neo-Brutalism + Zine Studio
└── src/
    ├── validator.js       # validasi item, status, tanggal
    ├── content-engine.js  # progres, clash, filter, search, sort
    ├── storage.js         # localStorage berversi + fallback + data contoh
    └── app.js             # rendering & interaksi DOM
```

## Versi

- **`v0.1`** — baseline Fase 0–4: logika inti, penyimpanan lokal, UI zine studio, verifikasi edge case.
- **`v0.2`** — Fase 5: pinggir zine, Ringkasan Studio playful, kolofon + kredit developer.

## Kredit

Dirancang & dibangun oleh **Mun Studio** · [github.com/Moonv3](https://github.com/Moonv3)
